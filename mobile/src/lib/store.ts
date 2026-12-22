// État de l'app : gardé sur le téléphone (AsyncStorage) et synchronisé avec Supabase.
// Toute modification passe d'abord en local, puis part dans une file d'attente envoyée dès qu'il y a du réseau.
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import { useSyncExternalStore } from 'react';

import { Catalog, Categorie, DEFAULT_CATALOG, UserType } from './catalog';
import { dayKey, monthStart } from './dates';
import { supabase } from './supabase';

export type Pdv = { id: string; nom: string; ville: string | null };

export type Profile = {
  id: string;
  nom: string;
  role: 'sales_expert' | 'superviseur' | 'admin';
  pdv_id: string | null;
  objectif_las_mois: number;
};

export type Customer = {
  id: string;
  prenom: string;
  nom: string;
  telephone: string;
  email: string;
  consentement_le: string | null;
};

export type Sale = {
  id: string;
  pdv_id: string;
  model_id: string;
  color_id: string;
  categorie: Categorie;
  user_type: UserType;
  bons_referral: number;
  parrain: string | null;
  code_unique: string | null;
  customer_id: string | null;
  client: string; // nom affiché, jamais envoyé dans les rapports
  vendu_le: string; // ISO
};

// Quick ordering : un collègue prend des appareils et les vend ailleurs. Ces ventes ne sont pas
// des ventes officielles (hors total, objectif, classement). Gardé sur le téléphone, comme dans l'app actuelle.
export type QoItem = { model_id: string; color_id: string; qty: number };
export type QoOut = { id: string; pdv_id: string; who: string; ts: string; items: QoItem[] };
export type QoRet = { id: string; pdv_id: string; who: string; model_id: string; color_id: string; qty: number; ts: string };
export type QoSale = Sale & { qo: string; qoPos: string; contact?: { telephone: string; email: string } };

type Op =
  | { op: 'sale'; sale: Sale; customer?: Customer }
  | { op: 'edit'; sale: Sale; customer?: Customer }
  | { op: 'del'; id: string }
  | { op: 'gt'; pdv_id: string; jour: string; nombre: number };

export type State = {
  userId: string | null;
  profile: Profile | null;
  pdvs: Pdv[];
  catalog: Catalog;
  sales: Sale[]; // mois en cours + mois précédent
  gt: Record<string, number>; // `${pdv_id}|${jour}`
  queue: Op[];
  qoOut: QoOut[];
  qoRet: QoRet[];
  qoSales: QoSale[];
  syncing: boolean;
  lastSync: string | null;
  syncError: string | null;
};

const initial: State = {
  userId: null,
  profile: null,
  pdvs: [],
  catalog: DEFAULT_CATALOG,
  sales: [],
  gt: {},
  queue: [],
  qoOut: [],
  qoRet: [],
  qoSales: [],
  syncing: false,
  lastSync: null,
  syncError: null,
};

let state: State = initial;
const listeners = new Set<() => void>();
const storageKey = (uid: string) => `sales-expert:v1:${uid}`;

function set(patch: Partial<State>, persist = true) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  if (persist && state.userId) {
    const { syncing, syncError, ...rest } = state;
    AsyncStorage.setItem(storageKey(state.userId), JSON.stringify(rest)).catch(() => {});
  }
}

export function getState() {
  return state;
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => select(state),
    () => select(state),
  );
}

/** Charge les données gardées sur le téléphone pour cet utilisateur, puis synchronise. */
export async function openSession(userId: string) {
  let saved: Partial<State> = {};
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (raw) saved = JSON.parse(raw);
  } catch {}
  set({ ...initial, ...saved, userId, syncing: false, syncError: null }, false);
  sync().catch(() => {});
}

export function closeSession() {
  set({ ...initial }, false);
}

// ---------- Actions ----------

export function newId() {
  return Crypto.randomUUID();
}

export function addSale(sale: Omit<Sale, 'id'>, customer?: Omit<Customer, 'id'>) {
  const cust = customer ? { ...customer, id: newId() } : undefined;
  const s: Sale = { ...sale, id: newId(), customer_id: cust ? cust.id : null };
  set({ sales: [...state.sales, s], queue: [...state.queue, { op: 'sale', sale: s, customer: cust }] });
  flushSoon();
  return s;
}

export function editSale(sale: Sale, customer?: Customer) {
  const s = { ...sale, customer_id: customer ? customer.id : sale.customer_id };
  // Si la vente n'est pas encore partie, on remplace directement l'envoi en attente.
  let merged = false;
  const queue = state.queue.map((q) => {
    if (q.op === 'sale' && q.sale.id === s.id) {
      merged = true;
      return { op: 'sale', sale: s, customer: customer ?? q.customer } as Op;
    }
    return q;
  });
  if (!merged) queue.push({ op: 'edit', sale: s, customer });
  set({ sales: state.sales.map((x) => (x.id === s.id ? s : x)), queue });
  flushSoon();
}

export function deleteSale(id: string) {
  const wasPending = state.queue.some((q) => q.op === 'sale' && q.sale.id === id);
  const queue = state.queue.filter((q) => !((q.op === 'sale' || q.op === 'edit') && q.sale.id === id));
  if (!wasPending) queue.push({ op: 'del', id });
  set({ sales: state.sales.filter((x) => x.id !== id), queue });
  flushSoon();
}

export function setGt(pdv_id: string, jour: string, nombre: number) {
  const n = Math.max(0, nombre);
  const queue = state.queue.filter((q) => !(q.op === 'gt' && q.pdv_id === pdv_id && q.jour === jour));
  queue.push({ op: 'gt', pdv_id, jour, nombre: n });
  set({ gt: { ...state.gt, [`${pdv_id}|${jour}`]: n }, queue });
  flushSoon();
}

export async function updateProfile(patch: Partial<Pick<Profile, 'pdv_id' | 'nom'>>) {
  if (!state.profile) return;
  const { error } = await supabase.from('profiles').update(patch).eq('id', state.profile.id);
  if (error) throw error;
  set({ profile: { ...state.profile, ...patch } });
}

// ---------- Quick ordering ----------

const key = (m: string, c: string) => `${m}.${c}`;

/** Appareils encore chez chaque collègue (ou chez un seul), par « modèle.couleur ». */
export function qoBalance(st: State, pdv_id: string, who?: string): Record<string, number> {
  const b: Record<string, number> = {};
  const mine = (x: { pdv_id: string }, w: string) => x.pdv_id === pdv_id && (!who || w === who);
  for (const o of st.qoOut) if (mine(o, o.who)) for (const it of o.items) b[key(it.model_id, it.color_id)] = (b[key(it.model_id, it.color_id)] ?? 0) + it.qty;
  for (const x of st.qoSales) if (mine(x, x.qo)) b[key(x.model_id, x.color_id)] = (b[key(x.model_id, x.color_id)] ?? 0) - 1;
  for (const t of st.qoRet) if (mine(t, t.who)) b[key(t.model_id, t.color_id)] = (b[key(t.model_id, t.color_id)] ?? 0) - t.qty;
  return b;
}

export function qoTotals(st: State, pdv_id: string, who?: string) {
  const f = (x: { pdv_id: string }, w: string) => x.pdv_id === pdv_id && (!who || w === who);
  const out = st.qoOut.filter((o) => f(o, o.who)).reduce((a, o) => a + o.items.reduce((n, i) => n + i.qty, 0), 0);
  const sold = st.qoSales.filter((x) => f(x, x.qo)).length;
  const ret = st.qoRet.filter((t) => f(t, t.who)).reduce((a, t) => a + t.qty, 0);
  return { out, sold, ret, left: out - sold - ret };
}

export function qoNames(st: State, pdv_id: string): string[] {
  return [...new Set(st.qoOut.filter((o) => o.pdv_id === pdv_id).map((o) => o.who))];
}

export function addQoOut(pdv_id: string, who: string, items: QoItem[]) {
  const o: QoOut = { id: newId(), pdv_id, who: who.trim(), ts: new Date().toISOString(), items: items.filter((i) => i.qty > 0) };
  set({ qoOut: [...state.qoOut, o] });
  return o;
}

export function addQoReturn(pdv_id: string, who: string, model_id: string, color_id: string) {
  set({ qoRet: [...state.qoRet, { id: newId(), pdv_id, who, model_id, color_id, qty: 1, ts: new Date().toISOString() }] });
}

export function addQoSale(sale: Omit<QoSale, 'id'>) {
  const s: QoSale = { ...sale, id: newId() };
  set({ qoSales: [...state.qoSales, s] });
  return s;
}

export function editQoSale(sale: QoSale) {
  set({ qoSales: state.qoSales.map((x) => (x.id === sale.id ? sale : x)) });
}

export function deleteQoSale(id: string) {
  set({ qoSales: state.qoSales.filter((x) => x.id !== id) });
}

// ---------- Synchronisation ----------

let timer: ReturnType<typeof setTimeout> | null = null;
function flushSoon() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    flush().catch(() => {});
  }, 800);
}

const saleRow = (s: Sale) => ({
  id: s.id,
  pdv_id: s.pdv_id,
  model_id: s.model_id,
  color_id: s.color_id,
  categorie: s.categorie,
  user_type: s.user_type,
  bons_referral: s.categorie === 'ref' ? Math.max(1, s.bons_referral) : 0,
  parrain: s.parrain || null,
  code_unique: s.code_unique || null,
  customer_id: s.customer_id,
  vendu_le: s.vendu_le,
});

async function runOp(q: Op) {
  if (q.op === 'sale' || q.op === 'edit') {
    if (q.customer) {
      const { error } = await supabase.from('customers').upsert(q.customer);
      if (error) throw error;
    }
    if (q.op === 'sale') {
      const { error } = await supabase.from('sales').upsert(saleRow(q.sale));
      if (error) throw error;
    } else {
      const { id, ...row } = saleRow(q.sale);
      const { data, error } = await supabase.from('sales').update(row).eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Vente introuvable sur le serveur');
    }
  } else if (q.op === 'del') {
    const { error } = await supabase.from('sales').delete().eq('id', q.id);
    if (error) throw error;
  } else if (q.op === 'gt') {
    const { error } = await supabase
      .from('get_try_logs')
      .upsert({ pdv_id: q.pdv_id, jour: q.jour, nombre: q.nombre }, { onConflict: 'user_id,pdv_id,jour' });
    if (error) throw error;
  }
}

let flushing = false;
export async function flush() {
  if (flushing || !state.userId) return;
  const net = await NetInfo.fetch();
  if (net.isConnected === false) return;
  flushing = true;
  try {
    while (state.queue.length) {
      const q = state.queue[0];
      await runOp(q);
      set({ queue: state.queue.slice(1) });
    }
    set({ syncError: null }, false);
  } catch (e) {
    set({ syncError: (e as Error).message || 'Envoi impossible' }, false);
  } finally {
    flushing = false;
  }
}

/** Envoie les modifications en attente, puis relit profil, points de vente, catalogue et ventes. */
export async function sync() {
  if (!state.userId || state.syncing) return;
  set({ syncing: true }, false);
  try {
    await flush();
    const uid = state.userId;
    const [prof, pdvs, models, colors, mc] = await Promise.all([
      supabase.from('profiles').select('id,nom,role,pdv_id,objectif_las_mois').eq('id', uid).maybeSingle(),
      supabase.from('points_de_vente').select('id,nom,ville').order('nom'),
      supabase.from('device_models').select('*').order('ordre'),
      supabase.from('device_colors').select('*'),
      supabase.from('model_colors').select('model_id,color_id'),
    ]);
    for (const r of [prof, pdvs, models, colors, mc]) if (r.error) throw r.error;

    let catalog = state.catalog;
    if (models.data?.length && colors.data?.length) {
      const order = (mid: string) => DEFAULT_CATALOG.models.find((m) => m.id === mid)?.colors ?? [];
      catalog = {
        colors: Object.fromEntries(colors.data.map((c) => [c.id, c])),
        models: models.data.map((m) => {
          const ids = (mc.data ?? []).filter((x) => x.model_id === m.id).map((x) => x.color_id);
          const ref = order(m.id);
          ids.sort((a, b) => (ref.indexOf(a) + 99 * +(ref.indexOf(a) < 0)) - (ref.indexOf(b) + 99 * +(ref.indexOf(b) < 0)));
          return { ...m, colors: ids };
        }),
      };
    }

    // Ventes depuis le début du mois précédent (assez pour le jour, la semaine et le mois).
    const from = new Date(monthStart(new Date()));
    from.setMonth(from.getMonth() - 1);
    const rows: any[] = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await supabase
        .from('sales')
        .select('*,customers(prenom,nom)')
        .eq('user_id', uid)
        .gte('vendu_le', from.toISOString())
        .order('vendu_le')
        .range(i, i + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) break;
    }
    const { data: gts, error: gtErr } = await supabase
      .from('get_try_logs')
      .select('pdv_id,jour,nombre')
      .eq('user_id', uid)
      .gte('jour', dayKey(from));
    if (gtErr) throw gtErr;

    // Ce qui est encore en attente d'envoi reste prioritaire sur le serveur.
    const pendingIds = new Set(state.queue.flatMap((q) => (q.op === 'sale' || q.op === 'edit' ? [q.sale.id] : [])));
    const deleted = new Set(state.queue.flatMap((q) => (q.op === 'del' ? [q.id] : [])));
    const server: Sale[] = rows
      .filter((r) => !pendingIds.has(r.id) && !deleted.has(r.id))
      .map((r) => ({
        id: r.id,
        pdv_id: r.pdv_id,
        model_id: r.model_id,
        color_id: r.color_id,
        categorie: r.categorie,
        user_type: r.user_type,
        bons_referral: r.bons_referral,
        parrain: r.parrain,
        code_unique: r.code_unique,
        customer_id: r.customer_id,
        client: r.customers ? [r.customers.prenom, r.customers.nom].filter(Boolean).join(' ') : '',
        vendu_le: r.vendu_le,
      }));
    const local = state.sales.filter((s) => pendingIds.has(s.id));
    const gt: Record<string, number> = {};
    for (const g of gts ?? []) gt[`${g.pdv_id}|${g.jour}`] = g.nombre;
    for (const q of state.queue) if (q.op === 'gt') gt[`${q.pdv_id}|${q.jour}`] = q.nombre;

    set({
      profile: (prof.data as Profile) ?? state.profile,
      pdvs: pdvs.data ?? state.pdvs,
      catalog,
      sales: [...server, ...local].sort((a, b) => a.vendu_le.localeCompare(b.vendu_le)),
      gt,
      lastSync: new Date().toISOString(),
    });
    set({ syncing: false, syncError: null }, false);
  } catch (e) {
    set({ syncing: false, syncError: (e as Error).message || 'Synchronisation impossible' }, false);
  }
}

// Renvoyer la file d'attente dès que le réseau revient.
NetInfo.addEventListener((s) => {
  if (s.isConnected && state.queue.length) flush().catch(() => {});
});

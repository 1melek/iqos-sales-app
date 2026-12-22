import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';

import { Button, Card, Chip, Field, Label, Muted, Notice, Row, Stepper, useTheme } from '@/components/ui';
import { CATEGORIES, Categorie, UserType } from '@/lib/catalog';
import { addQoSale, addSale, Customer, editQoSale, editSale, getState, newId, qoBalance, qoNames, qoTotals, useStore } from '@/lib/store';

const EMPTY = { prenom: '', nom: '', telephone: '', email: '' };

export default function Vendre() {
  const t = useTheme();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const catalog = useStore((s) => s.catalog);
  const profile = useStore((s) => s.profile);
  const pdvs = useStore((s) => s.pdvs);
  const pdvName = pdvs.find((p) => p.id === profile?.pdv_id)?.nom;

  const [model, setModel] = useState<string | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const [cat, setCat] = useState<Categorie>('full');
  const [ut, setUt] = useState<UserType | null>(null);
  const [bons, setBons] = useState(1);
  const [parrain, setParrain] = useState('');
  const [withClient, setWithClient] = useState(false);
  const [client, setClient] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [done, setDone] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  // Mode « Quick ordering » : vente faite par un collègue avec des appareils sortis en QO.
  const [mode, setMode] = useState<'me' | 'qo'>('me');
  const [qoWho, setQoWho] = useState('');
  const [qoPos, setQoPos] = useState('');
  const st = useStore((s) => s);

  const m = catalog.models.find((x) => x.id === model);

  function reset() {
    setModel(null);
    setColor(null);
    setCat('full');
    setUt(null);
    setBons(1);
    setParrain('');
    setWithClient(false);
    setClient(EMPTY);
    setConsent(false);
    setEditing(null);
    setQoPos('');
  }

  // Ouvrir une vente existante en modification (depuis « Mes ventes »).
  useEffect(() => {
    if (!edit) return;
    const qs = getState().qoSales.find((x) => x.id === edit);
    const s = qs ?? getState().sales.find((x) => x.id === edit);
    if (!s) return;
    setEditing(s.id);
    setMode(qs ? 'qo' : 'me');
    if (qs) {
      setQoWho(qs.qo);
      setQoPos(qs.qoPos);
    }
    setModel(s.model_id);
    setColor(s.color_id);
    setCat(s.categorie);
    setUt(s.user_type);
    setBons(Math.max(1, s.bons_referral));
    setParrain(s.parrain ?? '');
    setWithClient(false);
    setClient(EMPTY);
    setConsent(false);
    setDone('');
    router.setParams({ edit: undefined });
  }, [edit]);

  // MGM = toujours LAS, Referral = toujours LAU.
  const forcedUt: UserType | null = cat === 'mgm' ? 'las' : cat === 'ref' ? 'lau' : null;
  const effectiveUt = forcedUt ?? ut;

  const hasClientData = withClient && Object.values(client).some((v) => v.trim());
  const pdvId = profile?.pdv_id ?? null;
  const names = useMemo(() => (pdvId ? qoNames(st, pdvId) : []), [st, pdvId]);
  const balance = useMemo(() => (pdvId && qoWho ? qoBalance(st, pdvId, qoWho) : {}), [st, pdvId, qoWho]);
  useEffect(() => {
    if (mode === 'qo' && !qoWho && names.length) setQoWho(names[0]);
  }, [mode, qoWho, names]);
  // En modification, l'appareil de la vente elle-même compte comme disponible.
  const editedQo = editing ? st.qoSales.find((x) => x.id === editing) : undefined;
  const qoLeft = (m: string, c: string) =>
    (balance[`${m}.${c}`] ?? 0) + (editedQo && editedQo.qo === qoWho && editedQo.model_id === m && editedQo.color_id === c ? 1 : 0);

  const problem = useMemo(() => {
    if (!pdvId) return "Choisis d'abord ton point de vente dans l'onglet Compte.";
    if (mode === 'qo') {
      if (!names.length) return "Enregistre d'abord une sortie dans le menu › Quick ordering.";
      if (!qoWho) return 'Choisis le collègue.';
    }
    if (!model) return 'Choisis le modèle.';
    if (!color) return 'Choisis la couleur.';
    if (mode === 'qo' && qoLeft(model, color) <= 0) return `${qoWho} n'a plus de ${m?.nom} ${catalog.colors[color]?.nom} en QO.`;
    if (!effectiveUt) return 'Choisis LAU ou LAS.';
    if (mode === 'qo' && !qoPos.trim()) return 'Écris le point de vente (POS) où le collègue a vendu.';
    if (hasClientData && !consent) return "Coche l'accord du client avant d'enregistrer sa fiche.";
    return '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdvId, mode, names, qoWho, qoPos, balance, editedQo, model, color, effectiveUt, hasClientData, consent]);

  function save() {
    if (problem || !profile?.pdv_id || !model || !color || !effectiveUt) return;
    const customer: Omit<Customer, 'id'> | undefined = hasClientData
      ? {
          prenom: client.prenom.trim(),
          nom: client.nom.trim(),
          telephone: client.telephone.trim(),
          email: client.email.trim().toLowerCase(),
          consentement_le: new Date().toISOString(),
        }
      : undefined;
    const base = {
      pdv_id: profile.pdv_id,
      model_id: model,
      color_id: color,
      categorie: cat,
      user_type: effectiveUt,
      bons_referral: cat === 'ref' ? bons : 0,
      parrain: cat === 'mgm' && parrain.trim() ? parrain.trim() : null,
      code_unique: null,
    };
    const label = `${m?.nom} ${catalog.colors[color]?.nom}`;
    if (mode === 'qo') {
      // Vente QO : gardée sur le téléphone, hors ventes officielles. La fiche client n'est pas envoyée au serveur.
      const clientName = hasClientData ? `${client.prenom.trim()} ${client.nom.trim()}`.trim() : '';
      const contact = hasClientData ? { telephone: client.telephone.trim(), email: client.email.trim().toLowerCase() } : undefined;
      if (editing && editedQo) {
        editQoSale({ ...editedQo, ...base, pdv_id: editedQo.pdv_id, qo: qoWho, qoPos: qoPos.trim(), client: clientName || editedQo.client, contact: contact ?? editedQo.contact });
        setDone(`Vente QO modifiée : ${label}`);
      } else {
        addQoSale({ ...base, customer_id: null, client: clientName, contact, vendu_le: new Date().toISOString(), qo: qoWho, qoPos: qoPos.trim() });
        setDone(`Vente QO enregistrée : ${label} (${qoWho}, ${qoPos.trim()})`);
      }
      reset();
      return;
    }
    if (editing) {
      const old = getState().sales.find((x) => x.id === editing);
      if (old) {
        const cust = customer ? { ...customer, id: old.customer_id ?? newId() } : undefined;
        editSale(
          { ...old, ...base, pdv_id: old.pdv_id, client: cust ? `${cust.prenom} ${cust.nom}`.trim() : old.client },
          cust,
        );
      }
      setDone(`Vente modifiée : ${label}`);
    } else {
      addSale(
        { ...base, customer_id: null, client: customer ? `${customer.prenom} ${customer.nom}`.trim() : '', vendu_le: new Date().toISOString() },
        customer,
      );
      setDone(`Vente enregistrée : ${label}`);
    }
    reset();
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {editing ? (
        <Notice text="Tu modifies une vente déjà enregistrée." />
      ) : (
        <Muted>{pdvName ? `Point de vente : ${pdvName}` : 'Aucun point de vente choisi'}</Muted>
      )}
      {done ? <Notice text={done} kind="good" /> : null}

      <Row>
        <Chip label="Ma vente" selected={mode === 'me'} onPress={() => setMode('me')} disabled={!!editing && mode !== 'me'} />
        <Chip label="Quick ordering" selected={mode === 'qo'} onPress={() => setMode('qo')} disabled={!!editing && mode !== 'qo'} />
      </Row>

      {mode === 'qo' && (
        <Card>
          {names.length ? (
            <>
              <View>
                <Label>Collègue</Label>
                <Row>
                  {names.map((w) => (
                    <Chip key={w} label={`${w} · ${qoTotals(st, pdvId!, w).left}`} selected={qoWho === w} onPress={() => setQoWho(w)} />
                  ))}
                </Row>
              </View>
              {qoWho ? (
                <Muted>
                  {Object.entries(balance).filter(([, n]) => n > 0).length
                    ? `Chez ${qoWho} : ` +
                      Object.entries(balance)
                        .filter(([, n]) => n > 0)
                        .map(([k, n]) => {
                          const [mm, cc] = k.split('.');
                          return `${n} ${catalog.models.find((x) => x.id === mm)?.libelle_vente ?? mm} ${catalog.colors[cc]?.court ?? cc}`;
                        })
                        .join(', ')
                    : `${qoWho} n'a plus d'appareil en QO.`}
                </Muted>
              ) : null}
              <Field label="Point de vente du collègue (POS)" value={qoPos} onChangeText={setQoPos} autoComplete="off" />
              {(() => {
                const used = [...new Set(st.qoSales.map((x) => x.qoPos).filter(Boolean))];
                return used.length ? (
                  <Row>
                    {used.slice(-6).map((p) => (
                      <Chip key={p} label={p} selected={qoPos.trim() === p} onPress={() => setQoPos(p)} />
                    ))}
                  </Row>
                ) : null;
              })()}
              <Muted>Les ventes QO ne comptent pas dans tes ventes officielles, ton objectif ni le classement.</Muted>
            </>
          ) : (
            <Muted>Enregistre d'abord une sortie dans le menu › Quick ordering.</Muted>
          )}
        </Card>
      )}

      <Card>
        <View>
          <Label>Modèle</Label>
          <Row>
            {catalog.models.map((x) => (
              <Chip
                key={x.id}
                label={x.nom}
                selected={model === x.id}
                onPress={() => {
                  setModel(x.id);
                  if (color && !x.colors.includes(color)) setColor(null);
                  setDone('');
                }}
              />
            ))}
          </Row>
        </View>
        {m && (
          <View>
            <Label>Couleur</Label>
            <Row>
              {m.colors.map((c) => (
                <Chip
                key={c}
                label={mode === 'qo' ? `${catalog.colors[c]?.nom ?? c} (${qoLeft(m.id, c)})` : catalog.colors[c]?.nom ?? c}
                dot={catalog.colors[c]?.hex}
                selected={color === c}
                onPress={() => setColor(c)}
                disabled={mode === 'qo' && qoLeft(m.id, c) <= 0 && color !== c}
              />
              ))}
            </Row>
          </View>
        )}
      </Card>

      <Card>
        <View>
          <Label>Type de vente</Label>
          <Row>
            {CATEGORIES.map((c) => (
              <Chip key={c.id} label={c.label} selected={cat === c.id} onPress={() => setCat(c.id)} />
            ))}
          </Row>
        </View>
        <View>
          <Label>Client</Label>
          <Row>
            <Chip label="LAS (fumeur)" selected={effectiveUt === 'las'} onPress={() => setUt('las')} disabled={forcedUt === 'lau'} />
            <Chip label="LAU (utilisateur)" selected={effectiveUt === 'lau'} onPress={() => setUt('lau')} disabled={forcedUt === 'las'} />
          </Row>
          {forcedUt && (
            <Muted style={{ marginTop: 6 }}>{cat === 'mgm' ? 'Une vente MGM est toujours LAS.' : 'Une vente Referral est toujours LAU.'}</Muted>
          )}
        </View>
        {cat === 'ref' && (
          <View>
            <Label>Bons de 30 DT utilisés</Label>
            <Row style={{ alignItems: 'center' }}>
              <Stepper value={bons} onChange={(n) => setBons(Math.max(1, n))} />
            </Row>
          </View>
        )}
        {cat === 'mgm' && <Field label="Parrain (facultatif)" value={parrain} onChangeText={setParrain} placeholder="Nom du LAU qui a donné son code" />}
      </Card>

      {!editing && (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: t.fg, fontSize: 16, fontWeight: '600' }}>Ajouter la fiche du client</Text>
            <Switch value={withClient} onValueChange={setWithClient} />
          </View>
          {withClient && (
            <>
              <Field label="Prénom" value={client.prenom} onChangeText={(v) => setClient({ ...client, prenom: v })} autoComplete="off" />
              <Field label="Nom" value={client.nom} onChangeText={(v) => setClient({ ...client, nom: v })} autoComplete="off" />
              <Field label="Téléphone" value={client.telephone} onChangeText={(v) => setClient({ ...client, telephone: v })} keyboardType="phone-pad" autoComplete="off" />
              <Field label="E-mail" value={client.email} onChangeText={(v) => setClient({ ...client, email: v })} keyboardType="email-address" autoCapitalize="none" autoComplete="off" />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Switch value={consent} onValueChange={setConsent} />
                <Text style={{ color: t.fg, flex: 1 }}>Le client est d'accord pour que ses coordonnées soient enregistrées.</Text>
              </View>
              <Muted>La fiche du client n'apparaît jamais dans les rapports WhatsApp.</Muted>
            </>
          )}
        </Card>
      )}

      {problem ? <Muted>{problem}</Muted> : null}
      <Button title={editing ? 'Enregistrer les modifications' : mode === 'qo' ? 'Enregistrer la vente QO' : 'Enregistrer la vente'} onPress={save} disabled={!!problem} />
      {editing && <Button title="Annuler la modification" kind="secondary" onPress={reset} />}
    </ScrollView>
  );
}

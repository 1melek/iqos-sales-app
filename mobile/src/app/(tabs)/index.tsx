import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';

import { Button, Card, Chip, Field, Label, Muted, Notice, Row, Stepper, useTheme } from '@/components/ui';
import { CATEGORIES, Categorie, UserType } from '@/lib/catalog';
import { addSale, Customer, editSale, getState, newId, useStore } from '@/lib/store';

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
  }

  // Ouvrir une vente existante en modification (depuis « Mes ventes »).
  useEffect(() => {
    if (!edit) return;
    const s = getState().sales.find((x) => x.id === edit);
    if (!s) return;
    setEditing(s.id);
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
  const problem = useMemo(() => {
    if (!profile?.pdv_id) return "Choisis d'abord ton point de vente dans l'onglet Compte.";
    if (!model) return 'Choisis le modèle.';
    if (!color) return 'Choisis la couleur.';
    if (!effectiveUt) return 'Choisis LAU ou LAS.';
    if (hasClientData && !consent) return "Coche l'accord du client avant d'enregistrer sa fiche.";
    return '';
  }, [profile?.pdv_id, model, color, effectiveUt, hasClientData, consent]);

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
                <Chip key={c} label={catalog.colors[c]?.nom ?? c} dot={catalog.colors[c]?.hex} selected={color === c} onPress={() => setColor(c)} />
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
      <Button title={editing ? 'Enregistrer les modifications' : 'Enregistrer la vente'} onPress={save} disabled={!!problem} />
      {editing && <Button title="Annuler la modification" kind="secondary" onPress={reset} />}
    </ScrollView>
  );
}

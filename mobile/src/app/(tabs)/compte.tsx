import { useState } from 'react';
import { Modal, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Button, Card, Chip, Field, Muted, Notice, Row, Title, useTheme } from '@/components/ui';
import { dateLabel, timeLabel } from '@/lib/dates';
import { sync, updateProfile, useStore } from '@/lib/store';
import { frError, supabase } from '@/lib/supabase';

const ROLE: Record<string, string> = { sales_expert: 'Sales Expert', superviseur: 'Superviseur', admin: 'Admin' };

export default function Compte() {
  const t = useTheme();
  const profile = useStore((s) => s.profile);
  const pdvs = useStore((s) => s.pdvs);
  const queue = useStore((s) => s.queue.length);
  const syncing = useStore((s) => s.syncing);
  const lastSync = useStore((s) => s.lastSync);
  const syncError = useStore((s) => s.syncError);
  const [pdvMsg, setPdvMsg] = useState('');
  const [pwOpen, setPwOpen] = useState(false);

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={syncing} onRefresh={() => sync()} />}
    >
      <Card>
        <Title>{profile?.nom ?? '…'}</Title>
        <Muted>{profile ? ROLE[profile.role] ?? profile.role : 'Chargement du profil…'}</Muted>
        {profile && <Muted>Objectif : {profile.objectif_las_mois} LAS par mois</Muted>}
      </Card>

      <Card>
        <Title>Synchronisation</Title>
        {queue ? (
          <Notice text={`${queue} modification${queue > 1 ? 's' : ''} en attente d'envoi. Elles partent dès qu'il y a du réseau.`} />
        ) : (
          <Notice kind="good" text="Tout est envoyé." />
        )}
        {syncError ? <Text style={{ color: t.danger }}>Dernière erreur : {syncError}</Text> : null}
        {lastSync ? <Muted>Dernière mise à jour : {dateLabel(lastSync)} à {timeLabel(lastSync)}</Muted> : null}
        <Button title="Synchroniser maintenant" kind="secondary" onPress={() => sync()} loading={syncing} />
      </Card>

      <Card>
        <Title>Mon point de vente</Title>
        <Row>
          {pdvs.map((p) => (
            <Chip
              key={p.id}
              label={p.nom}
              selected={profile?.pdv_id === p.id}
              onPress={async () => {
                setPdvMsg('');
                try {
                  await updateProfile({ pdv_id: p.id });
                  setPdvMsg(`Point de vente : ${p.nom}`);
                } catch (e) {
                  setPdvMsg(frError(e));
                }
              }}
            />
          ))}
        </Row>
        {pdvMsg ? <Muted>{pdvMsg}</Muted> : null}
      </Card>

      <Card>
        <Button title="Changer mon mot de passe" kind="secondary" onPress={() => setPwOpen(true)} />
        <Button title="Se déconnecter" kind="secondary" onPress={() => supabase.auth.signOut()} />
        {queue ? <Muted>Attention : les modifications en attente restent sur ce téléphone et partiront à ta prochaine connexion.</Muted> : null}
      </Card>
      <PasswordModal visible={pwOpen} onClose={() => setPwOpen(false)} />
    </ScrollView>
  );
}

function PasswordModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    if (a.length < 6) return setMsg({ text: 'Le mot de passe doit faire au moins 6 caractères.' });
    if (a !== b) return setMsg({ text: 'Les deux mots de passe sont différents.' });
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: a });
    setBusy(false);
    if (error) return setMsg({ text: frError(error) });
    setMsg({ text: 'Mot de passe changé.', ok: true });
    setA('');
    setB('');
  }
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 }}>
        <Card>
          <Title>Nouveau mot de passe</Title>
          <Field label="Nouveau mot de passe" value={a} onChangeText={setA} secureTextEntry autoComplete="new-password" />
          <Field label="Répète le mot de passe" value={b} onChangeText={setB} secureTextEntry autoComplete="new-password" />
          {msg ? <Text style={{ color: msg.ok ? t.good : t.danger }}>{msg.text}</Text> : null}
          <Button title="Enregistrer" onPress={save} loading={busy} />
          <Button title="Fermer" kind="secondary" onPress={() => { setMsg(null); onClose(); }} />
        </Card>
      </View>
    </Modal>
  );
}

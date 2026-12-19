import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, Chip, Field, Muted, Notice, Row, Title, useTheme } from '@/components/ui';
import { frError, supabase } from '@/lib/supabase';

type Mode = 'login' | 'signup' | 'reset';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login() {
  const t = useTheme();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [nom, setNom] = useState('');
  const [pdv, setPdv] = useState<string | null>(null);
  const [pdvs, setPdvs] = useState<{ id: string; nom: string }[]>([]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [forgot, setForgot] = useState(false);

  useEffect(() => {
    if (mode !== 'signup' || pdvs.length) return;
    // La liste est lisible seulement une fois connecté : on la propose si elle est disponible.
    supabase
      .from('points_de_vente')
      .select('id,nom')
      .order('nom')
      .then(({ data }) => data && setPdvs(data));
  }, [mode, pdvs.length]);

  async function submit() {
    setMsg(null);
    const e = email.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) return setMsg({ text: 'Écris une adresse e-mail valide.' });
    setBusy(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: e, password });
        if (error) throw error;
      } else if (mode === 'signup') {
        if (!nom.trim()) throw new Error('Écris ton prénom et ton nom.');
        if (password.length < 6) throw new Error('Le mot de passe doit faire au moins 6 caractères.');
        if (password !== password2) throw new Error('Les deux mots de passe sont différents.');
        const pdvName = pdvs.find((p) => p.id === pdv)?.nom;
        const { data, error } = await supabase.auth.signUp({
          email: e,
          password,
          options: { data: { nom: nom.trim(), ...(pdvName ? { pdv: pdvName } : {}) } },
        });
        if (error) throw error;
        if (!data.session) {
          setMode('login');
          setMsg({ text: 'Compte créé. Confirme ton e-mail puis connecte-toi.', ok: true });
        }
      } else {
        if (!/^\d{6,10}$/.test(code.trim())) throw new Error('Écris le code reçu par e-mail.');
        if (password.length < 6) throw new Error('Le mot de passe doit faire au moins 6 caractères.');
        if (password !== password2) throw new Error('Les deux mots de passe sont différents.');
        const { error } = await supabase.auth.verifyOtp({ email: e, token: code.trim(), type: 'recovery' });
        if (error) throw error;
        const { error: e2 } = await supabase.auth.updateUser({ password });
        if (e2) throw e2;
      }
    } catch (err) {
      setMsg({ text: frError(err) });
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Mode, string> = {
    login: 'Connexion',
    signup: 'Créer mon compte',
    reset: 'Nouveau mot de passe',
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16, flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 4 }}>
            <Text style={{ color: t.fg, fontSize: 28, fontWeight: '800' }}>Sales Expert</Text>
            <Muted>Tes ventes, tes rapports et ton classement.</Muted>
          </View>
          <Card>
            <Title>{titles[mode]}</Title>
            {mode === 'signup' && <Field label="Prénom et nom" value={nom} onChangeText={setNom} autoComplete="name" />}
            <Field
              label="E-mail"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              inputMode="email"
            />
            {mode === 'reset' && (
              <Field label="Code reçu par e-mail" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" />
            )}
            <Field
              label={mode === 'reset' ? 'Nouveau mot de passe' : 'Mot de passe'}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
            {mode !== 'login' && (
              <Field label="Répète le mot de passe" value={password2} onChangeText={setPassword2} secureTextEntry autoComplete="new-password" />
            )}
            {mode === 'signup' && pdvs.length > 0 && (
              <View>
                <Muted style={{ marginBottom: 6 }}>Ton point de vente</Muted>
                <Row>
                  {pdvs.map((p) => (
                    <Chip key={p.id} label={p.nom} selected={pdv === p.id} onPress={() => setPdv(p.id)} />
                  ))}
                </Row>
              </View>
            )}
            {msg && <Notice text={msg.text} kind={msg.ok ? 'good' : 'warn'} />}
            <Button
              title={mode === 'login' ? 'Se connecter' : mode === 'signup' ? 'Créer mon compte' : 'Enregistrer le mot de passe'}
              onPress={submit}
              loading={busy}
            />
            {mode === 'login' ? (
              <>
                <Button title="Mot de passe oublié" kind="secondary" onPress={() => setForgot(true)} />
                <Button title="Créer un compte" kind="secondary" onPress={() => { setMsg(null); setMode('signup'); }} />
              </>
            ) : (
              <Button title="Retour à la connexion" kind="secondary" onPress={() => { setMsg(null); setMode('login'); }} />
            )}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
      <ForgotModal
        visible={forgot}
        initialEmail={email}
        onClose={() => setForgot(false)}
        onSent={(e) => {
          setForgot(false);
          setEmail(e);
          setCode('');
          setPassword('');
          setPassword2('');
          setMode('reset');
          setMsg({ text: `Code envoyé à ${e}. Regarde aussi dans les spams.`, ok: true });
        }}
      />
    </SafeAreaView>
  );
}

function ForgotModal({
  visible,
  initialEmail,
  onClose,
  onSent,
}: {
  visible: boolean;
  initialEmail: string;
  onClose: () => void;
  onSent: (email: string) => void;
}) {
  const t = useTheme();
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (visible) {
      setEmail(initialEmail);
      setErr('');
    }
  }, [visible, initialEmail]);

  async function send() {
    const e = email.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) return setErr('Écris une adresse e-mail valide.');
    setBusy(true);
    setErr('');
    const { error } = await supabase.auth.resetPasswordForEmail(e);
    setBusy(false);
    if (error) {
      setErr(
        /authorized|rate limit|too many/i.test(error.message)
          ? "L'e-mail n'a pas pu partir pour l'instant. Réessaie dans quelques minutes, ou demande à ton admin un mot de passe provisoire."
          : frError(error),
      );
      return;
    }
    onSent(e);
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 }}>
        <Card>
          <Title>Mot de passe oublié</Title>
          <Muted>Écris l'e-mail de ton compte : tu vas recevoir un code pour choisir un nouveau mot de passe.</Muted>
          <Field
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoFocus
            onSubmitEditing={send}
          />
          {err ? <Text style={{ color: t.danger }}>{err}</Text> : null}
          <Button title="Envoyer le code" onPress={send} loading={busy} />
          <Button title="Annuler" kind="secondary" onPress={onClose} />
        </Card>
      </View>
    </Modal>
  );
}

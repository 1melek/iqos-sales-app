import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// Clé publique (publishable) : elle peut être dans l'app. Les règles RLS de Supabase protègent les données.
export const SUPABASE_URL = 'https://qgmutzddetgapbpelpqj.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_jSpq9natfaII04KcV1GQWg_sQYDBy_Z';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Rafraîchir le jeton seulement quand l'app est au premier plan.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Message d'erreur lisible en français. */
export function frError(e: unknown): string {
  const m = (e as { message?: string })?.message || String(e);
  if (/invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/email not confirmed/i.test(m)) return "Confirme d'abord ton e-mail (regarde ta boîte de réception).";
  if (/already registered/i.test(m)) return 'Un compte existe déjà avec cet e-mail.';
  if (/password should be at least/i.test(m)) return 'Le mot de passe doit faire au moins 6 caractères.';
  if (/token has expired|otp.*(expired|invalid)|invalid.*otp/i.test(m)) return 'Code incorrect ou expiré.';
  if (/rate limit|too many/i.test(m)) return 'Trop de tentatives. Réessaie dans quelques minutes.';
  if (/network|fetch/i.test(m)) return 'Pas de connexion internet.';
  return m;
}

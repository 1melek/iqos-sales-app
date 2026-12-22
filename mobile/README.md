# Sales Expert : nouvelle app (React Native + Expo, TypeScript)

Remplace peu à peu l'app actuelle (fichier HTML emballé avec Capacitor, dossier racine du dépôt).
Les deux utilisent la même base Supabase et s'installent côte à côte sur Android.

## Déjà fait
- Connexion, création de compte, mot de passe oublié (code par e-mail), changer son mot de passe.
- Vendre : modèle, couleur, Full price / MGM / Referral, LAS / LAU (règles MGM = LAS, Referral = LAU), fiche client facultative avec accord.
- Mes ventes : jour par jour, Get & Try, modifier, supprimer (avec confirmation).
- Rapport de ventes du jour au format du groupe, envoi WhatsApp / copier / partager.
- Compte : point de vente, synchronisation, déconnexion.
- Quick ordering (menu latéral) : sorties chez les collègues, ventes QO (Vendre › Quick ordering, avec le POS), retours, rapport QO. Gardé sur le téléphone, hors ventes officielles.
- Hors ligne : tout est gardé sur le téléphone et envoyé dès que le réseau revient.

## À venir
Stats et objectif, classement, stock, arrivages, commandes, scan des codes, équipe (superviseurs), envoi automatique WhatsApp.

## Développer
```bash
cd mobile
npm ci
npx expo start        # puis ouvrir avec un build de développement
npx tsc --noEmit      # vérifier les types
```
L'APK est construit par GitHub Actions (`.github/workflows/mobile-apk.yml`) à chaque modification de `mobile/`,
et publié ici : https://github.com/1melek/iqos-sales-app/releases/download/expo-latest/sales-expert-nouvelle.apk

# Guide de Publication Mobile (Google Play Store & Apple App Store)

**Rassembler pour Régner** est conçu comme une application Web/PWA moderne empaquetée nativement grâce à **Capacitor 8** (`@capacitor/core@8.7.1`, `appId: fr.rassemblerpourregner.app`). Le même code source alimente la beta navigateur (PC, iPad, mobile) et les builds natifs Android/iOS sans réécriture.

---

## 1. Prérequis & Vérification avant publication

### A. Personnalités politiques & conformité Stores
Toutes les personnalités politiques réelles (13 candidats 2027 et 24 figures Matignon/Cabinet) sont **strictement centralisées dans un unique fichier** : `src/data/personRegistry.ts`.
- Aucun nom réel n'est écrit en dur dans les événements, la presse satirique ou les écrans.
- Le jeu inclut une bascule intégrée dans **Paramètres → Registre des noms** (`Vrais noms 2027` ↔ `Mode pseudonymes Stores`).
- Pour publier une version 100 % pseudonymisée par défaut sur les stores, il suffit de basculer `DEFAULT_PERSON_NAME_MODE` sur `'fictional_safe'` dans `src/data/personRegistry.ts` ou d'ajuster les libellés dans ce seul fichier.

### B. Licences cartographiques commerciales
Toutes les cartes sont pré-compilées en SVG hors-ligne dans `src/data/maps/` (0 appel réseau au runtime) à partir de sources 100 % compatibles avec une exploitation commerciale :
- **Monde** : Natural Earth / `world-atlas` (**Licence ISC**).
- **France (18 régions dont 5 DROM) & Paris (20 arrondissements)** : IGN Admin Express / `geo.api.gouv.fr` (**Licence Ouverte / Open Licence 2.0 — Etalab**).

### C. Service Worker PWA vs Natif
`src/main.tsx` n'enregistre le Service Worker PWA que lorsque `!Capacitor.isNativePlatform()`, évitant tout conflit de cache dans Android WebView / iOS WKWebView.

---

## 2. Build Android (Google Play Store — `.aab`)

Prérequis : Node 22+, Java 21 (OpenJDK 21), Android SDK 36.

```bash
# 1. Construire le bundle web de production
npm run build

# 2. Ajouter le projet Android (première fois uniquement)
npx cap add android

# 3. Synchroniser dist/ et les plugins Capacitor (Haptics, Preferences, StatusBar)
npx cap sync android

# 4. Générer un APK de test (debug)
cd android && ./gradlew assembleDebug

# 5. Générer l'App Bundle signé pour Google Play Console (release)
cd android && ./gradlew bundleRelease
```

L'artifact final se trouve dans `android/app/build/outputs/bundle/release/app-release.aab`.

---

## 3. Build iOS (Apple App Store & TestFlight — `.ipa`)

Prérequis : macOS avec Xcode 16+ et compte Apple Developer Program (Capacitor 8 utilise Swift Package Manager par défaut).

```bash
# 1. Construire le bundle web de production
npm run build

# 2. Ajouter le projet iOS (première fois uniquement)
npx cap add ios

# 3. Synchroniser dist/ et les plugins natifs
npx cap sync ios

# 4. Ouvrir dans Xcode pour signer, archiver et téléverser vers TestFlight / App Store Connect
npx cap open ios
```

Dans Xcode :
1. Sélectionnez **Product → Archive** avec le profil de signature Distribution.
2. Validez l'archive et cliquez sur **Distribute App → App Store Connect**.
3. Déployez d'abord sur **TestFlight** pour la phase de beta-tests iPhone / iPad.

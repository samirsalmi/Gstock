# Gestion Garage

Application de bureau **100 % hors ligne** pour un atelier de réparation et de personnalisation automobile :
clients, véhicules, stock de pièces, factures et certificats de garantie en PDF.

*(English summary below.)*

- Interface et documents en français, montants en dinars (DA), TVA activable par facture.
- Données dans **un seul fichier chiffré** sur le PC (`garage.dat`), sauvegardé automatiquement.
- Connexion **optionnelle** par nom d'utilisateur et mot de passe, sans internet.
- Le **nom du garage est intégré au logiciel** et imprimé sur chaque facture et garantie.

---

## 1. Avant de compiler : le nom du garage

Ouvrez `src-tauri/src/shop.rs` et remplacez `NOM DU GARAGE` par le nom exact du garage :

```rust
pub const SHOP_NAME: &str = "GARAGE EL AMEL AUTO";
```

Ce nom n'est modifiable nulle part dans l'application. Il apparaît dans le titre de la fenêtre,
la barre latérale, et en en-tête de chaque PDF. Pour un autre garage, il faut recompiler.

> Gardez le code source privé : c'est ce qui empêche réellement quelqu'un de changer le nom et de revendre le logiciel.

## 2. Installer les outils (une seule fois, sur le PC du développeur)

Sous Windows 10 ou 11 :

1. **Microsoft C++ Build Tools** : <https://visualstudio.microsoft.com/visual-cpp-build-tools/>
   → cocher « Développement Desktop en C++ ».
2. **Rust** : <https://rustup.rs> (installer par défaut).
3. **Node.js LTS** : <https://nodejs.org>.

Détails officiels : <https://v2.tauri.app/start/prerequisites/>

## 3. Lancer en mode développement

Dans le dossier du projet :

```bash
npm install
npm run tauri dev
```

La première compilation Rust prend quelques minutes, les suivantes sont rapides.

> `npm run dev` seul ouvre l'interface dans un navigateur, avec un faux stockage (localStorage, **non chiffré**).
> Pratique pour retoucher l'interface, mais les PDF s'ouvrent dans un onglet au lieu d'être enregistrés.

## 4. Créer l'installateur

```bash
npm run tauri build
```

Résultat :

- `src-tauri/target/release/bundle/nsis/Gestion Garage_1.0.0_x64-setup.exe` (recommandé)
- `src-tauri/target/release/bundle/msi/Gestion Garage_1.0.0_x64_fr-FR.msi`

Copiez le `.exe` sur le PC du garage et lancez-le. WebView2 est déjà présent sur Windows 10/11 à jour.

## 5. Où sont les fichiers ?

| Quoi | Emplacement (Windows) |
| --- | --- |
| Données chiffrées | `%APPDATA%\dz.garage.gestion\garage.dat` |
| Sauvegardes automatiques | `%APPDATA%\dz.garage.gestion\sauvegardes\` (15 dernières) |
| Factures et garanties PDF | `Documents\<nom du garage>\Factures\` |

Le chemin exact du dossier de données est affiché dans **Paramètres → Sauvegardes**.

## 6. Sauvegardes et restauration

- Une copie de `garage.dat` est faite **à chaque démarrage** (après connexion), les 15 plus récentes sont gardées.
- **Paramètres → Sauvegarder maintenant** fait une copie immédiate ; **Ouvrir le dossier** l'affiche.
- Conseil : copiez régulièrement ce dossier sur une clé USB.

**Restaurer :** fermez l'application, copiez le fichier de sauvegarde voulu (`garage_AAAA-MM-JJ_hh-mm-ss.dat`)
dans le dossier de données, renommez-le en `garage.dat` (remplacez l'ancien), relancez.

Une sauvegarde garde le mot de passe qui était actif au moment où elle a été faite.

## 7. Sécurité

- Les données sont **toujours chiffrées** (XChaCha20-Poly1305). Un fichier modifié ou abîmé est refusé.
- **Connexion activée** (Paramètres → Sécurité) : la clé des données est protégée par le nom d'utilisateur
  et le mot de passe (Argon2id). Sans eux, les données sont illisibles.
- **Connexion désactivée** : la clé est protégée par un secret intégré au programme. Cela empêche
  d'ouvrir le fichier à la main, mais pas un expert qui dispose du logiciel.
- **Pas de récupération de mot de passe** (pas d'internet, pas de serveur). Notez-le en lieu sûr.
  En cas d'oubli, seule une sauvegarde faite avant l'activation de la connexion peut être restaurée.

## 8. Règles de fonctionnement

- Une facture contient des services, des pièces du stock, ou les deux. Les pièces sont **retirées du stock** à l'enregistrement.
- Une facture enregistrée **ne se modifie pas**. En cas d'erreur : **Annuler la facture** (les pièces reviennent en stock), puis en refaire une.
- Numérotation par année : `F-2026-0001`, et la garantie associée `G-2026-0001`. Le compteur repart à 1 chaque année.
  Le numéro peut être saisi à la création ou changé ensuite (**Changer le n°**) ; la garantie suit. Un numéro déjà pris est refusé.
  **Paramètres → Numérotation** règle le prochain numéro de l'année, par exemple pour continuer après des factures papier.
- Avec la TVA activée, les prix saisis sont **hors taxes** ; le taux par défaut (19 %) se règle dans Paramètres.
- La garantie (durée en jours ou mois, limite km facultative, conditions) se choisit sur chaque facture.
- Clients, véhicules, pièces et factures ont un bouton **Supprimer**, avec confirmation. Ce qui est déjà utilisé ailleurs
  reste lisible : une facture garde le nom du client, le véhicule et chaque ligne (désignation, référence, prix) ;
  les véhicules d'un client supprimé restent enregistrés avec son nom comme ancien propriétaire ; l'historique de stock
  garde la désignation d'une pièce supprimée.
- Supprimer une facture non annulée remet ses pièces en stock. Son numéro n'est jamais réutilisé.

### Listes (catégories, marques, modèles)

- Marque et modèle d'un véhicule, catégorie et marque d'une pièce : le champ propose des suggestions pendant la saisie.
  Une valeur nouvelle est ajoutée automatiquement à la liste à l'enregistrement.
- Au premier démarrage, les listes contiennent les marques et modèles courants en Algérie, des catégories et des marques de pièces
  (voir `src/lib/catalogue.ts`). Les données saisies avant cette version y sont versées automatiquement.
- L'onglet **Listes** permet d'ajouter, renommer, fusionner ou supprimer une entrée. Fusionner déplace toutes les fiches
  (pièces, véhicules) vers l'entrée choisie. Une entrée encore utilisée ne peut être supprimée qu'en la fusionnant dans une autre.
  Les factures déjà émises ne changent pas.
- Une pièce peut indiquer les véhicules sur lesquels elle se monte (marque + modèle, ou « tous les modèles » d'une marque).
  Sans véhicule indiqué, elle est considérée comme universelle. Sur une nouvelle facture, les pièces compatibles avec le
  véhicule choisi apparaissent en premier, puis les universelles, puis les autres.
- Les marques de véhicules s'affichent avec leur logo (listes, fiche véhicule, onglet Listes). Une marque sans logo
  affiche ses initiales. Les logos ne figurent ni sur les factures, ni sur les garanties, ni sur l'identité de l'application.

### Crédits

Logos des marques automobiles : [Simple Icons](https://simpleicons.org) (paquet npm `simple-icons`, licence CC0 1.0),
inclus dans l'application pour fonctionner hors ligne. Ces logos sont des marques déposées de leurs propriétaires ;
ils servent uniquement à indiquer la marque d'un véhicule et n'impliquent aucun partenariat. Simple Icons n'a pas
de logo pour Mercedes-Benz, Isuzu, Chery ni Geely : ces marques affichent leurs initiales.

## 9. Structure du code

```
src/                       Interface React + TypeScript (toute la logique métier)
  lib/types.ts             Modèle de données
  lib/billing.ts           Totaux, numérotation, mouvements de stock
  lib/pdf.ts               Facture et certificat de garantie (jsPDF)
  lib/format.ts            Montants, dates, montant en lettres
  lib/listes.ts            Listes de suggestions : ajout, renommage, fusion, compatibilités
  lib/catalogue.ts         Marques/modèles, catégories et marques de pièces de départ
  lib/store.tsx            Données en mémoire + enregistrement chiffré à chaque modification
  lib/backend.ts           Appels vers Rust (et faux backend navigateur)
  pages/                   Un fichier par écran
  components/              Formulaires et composants d'interface (style shadcn/ui)
src-tauri/                 Partie Rust (petite, commentée)
  src/shop.rs              ⚠️ Nom du garage
  src/store.rs             Fichier chiffré, sauvegardes (+ tests)
  src/lib.rs               Commandes appelées par l'interface
  tauri.conf.json          Fenêtre, installateur, sécurité
```

Tests de la partie chiffrement : `cd src-tauri && cargo test`.

---

## English summary

Offline Windows desktop app (Tauri 2 + React + TypeScript + Tailwind) for a car repair shop.

1. Set the shop name in `src-tauri/src/shop.rs` (compile-time constant, no setting in the app: this is the anti-resale measure).
2. Install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) (C++ Build Tools, Rust, Node.js).
3. `npm install`, then `npm run tauri dev` to run, `npm run tauri build` for the installer in `src-tauri/target/release/bundle/`.
4. Data: one encrypted file (`garage.dat`) in the app data folder, auto-backed-up at each launch. Rust only stores/encrypts data and writes PDFs; all business logic is TypeScript.

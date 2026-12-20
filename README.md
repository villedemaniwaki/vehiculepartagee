# Voiture partagée · Ville de Maniwaki

Application web mobile pour le véhicule partagé. Un code QR collé dans la voiture
ouvre la fiche ; l'employé la remplit au départ, sans créer de compte. Les réponses vont dans
une base de données Supabase. Le gestionnaire consulte le journal sur `journal.html`
avec son courriel et son mot de passe.

| Fichier | Rôle |
|---|---|
| `index.html`, `app.js` | Fiche à remplir (ouverte par le code QR) |
| `journal.html`, `journal.js` | Journal de bord protégé, version ordinateur : filtres, km parcourus, export PDF |
| `styles.css` | Thème aux couleurs de la Ville (3 couleurs en haut du fichier) |
| `config.js` | Adresse et clé publique Supabase |
| `sql/schema.sql` | Table, règles de sécurité et fonctions |
| `logo.png` | Logo de la Ville (blanc, sur fond bleu) |
| `sql/employes.sql` | Liste des employés pour la liste déroulante du nom |

## Mise en place (environ 20 minutes)

### 1. Supabase (gratuit)
1. Créez un projet sur https://supabase.com (région Canada si offerte).
2. **SQL Editor → New query** : collez `sql/schema.sql`, puis **Run**.
3. Dans le même éditeur, ajoutez votre courriel de gestionnaire :
   `insert into public.gestionnaires (email) values ('vous@exemple.com');`
4. **Authentication → Users → Add user** : créez votre compte (même courriel, mot de passe).
5. **Authentication → Sign In / Providers** : désactivez « Allow new users to sign up ».
6. **Project Settings → API** : copiez l'URL du projet et la clé `anon` (publique)
   dans `config.js`.

### 2. GitHub Pages
1. Poussez ces fichiers dans un dépôt GitHub.
2. **Settings → Pages** : source « Deploy from a branch », branche `main`, dossier `/ (root)`.
3. L'adresse sera `https://<compte>.github.io/<depot>/`.
   Avec un compte GitHub gratuit, le dépôt doit être public pour utiliser Pages.
   C'est sans risque : la clé `anon` est faite pour être publique et les règles SQL
   empêchent quiconque de lire les fiches sans être gestionnaire.

### 3. Code QR
Générez un code QR vers l'adresse GitHub Pages, imprimez-le et collez-le dans la voiture
(pare-soleil ou tableau de bord).

## Sécurité, en résumé
- Sans compte : on peut seulement **ajouter** une fiche, et voir le dernier kilométrage.
- Gestionnaire connecté et inscrit dans `gestionnaires` : **lecture** de toutes les fiches.
- Personne ne peut modifier ou supprimer une fiche depuis l'application
  (le faire au besoin dans Supabase → Table Editor).

## Modifier les questions
Ajoutez le champ dans `index.html`, l'envoi dans `app.js` (objet `fiche`), la colonne
dans `sql/schema.sql` (`alter table public.fiches add column ...`) et l'affichage dans
`journal.js`.

# My Fidelity — CRM (version hébergée)

CRM de pilotage de My Fidelity : tableau de bord, tunnel de vente (kanban),
prospects, revenus, relations et section Admin (membres, invitations,
rôles superadmin / vendeur).

Site **statique** (HTML + JS, aucune donnée codée en dur) + **Supabase**
comme base de données et authentification.

## Ce qui est déjà fait

- Site complet dans ce dépôt (`index.html`, `app.js`, `styles.css`).
- Schéma de base dans `supabase/migrations/001_crm.sql` (tables prospects,
  contacts, clients, activités, membres, invitations, paramètres + RLS).
- Données de départ dans `supabase/seed.sql` : 44 prospects, 2 clients,
  4 activités, reprises du CRM existant. **Aucun e-mail ni téléphone** :
  les contacts personnels ne sont pas dans ce dépôt.

## Mise en ligne — 3 étapes (environ 10 minutes)

### 1. Créer un projet Supabase dédié au CRM

Ne pas utiliser le projet ASaP Fidélité : le CRM a besoin de son propre
projet (ses tables n'y existent pas et la clé publishable ne peut pas
les créer).

1. https://supabase.com/dashboard > New project (plan gratuit suffit).
2. Dans le projet : **SQL Editor > New query**, colle le contenu de
   `supabase/migrations/001_crm.sql`, **Run**.
3. Toujours dans SQL Editor, colle `supabase/seed.sql`, **Run**.
4. **Authentication > Providers > Email** : activé par défaut. Pour
   éviter l'e-mail de confirmation au premier compte, désactive
   « Confirm email » dans **Authentication > Settings** (ou confirme
   le compte depuis l'e-mail reçu).
5. Note l'**URL du projet** et la **clé publishable (anon)**
   dans **Settings > API**. C'est la seule clé à utiliser dans le site.

### 2. Activer GitHub Pages

1. Sur ce dépôt : **Settings > Pages**.
2. **Build and deployment > Source : GitHub Actions**.
3. Le workflow `.github/workflows/pages.yml` déploie automatiquement
   à chaque push sur `main`. L'URL sera :
   `https://BMouchet04.github.io/my-fidelity-crm-/` (nom exact du dépôt créé : `my-fidelity-crm-`, avec un trait d'union final — le renommer en `my-fidelity-crm` dans Settings > General changerait l'URL en `.../my-fidelity-crm/`)

### 3. Se connecter

1. Ouvre l'URL du site. À la première ouverture, colle l'URL Supabase
   et la clé publishable (elles restent dans ton navigateur).
2. **Créer mon compte** avec ton courriel : tu deviens propriétaire
   superadmin. Crée ensuite le compte de Nicolas Ghibaudo, ou
   invite-le depuis la section **Admin** (code valable 7 jours,
   rôle superadmin ou vendeur).
3. La protection du dernier superadmin empêche de se retrouver sans
   administrateur actif.

## Sécurité

- Aucune clé secrète, aucun mot de passe, aucun e-mail de contact
  dans ce dépôt. La clé publishable est conçue pour être publique ;
  c'est le RLS (Row Level Security) qui protège les données : seuls
  les utilisateurs connectés peuvent lire/modifier le CRM.
- Les données vivent dans Supabase, pas dans le site : si le dépôt
  est public, il ne révèle que la structure de l'application.

-- ============================================================
-- My Fidelity CRM — migration 001
-- À exécuter dans l'éditeur SQL du projet Supabase du CRM
-- (Dashboard Supabase > SQL Editor > New query, coller, Run).
-- Ne PAS exécuter dans le projet ASaP Fidélité : le CRM a besoin
-- de son PROPRE projet Supabase (voir README.md).
-- ============================================================

-- ---------- Prospects (tunnel de vente) ----------
create table if not exists public.crm_prospects (
  id uuid primary key default gen_random_uuid(),
  org_name text not null unique,
  university text,
  city text,
  province text,
  stage text not null default 'a_contacter'
    check (stage in ('decouvert','a_contacter','contacte','engage','demo','proposition','negociation','gagne')),
  priority int not null default 2 check (priority between 1 and 3),
  stations int,
  website text,
  source text,
  next_action text,
  next_action_due date,
  fit_note text,
  monthly_value int not null default 300,
  last_contact_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Contacts ----------
create table if not exists public.crm_contacts (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid references public.crm_prospects(id) on delete set null,
  name text not null,
  role text,
  email text,
  phone text,
  is_decision_maker boolean not null default false,
  introduced_by_contact_id uuid references public.crm_contacts(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);

-- ---------- Clients / revenus ----------
create table if not exists public.crm_clients (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null unique references public.crm_prospects(id) on delete cascade,
  monthly_amount int not null default 300,
  status text not null default 'actif' check (status in ('actif','en_attente','resilie')),
  stations int,
  started_at date,
  notes text,
  created_at timestamptz not null default now()
);

-- ---------- Activités / historique ----------
create table if not exists public.crm_activities (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid references public.crm_prospects(id) on delete cascade,
  contact_id uuid references public.crm_contacts(id) on delete set null,
  title text not null,
  type text not null default 'note'
    check (type in ('courriel','appel','reunion','demo','suivi','note')),
  occurred_at timestamptz not null default now(),
  detail text,
  created_at timestamptz not null default now()
);

-- ---------- Membres de l'organisation (Admin) ----------
create table if not exists public.crm_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique, -- id Supabase Auth (auth.users), renseigné à la connexion
  name text not null,
  email text,
  role text not null default 'seller' check (role in ('superadmin','seller')),
  status text not null default 'actif' check (status in ('actif','suspendu')),
  is_owner boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);

-- ---------- Invitations ----------
create table if not exists public.crm_invites (
  id uuid primary key default gen_random_uuid(),
  email text,
  name text,
  role text not null default 'seller' check (role in ('superadmin','seller')),
  code_hash text not null,
  status text not null default 'en_attente' check (status in ('en_attente','utilisee','revoquee')),
  expires_at timestamptz not null,
  created_by uuid references public.crm_members(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- Paramètres ----------
create table if not exists public.crm_settings (
  id int primary key default 1,
  org_name text not null default 'My Fidelity',
  revenue_goal_monthly int,
  updated_at timestamptz not null default now()
);
insert into public.crm_settings (id, org_name) values (1, 'My Fidelity')
  on conflict (id) do nothing;

-- ---------- Sécurité : RLS ----------
-- Seuls les utilisateurs connectés (Benjamin et Nicolas, comptes créés
-- dans Supabase Auth) peuvent lire et modifier les données du CRM.
-- Aucune clé secrète n'est utilisée côté site : la clé publishable
-- (anon) du projet suffit, RLS fait le reste.
-- ---------- Sécurité : RLS ----------
-- Seuls les utilisateurs connectés (Benjamin et Nicolas, comptes créés
-- dans Supabase Auth) peuvent lire et modifier les données du CRM.
-- Aucune clé secrète n'est utilisée côté site : la clé publishable
-- (anon) du projet suffit, RLS fait le reste.
-- (Politiques écrites table par table : l'API SQL de Supabase n'accepte
-- pas le bloc DO $$ ... $$ avec FOREACH utilisé dans la version initiale.)
alter table public.crm_prospects enable row level security;
alter table public.crm_contacts enable row level security;
alter table public.crm_clients enable row level security;
alter table public.crm_activities enable row level security;
alter table public.crm_members enable row level security;
alter table public.crm_invites enable row level security;
alter table public.crm_settings enable row level security;

drop policy if exists "membres connectés : lecture" on public.crm_prospects;
create policy "membres connectés : lecture" on public.crm_prospects for select to authenticated using (true);
drop policy if exists "membres connectés : écriture" on public.crm_prospects;
create policy "membres connectés : écriture" on public.crm_prospects for all to authenticated using (true) with check (true);
drop policy if exists "membres connectés : lecture" on public.crm_contacts;
create policy "membres connectés : lecture" on public.crm_contacts for select to authenticated using (true);
drop policy if exists "membres connectés : écriture" on public.crm_contacts;
create policy "membres connectés : écriture" on public.crm_contacts for all to authenticated using (true) with check (true);
drop policy if exists "membres connectés : lecture" on public.crm_clients;
create policy "membres connectés : lecture" on public.crm_clients for select to authenticated using (true);
drop policy if exists "membres connectés : écriture" on public.crm_clients;
create policy "membres connectés : écriture" on public.crm_clients for all to authenticated using (true) with check (true);
drop policy if exists "membres connectés : lecture" on public.crm_activities;
create policy "membres connectés : lecture" on public.crm_activities for select to authenticated using (true);
drop policy if exists "membres connectés : écriture" on public.crm_activities;
create policy "membres connectés : écriture" on public.crm_activities for all to authenticated using (true) with check (true);
drop policy if exists "membres connectés : lecture" on public.crm_members;
create policy "membres connectés : lecture" on public.crm_members for select to authenticated using (true);
drop policy if exists "membres connectés : écriture" on public.crm_members;
create policy "membres connectés : écriture" on public.crm_members for all to authenticated using (true) with check (true);
drop policy if exists "membres connectés : lecture" on public.crm_invites;
create policy "membres connectés : lecture" on public.crm_invites for select to authenticated using (true);
drop policy if exists "membres connectés : écriture" on public.crm_invites;
create policy "membres connectés : écriture" on public.crm_invites for all to authenticated using (true) with check (true);
drop policy if exists "membres connectés : lecture" on public.crm_settings;
create policy "membres connectés : lecture" on public.crm_settings for select to authenticated using (true);
drop policy if exists "membres connectés : écriture" on public.crm_settings;
create policy "membres connectés : écriture" on public.crm_settings for all to authenticated using (true) with check (true);

-- ---------- Index utiles ----------
create index if not exists crm_prospects_stage_idx on public.crm_prospects(stage);
create index if not exists crm_activities_prospect_idx on public.crm_activities(prospect_id);
create index if not exists crm_contacts_prospect_idx on public.crm_contacts(prospect_id);

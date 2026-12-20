-- Liste des employés pour la liste déroulante du formulaire
-- À coller dans Supabase > SQL Editor > New query, puis « Run ».

create table if not exists public.employes (
  nom   text primary key check (char_length(nom) between 1 and 100),
  actif boolean not null default true
);

alter table public.employes enable row level security;
revoke all on public.employes from anon, authenticated;

-- Le formulaire peut lire les noms des employés actifs, rien d'autre
grant select on public.employes to anon, authenticated;
drop policy if exists "noms_actifs" on public.employes;
create policy "noms_actifs" on public.employes
  for select to anon, authenticated
  using (actif);

-- Ajoutez vos employés (une ligne par personne), par exemple :
-- insert into public.employes (nom) values ('Marie Lavoie'), ('Jean Côté');
--
-- Ensuite, gérez la liste dans Supabase > Table Editor > employes :
--   ajouter une ligne = nouvel employé ; décocher « actif » = le retirer de la liste.

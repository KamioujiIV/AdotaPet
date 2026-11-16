-- AdotaPet: contas de pessoas (adotar, doar, denunciar) + ajustes dos verificadores do Supabase.
-- Aplicada pelo MCP do Supabase. Pode rodar mais de uma vez.

-- 1) Contas de quem adota, doa e denuncia.
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  email text not null unique check (email = lower(email)),
  password_hash text not null,
  phone text not null default '' check (phone = '' or phone ~ '^\(\d{2}\)\d{4,5}-\d{4}$'),
  city text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_sessions (
  token_hash text primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists user_sessions_expires_idx on public.user_sessions (expires_at);

-- 2) Liga pedidos, doações e denúncias identificadas à conta de quem fez.
alter table public.adoption_requests add column if not exists user_id uuid references public.users (id) on delete set null;
alter table public.donations add column if not exists user_id uuid references public.users (id) on delete set null;
alter table public.reports add column if not exists user_id uuid references public.users (id) on delete set null;

-- 3) "Esqueci minha senha" também para contas de pessoas.
alter table public.password_resets drop constraint if exists password_resets_kind_check;
alter table public.password_resets add constraint password_resets_kind_check check (kind in ('admin', 'ngo', 'user'));

-- 4) Índices em todas as chaves estrangeiras (schema-foreign-key-indexes):
--    o servidor busca sessões, pedidos, doações e denúncias por dono, e o "on delete cascade" precisa deles.
create index if not exists admin_sessions_admin_id_idx on public.admin_sessions (admin_id);
create index if not exists ngo_sessions_ngo_id_idx on public.ngo_sessions (ngo_id);
create index if not exists user_sessions_user_id_idx on public.user_sessions (user_id);
create index if not exists adoption_requests_user_idx on public.adoption_requests (user_id, created_at desc);
create index if not exists donations_user_idx on public.donations (user_id, created_at desc);
create index if not exists reports_user_idx on public.reports (user_id, created_at desc);
create index if not exists adoption_requests_pet_id_idx on public.adoption_requests (pet_id);

-- 5) Função com search_path fixo (lint 0011_function_search_path_mutable).
--    Só usa funções do pg_catalog, que continuam visíveis com search_path vazio.
create or replace function public.format_phone_br(raw text) returns text
language sql immutable
set search_path = ''
as $$
  with d as (select pg_catalog.regexp_replace(coalesce(raw, ''), '\D', '', 'g') as n)
  select case
    when pg_catalog.length(n) = 13 and n like '55%' then '(' || pg_catalog.substr(n, 3, 2) || ')' || pg_catalog.substr(n, 5, 5) || '-' || pg_catalog.substr(n, 10, 4)
    when pg_catalog.length(n) = 11 then '(' || pg_catalog.substr(n, 1, 2) || ')' || pg_catalog.substr(n, 3, 5) || '-' || pg_catalog.substr(n, 8, 4)
    when pg_catalog.length(n) = 10 then '(' || pg_catalog.substr(n, 1, 2) || ')' || pg_catalog.substr(n, 3, 4) || '-' || pg_catalog.substr(n, 7, 4)
    else raw
  end from d
$$;
revoke execute on function public.format_phone_br(text) from public, anon, authenticated;

-- 6) Acesso: só o servidor (service_role, usado pela chave secreta, ignora RLS).
--    RLS ligado + política explícita de bloqueio deixa claro que o navegador
--    (anon/authenticated) não lê nem altera nada nessas tabelas (lint 0008_rls_enabled_no_policy).
do $$
declare t text;
begin
  foreach t in array array['admins', 'admin_sessions', 'ngo_requests', 'ngo_sessions', 'password_resets',
                           'pets', 'adoption_requests', 'reports', 'donations', 'users', 'user_sessions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('drop policy if exists "Somente o servidor" on public.%I', t);
    execute format('create policy "Somente o servidor" on public.%I as restrictive for all to anon, authenticated using (false) with check (false)', t);
  end loop;
end $$;

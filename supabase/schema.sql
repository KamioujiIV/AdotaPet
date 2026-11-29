-- AdotaPet: banco de dados completo.
-- Rode no Supabase: SQL Editor → New query → cole e execute. Pode rodar mais de uma vez
-- (também serve para atualizar um banco criado com uma versão anterior deste arquivo).
--
-- As tabelas são acessadas só pelo servidor (server.js), com a chave secreta (SUPABASE_SECRET_KEY).
-- O RLS fica ligado e sem políticas, então a chave publishable do navegador não lê nem altera nada
-- (senhas, sessões, denúncias e doações nunca ficam expostas). Exceção: `ngos`, que é pública.

create extension if not exists pgcrypto;

-- Telefone sempre no formato (XX)XXXXX-XXXX (celular) ou (XX)XXXX-XXXX (fixo).
-- search_path fixo e vazio (verificador 0011): só usa funções do pg_catalog.
create or replace function public.format_phone_br(raw text) returns text
language sql immutable
set search_path = ''
as $$
  with d as (
    select case
      when pg_catalog.length(x) in (12, 13) and x like '55%' then pg_catalog.substr(x, 3)
      else x
    end as n
    from (select pg_catalog.regexp_replace(coalesce(raw, ''), '\D', '', 'g') as x) s
  )
  select case
    when pg_catalog.length(n) = 11 then '(' || pg_catalog.substr(n, 1, 2) || ')' || pg_catalog.substr(n, 3, 5) || '-' || pg_catalog.substr(n, 8, 4)
    when pg_catalog.length(n) = 10 then '(' || pg_catalog.substr(n, 1, 2) || ')' || pg_catalog.substr(n, 3, 4) || '-' || pg_catalog.substr(n, 7, 4)
    else raw
  end from d
$$;
revoke execute on function public.format_phone_br(text) from public, anon, authenticated;

-- 1) Administradores (quem aprova as ONGs). Senha guardada como hash scrypt "salt:hash".
create table if not exists public.admins (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 120),
  email text not null unique check (email = lower(email)),
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_sessions (
  token_hash text primary key,
  admin_id uuid not null references public.admins (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists admin_sessions_expires_idx on public.admin_sessions (expires_at);

-- 2) ONGs: solicitação de cadastro → aprovada ou recusada pelo administrador.
create table if not exists public.ngo_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 120),
  email text not null check (email = lower(email)),
  password_hash text not null,
  phone text not null,
  cnpj text not null default '' check (cnpj = '' or cnpj ~ '^\d{14}$'),
  city text not null,
  address text not null default '',
  about text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason text,
  reviewed_at timestamptz,
  reviewed_by text,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  created_at timestamptz not null default now()
);
create unique index if not exists ngo_requests_email_active_idx on public.ngo_requests (email) where status <> 'rejected';
create index if not exists ngo_requests_status_idx on public.ngo_requests (status, created_at desc);
create index if not exists ngo_requests_geo_idx on public.ngo_requests (latitude, longitude) where status = 'approved';

-- Telefones antigos passam para o formato novo antes da regra de formato.
update public.ngo_requests set phone = public.format_phone_br(phone) where phone !~ '^\(\d{2}\)\d{4,5}-\d{4}$';
alter table public.ngo_requests drop constraint if exists ngo_requests_phone_format;
alter table public.ngo_requests add constraint ngo_requests_phone_format check (phone ~ '^\(\d{2}\)\d{4,5}-\d{4}$') not valid;

create table if not exists public.ngo_sessions (
  token_hash text primary key,
  ngo_id uuid not null references public.ngo_requests (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists ngo_sessions_expires_idx on public.ngo_sessions (expires_at);

-- 3) Pets cadastrados por cada ONG.
create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  ngo_id uuid not null references public.ngo_requests (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  species text not null check (species in ('Cachorro', 'Gato', 'Coelho', 'Ave', 'Outro')),
  breed text not null default '',
  sex text not null check (sex in ('Macho', 'Fêmea')),
  size text not null check (size in ('Pequeno', 'Médio', 'Grande')),
  age_months integer not null check (age_months between 0 and 360),
  description text not null default '',
  vaccinated boolean not null default false,
  neutered boolean not null default false,
  dewormed boolean not null default false,
  photo_url text not null,
  status text not null default 'available' check (status in ('available', 'adopted', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pets_ngo_idx on public.pets (ngo_id, created_at desc);
create index if not exists pets_available_idx on public.pets (created_at desc) where status = 'available';

-- 4) Pedidos de adoção dos pets de cada ONG (a ONG aprova ou recusa).
create table if not exists public.adoption_requests (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  ngo_id uuid not null references public.ngo_requests (id) on delete cascade,
  adopter_name text not null,
  adopter_email text not null check (adopter_email = lower(adopter_email)),
  adopter_phone text not null check (adopter_phone ~ '^\(\d{2}\)\d{4,5}-\d{4}$'),
  message text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists adoption_requests_ngo_idx on public.adoption_requests (ngo_id, created_at desc);
create unique index if not exists adoption_requests_one_pending_idx on public.adoption_requests (pet_id, adopter_email) where status = 'pending';

-- 5) Denúncias de maus-tratos, encaminhadas para a ONG mais próxima (que aceita ou recusa).
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  protocol text not null unique,
  ngo_id uuid references public.ngo_requests (id) on delete set null,
  -- Um ou mais tipos separados por vírgula (ex.: 'abandono,fome').
  type text not null check (type ~ '^(maus|abandono|preso|fome|ferido|atropelado|doente|envenenado|intemperie|acumulo|rinha|venda|outro)(,(maus|abandono|preso|fome|ferido|atropelado|doente|envenenado|intemperie|acumulo|rinha|venda|outro))*$'),
  species text not null default '',
  when_text text not null default '',
  place text not null,
  description text not null,
  anonymous boolean not null default true,
  contact text not null default '',
  latitude double precision,
  longitude double precision,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists reports_ngo_idx on public.reports (ngo_id, created_at desc);

-- 6) Doações em dinheiro para cada ONG (valor em centavos para não ter erro de arredondamento).
create table if not exists public.donations (
  id uuid primary key default gen_random_uuid(),
  ngo_id uuid not null references public.ngo_requests (id) on delete cascade,
  amount_cents integer not null check (amount_cents between 100 and 10000000),
  method text not null check (method in ('pix', 'card', 'boleto')),
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'canceled')),
  donor_name text not null default '',
  donor_email text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists donations_ngo_idx on public.donations (ngo_id, created_at desc);

-- 7) "Esqueci minha senha": links de uso único (guardamos só o hash SHA-256 do código do link).
create table if not exists public.password_resets (
  token_hash text primary key,
  kind text not null check (kind in ('admin', 'ngo')),
  user_id uuid not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_resets_user_idx on public.password_resets (user_id, kind);

-- 7b) Contas de quem adota, doa e denuncia (pessoas físicas).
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

-- Liga pedidos, doações e denúncias identificadas à conta de quem fez.
alter table public.adoption_requests add column if not exists user_id uuid references public.users (id) on delete set null;
alter table public.donations add column if not exists user_id uuid references public.users (id) on delete set null;
alter table public.reports add column if not exists user_id uuid references public.users (id) on delete set null;
create index if not exists adoption_requests_user_idx on public.adoption_requests (user_id, created_at desc);
create index if not exists donations_user_idx on public.donations (user_id, created_at desc);
create index if not exists reports_user_idx on public.reports (user_id, created_at desc);

-- Índices em todas as chaves estrangeiras (sessões por dono, pedidos por pet, cascatas rápidas).
create index if not exists admin_sessions_admin_id_idx on public.admin_sessions (admin_id);
create index if not exists ngo_sessions_ngo_id_idx on public.ngo_sessions (ngo_id);
create index if not exists user_sessions_user_id_idx on public.user_sessions (user_id);
create index if not exists adoption_requests_pet_id_idx on public.adoption_requests (pet_id);

-- Desistência de adoção pelo adotante (durante a análise ou depois da aprovação).
alter table public.adoption_requests drop constraint if exists adoption_requests_status_check;
alter table public.adoption_requests add constraint adoption_requests_status_check
  check (status in ('pending', 'approved', 'rejected', 'withdrawn'));
alter table public.adoption_requests add column if not exists withdrawn_at timestamptz;
alter table public.adoption_requests add column if not exists withdraw_reason text not null default '';
alter table public.adoption_requests add column if not exists withdraw_stage text
  check (withdraw_stage is null or withdraw_stage in ('pending', 'approved'));
alter table public.adoption_requests drop constraint if exists adoption_requests_withdraw_consistency;
alter table public.adoption_requests add constraint adoption_requests_withdraw_consistency
  check ((status = 'withdrawn') = (withdrawn_at is not null and withdraw_stage is not null));

-- "Esqueci minha senha" também para contas de pessoas.
alter table public.password_resets drop constraint if exists password_resets_kind_check;
alter table public.password_resets add constraint password_resets_kind_check check (kind in ('admin', 'ngo', 'user'));

-- 8) Acesso: só o servidor (service_role, usado pela chave secreta).
do $$
declare t text;
begin
  foreach t in array array['admins', 'admin_sessions', 'ngo_requests', 'ngo_sessions', 'password_resets', 'pets', 'adoption_requests', 'reports', 'donations', 'users', 'user_sessions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    -- Política explícita de bloqueio: o navegador (anon/authenticated) nunca acessa essas tabelas.
    execute format('drop policy if exists "Somente o servidor" on public.%I', t);
    execute format('create policy "Somente o servidor" on public.%I as restrictive for all to anon, authenticated using (false) with check (false)', t);
  end loop;
end $$;

-- 9) Fotos dos pets: bucket público "pets" no Storage (leitura pública, envio só pelo servidor).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pets', 'pets', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 10) Tabela pública de ONGs extras usada pela busca "ONGs perto de você".
create table if not exists public.ngos (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  address text,
  city text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  created_at timestamptz not null default now()
);
alter table public.ngos enable row level security;
grant select on public.ngos to anon, authenticated;
grant select, insert, update, delete on public.ngos to service_role;
drop policy if exists "ONGs são públicas" on public.ngos;
create policy "ONGs são públicas" on public.ngos for select to anon, authenticated using (true);
create index if not exists ngos_lat_lng_idx on public.ngos (latitude, longitude);
update public.ngos set phone = public.format_phone_br(phone) where phone is not null and phone !~ '^\(\d{2}\)\d{4,5}-\d{4}$';

-- Senhas no Supabase Auth (veja migrations/20261116130000_supabase_auth.sql).
alter table public.users add column if not exists auth_user_id uuid unique;
alter table public.admins add column if not exists auth_user_id uuid unique;
alter table public.ngo_requests add column if not exists auth_user_id uuid;
create index if not exists ngo_requests_auth_user_id_idx on public.ngo_requests (auth_user_id);
alter table public.users alter column password_hash drop not null;
alter table public.admins alter column password_hash drop not null;
alter table public.ngo_requests alter column password_hash drop not null;

-- Pedidos "não lembro o e-mail" (veja migrations/20261116150000_pedidos_ajuda_conta.sql).
create table if not exists public.account_help_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 120),
  phone text not null default '',
  city text not null default '',
  contact text not null default '',
  details text not null,
  status text not null default 'pending' check (status in ('pending', 'resolved')),
  resolved_at timestamptz,
  resolved_by text,
  created_at timestamptz not null default now()
);
create index if not exists account_help_requests_status_idx on public.account_help_requests (status, created_at desc);

-- Só o servidor (chave secreta) lê e grava; o navegador não acessa a tabela.
alter table public.account_help_requests enable row level security;
revoke all on public.account_help_requests from anon, authenticated;
grant select, insert, update, delete on public.account_help_requests to service_role;
drop policy if exists "Somente o servidor" on public.account_help_requests;
create policy "Somente o servidor" on public.account_help_requests as restrictive for all to anon, authenticated using (false) with check (false);

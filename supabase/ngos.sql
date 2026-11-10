-- Antigo: use supabase/schema.sql, que já cria esta tabela e as do cadastro de ONGs.
-- Rode no Supabase: SQL Editor → New query → cole e execute.

-- 1) Tabela de ONGs/abrigos usada pela busca "ONGs perto de você".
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

-- 2) Permite que o site (chave publishable/anon) leia a lista de ONGs.
alter table public.ngos enable row level security;
grant select on public.ngos to anon, authenticated;

drop policy if exists "ONGs são públicas" on public.ngos;
create policy "ONGs são públicas"
  on public.ngos for select
  to anon, authenticated
  using (true);

-- 3) Índice para a busca por região (latitude/longitude).
create index if not exists ngos_lat_lng_idx on public.ngos (latitude, longitude);

-- 4) Cadastro de uma ONG (troque pelos dados reais; latitude/longitude em graus decimais,
--    que você pega no Google Maps clicando com o botão direito no local).
-- insert into public.ngos (name, email, phone, address, city, latitude, longitude)
-- values ('Nome da ONG', 'contato@ong.org', '(48) 99999-9999', 'Rua Exemplo, 123 — Centro', 'Criciúma', -28.6775, -49.3697);

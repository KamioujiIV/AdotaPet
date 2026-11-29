-- "Não lembro o e-mail": a pessoa preenche um formulário e o pedido vai para o painel do administrador,
-- que encontra a conta e troca a senha por ela.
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

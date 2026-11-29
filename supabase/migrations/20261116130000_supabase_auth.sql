-- Contas passam a ter a senha no Supabase Auth (que também envia os e-mails de confirmação e de troca de senha).
-- auth_user_id liga a linha ao usuário do Supabase Auth. password_hash fica só para contas antigas:
-- no primeiro login elas são copiadas para o Supabase Auth com a mesma senha e o hash é apagado.
alter table public.users add column if not exists auth_user_id uuid unique;
alter table public.admins add column if not exists auth_user_id uuid unique;
-- Não é unique: a mesma ONG pode ter várias linhas (cadastros recusados antigos guardam o id que tinham).
alter table public.ngo_requests add column if not exists auth_user_id uuid;
create index if not exists ngo_requests_auth_user_id_idx on public.ngo_requests (auth_user_id);

alter table public.users alter column password_hash drop not null;
alter table public.admins alter column password_hash drop not null;
alter table public.ngo_requests alter column password_hash drop not null;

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

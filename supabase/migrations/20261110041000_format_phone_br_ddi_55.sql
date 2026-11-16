-- Corrige telefones com +55 de linha fixa (12 dígitos) e mantém search_path vazio.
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

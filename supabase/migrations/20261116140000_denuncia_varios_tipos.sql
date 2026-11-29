-- Denúncia com vários tipos marcados: reports.type guarda a lista separada por vírgula (ex.: 'abandono,fome').
-- Substitui a regra de 20261116120000_mais_tipos_denuncia.sql (um tipo só). Denúncias antigas continuam válidas.
alter table public.reports drop constraint if exists reports_type_check;
alter table public.reports add constraint reports_type_check
  check (type ~ '^(maus|abandono|preso|fome|ferido|atropelado|doente|envenenado|intemperie|acumulo|rinha|venda|outro)(,(maus|abandono|preso|fome|ferido|atropelado|doente|envenenado|intemperie|acumulo|rinha|venda|outro))*$');

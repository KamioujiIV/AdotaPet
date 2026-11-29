-- Mais opções em "O que aconteceu?" na denúncia.
-- Já usa a mesma regra de 20261116140000 (um ou mais tipos separados por vírgula): assim, rodar as migrações
-- de novo num banco com denúncias de vários tipos não falha aqui.
alter table public.reports drop constraint if exists reports_type_check;
alter table public.reports add constraint reports_type_check
  check (type ~ '^(maus|abandono|preso|fome|ferido|atropelado|doente|envenenado|intemperie|acumulo|rinha|venda|outro)(,(maus|abandono|preso|fome|ferido|atropelado|doente|envenenado|intemperie|acumulo|rinha|venda|outro))*$');

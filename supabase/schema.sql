-- =============================================================================
--  KOWALSKY — Estoque + PDV para loja de ferragens / materiais de construção
--  Rode este script inteiro no SQL Editor do Supabase (pode rodar de novo:
--  ele é idempotente para tabelas, funções e políticas).
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
--  Tipos
-- -----------------------------------------------------------------------------
do $$ begin
  create type unidade_medida as enum ('UN', 'MT', 'KG', 'CX');
exception when duplicate_object then null; end $$;

do $$ begin
  create type tipo_codigo as enum ('EAN', 'INTERNO');
exception when duplicate_object then null; end $$;

do $$ begin
  create type tipo_movimentacao as enum ('ENTRADA', 'SAIDA', 'AJUSTE');
exception when duplicate_object then null; end $$;

do $$ begin
  create type origem_movimentacao as enum ('CADASTRO', 'MANUAL', 'NFE', 'VENDA', 'CANCELAMENTO');
exception when duplicate_object then null; end $$;

do $$ begin
  create type status_venda as enum ('FINALIZADA', 'CANCELADA');
exception when duplicate_object then null; end $$;

-- Sequência dos códigos internos (FER-0001, FER-0002, ...)
create sequence if not exists produto_codigo_interno_seq start 1;

-- -----------------------------------------------------------------------------
--  PRODUTOS
-- -----------------------------------------------------------------------------
create table if not exists public.produtos (
  id               uuid primary key default gen_random_uuid(),
  codigo           text not null unique,              -- EAN-13 de fábrica ou FER-0001
  tipo_codigo      tipo_codigo not null default 'EAN',
  nome             text not null check (length(trim(nome)) > 0),
  descricao        text,
  categoria        text,
  marca            text,
  unidade          unidade_medida not null default 'UN',
  preco_custo      numeric(12,4) not null default 0 check (preco_custo >= 0),
  margem           numeric(8,2)  not null default 0,  -- % sobre o custo
  preco_venda      numeric(12,2) not null default 0 check (preco_venda >= 0),
  estoque          numeric(14,3) not null default 0,  -- 3 casas: KG 0,250 / MT 1,5
  estoque_minimo   numeric(14,3) not null default 0 check (estoque_minimo >= 0),
  localizacao      text,                              -- ex: "Corredor 3 / Gaveta 12"
  ativo            boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists produtos_nome_idx on public.produtos using gin (to_tsvector('portuguese', nome));
create index if not exists produtos_nome_lower_idx on public.produtos (lower(nome));
create index if not exists produtos_ativo_idx on public.produtos (ativo);

-- Vínculo produto x código do fornecedor (NF-e com "SEM GTIN" usa cProd + CNPJ)
create table if not exists public.produtos_fornecedores (
  id                 uuid primary key default gen_random_uuid(),
  produto_id         uuid not null references public.produtos(id) on delete cascade,
  cnpj_fornecedor    text not null,
  codigo_fornecedor  text not null,
  created_at         timestamptz not null default now(),
  unique (cnpj_fornecedor, codigo_fornecedor)
);

-- -----------------------------------------------------------------------------
--  ENTRADAS DE NF-e (evita importar a mesma nota duas vezes)
-- -----------------------------------------------------------------------------
create table if not exists public.entradas_nfe (
  id                uuid primary key default gen_random_uuid(),
  chave_acesso      text unique,
  numero            text,
  serie             text,
  fornecedor_nome   text,
  fornecedor_cnpj   text,
  data_emissao      timestamptz,
  valor_total       numeric(14,2) not null default 0,
  usuario_id        uuid references auth.users(id) default auth.uid(),
  created_at        timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
--  VENDAS
-- -----------------------------------------------------------------------------
create table if not exists public.vendas (
  id               uuid primary key default gen_random_uuid(),
  numero           bigint generated always as identity unique,
  subtotal         numeric(14,2) not null default 0,
  desconto         numeric(14,2) not null default 0 check (desconto >= 0),
  total            numeric(14,2) not null default 0 check (total >= 0),
  forma_pagamento  text not null default 'DINHEIRO',  -- DINHEIRO, PIX, DEBITO, CREDITO, FIADO
  valor_recebido   numeric(14,2),
  troco            numeric(14,2),
  cliente_nome     text,
  observacao       text,
  status           status_venda not null default 'FINALIZADA',
  usuario_id       uuid references auth.users(id) default auth.uid(),
  created_at       timestamptz not null default now()
);

create index if not exists vendas_created_at_idx on public.vendas (created_at desc);

create table if not exists public.itens_venda (
  id               uuid primary key default gen_random_uuid(),
  venda_id         uuid not null references public.vendas(id) on delete cascade,
  produto_id       uuid references public.produtos(id),   -- null = item avulso
  codigo           text not null,          -- snapshot do produto no momento da venda
  nome             text not null,
  unidade          unidade_medida not null,
  quantidade       numeric(14,3) not null check (quantidade > 0),
  preco_unitario   numeric(12,2) not null check (preco_unitario >= 0),
  preco_custo      numeric(12,4) not null default 0,
  subtotal         numeric(14,2) not null
);

-- (atualização) item avulso: produto_id passou a aceitar null
alter table public.itens_venda alter column produto_id drop not null;

create index if not exists itens_venda_venda_idx on public.itens_venda (venda_id);
create index if not exists itens_venda_produto_idx on public.itens_venda (produto_id);

-- -----------------------------------------------------------------------------
--  MOVIMENTAÇÕES (histórico/auditoria de todo o estoque)
-- -----------------------------------------------------------------------------
create table if not exists public.movimentacoes (
  id                 uuid primary key default gen_random_uuid(),
  produto_id         uuid not null references public.produtos(id) on delete cascade,
  tipo               tipo_movimentacao not null,
  origem             origem_movimentacao not null,
  quantidade         numeric(14,3) not null,     -- sempre positiva (ENTRADA/SAIDA) ou delta (AJUSTE)
  estoque_anterior   numeric(14,3) not null,
  estoque_posterior  numeric(14,3) not null,
  custo_unitario     numeric(12,4),
  venda_id           uuid references public.vendas(id) on delete set null,
  entrada_nfe_id     uuid references public.entradas_nfe(id) on delete set null,
  observacao         text,
  usuario_id         uuid references auth.users(id) default auth.uid(),
  created_at         timestamptz not null default now()
);

create index if not exists movimentacoes_produto_idx on public.movimentacoes (produto_id, created_at desc);
create index if not exists movimentacoes_created_at_idx on public.movimentacoes (created_at desc);

-- -----------------------------------------------------------------------------
--  Trigger: updated_at
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists produtos_updated_at on public.produtos;
create trigger produtos_updated_at
  before update on public.produtos
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
--  Trigger: estoque inicial no cadastro vira movimentação "CADASTRO"
-- -----------------------------------------------------------------------------
create or replace function public.log_estoque_inicial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.estoque <> 0 then
    insert into public.movimentacoes
      (produto_id, tipo, origem, quantidade, estoque_anterior, estoque_posterior, custo_unitario, observacao)
    values
      (new.id, 'ENTRADA', 'CADASTRO', new.estoque, 0, new.estoque, new.preco_custo, 'Estoque inicial');
  end if;
  return new;
end $$;

drop trigger if exists produtos_estoque_inicial on public.produtos;
create trigger produtos_estoque_inicial
  after insert on public.produtos
  for each row execute function public.log_estoque_inicial();

-- -----------------------------------------------------------------------------
--  RPC: próximo código interno  ->  select proximo_codigo_interno();  -- 'FER-0001'
-- -----------------------------------------------------------------------------
create or replace function public.proximo_codigo_interno(prefixo text default 'FER')
returns text language plpgsql security definer set search_path = public as $$
declare
  v_codigo text;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  loop
    v_codigo := prefixo || '-' || lpad(nextval('produto_codigo_interno_seq')::text, 4, '0');
    exit when not exists (select 1 from public.produtos where codigo = v_codigo);
  end loop;
  return v_codigo;
end $$;

-- -----------------------------------------------------------------------------
--  RPC: movimentar estoque (única forma de alterar produtos.estoque pelo app)
--    p_tipo = 'ENTRADA' soma | 'SAIDA' subtrai | 'AJUSTE' define o saldo final
-- -----------------------------------------------------------------------------
create or replace function public.movimentar_estoque(
  p_produto_id     uuid,
  p_tipo           tipo_movimentacao,
  p_quantidade     numeric,
  p_origem         origem_movimentacao default 'MANUAL',
  p_custo_unitario numeric default null,
  p_observacao     text default null,
  p_venda_id       uuid default null,
  p_entrada_nfe_id uuid default null
)
returns public.produtos
language plpgsql security definer set search_path = public as $$
declare
  v_prod  public.produtos;
  v_ant   numeric(14,3);
  v_novo  numeric(14,3);
  v_qtd   numeric(14,3);
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if p_quantidade is null or (p_tipo <> 'AJUSTE' and p_quantidade <= 0) then
    raise exception 'Quantidade inválida';
  end if;

  select * into v_prod from public.produtos where id = p_produto_id for update;
  if not found then raise exception 'Produto não encontrado'; end if;
  v_ant := v_prod.estoque;

  if p_tipo = 'ENTRADA' then
    v_qtd  := p_quantidade;
    v_novo := v_prod.estoque + p_quantidade;
  elsif p_tipo = 'SAIDA' then
    v_qtd  := p_quantidade;
    v_novo := v_prod.estoque - p_quantidade;
  else -- AJUSTE: p_quantidade é o saldo contado
    if p_quantidade < 0 then raise exception 'Saldo não pode ser negativo'; end if;
    v_qtd  := p_quantidade - v_prod.estoque;
    v_novo := p_quantidade;
  end if;

  update public.produtos
     set estoque = v_novo,
         preco_custo = coalesce(p_custo_unitario, preco_custo)
   where id = p_produto_id
   returning * into v_prod;

  insert into public.movimentacoes
    (produto_id, tipo, origem, quantidade, estoque_anterior, estoque_posterior,
     custo_unitario, observacao, venda_id, entrada_nfe_id)
  values
    (p_produto_id, p_tipo, p_origem, v_qtd, v_ant, v_novo,
     coalesce(p_custo_unitario, v_prod.preco_custo), p_observacao, p_venda_id, p_entrada_nfe_id);

  return v_prod;
end $$;

-- -----------------------------------------------------------------------------
--  RPC: finalizar venda (atômica: cria venda + itens + baixa estoque)
--    p_itens = [{"produto_id":"uuid","quantidade":1.5,"preco_unitario":12.90}, ...]
--    preco_unitario é opcional (usa o preco_venda atual do produto)
--    Item avulso (sem cadastro, não mexe no estoque):
--      {"produto_id":null,"nome":"Corte de chave","quantidade":1,"preco_unitario":8,"preco_custo":0}
-- -----------------------------------------------------------------------------
create or replace function public.finalizar_venda(
  p_itens            jsonb,
  p_forma_pagamento  text default 'DINHEIRO',
  p_desconto         numeric default 0,
  p_valor_recebido   numeric default null,
  p_cliente_nome     text default null,
  p_observacao       text default null,
  p_permitir_estoque_negativo boolean default false
)
returns public.vendas
language plpgsql security definer set search_path = public as $$
declare
  v_venda    public.vendas;
  v_item     jsonb;
  v_prod     public.produtos;
  v_qtd      numeric(14,3);
  v_preco    numeric(12,2);
  v_sub      numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_total    numeric(14,2);
  v_unidade  unidade_medida;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Carrinho vazio';
  end if;
  if coalesce(p_desconto, 0) < 0 then raise exception 'Desconto inválido'; end if;

  insert into public.vendas (forma_pagamento, desconto, cliente_nome, observacao)
  values (coalesce(p_forma_pagamento, 'DINHEIRO'), coalesce(p_desconto, 0), p_cliente_nome, p_observacao)
  returning * into v_venda;

  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_qtd := (v_item->>'quantidade')::numeric;
    if v_qtd is null or v_qtd <= 0 then raise exception 'Quantidade inválida no carrinho'; end if;

    if coalesce(v_item->>'produto_id', '') = '' then
      -- Item avulso
      if coalesce(trim(v_item->>'nome'), '') = '' then raise exception 'Item avulso sem descrição'; end if;
      v_preco := (v_item->>'preco_unitario')::numeric;
      if v_preco is null or v_preco < 0 then raise exception 'Item avulso sem preço'; end if;
      v_unidade := coalesce(nullif(v_item->>'unidade', ''), 'UN')::unidade_medida;
      v_sub := round(v_qtd * v_preco, 2);
      v_subtotal := v_subtotal + v_sub;
      insert into public.itens_venda
        (venda_id, produto_id, codigo, nome, unidade, quantidade, preco_unitario, preco_custo, subtotal)
      values
        (v_venda.id, null, 'AVULSO', trim(v_item->>'nome'), v_unidade, v_qtd, v_preco,
         coalesce((v_item->>'preco_custo')::numeric, 0), v_sub);
      continue;
    end if;

    select * into v_prod from public.produtos
     where id = (v_item->>'produto_id')::uuid for update;
    if not found then raise exception 'Produto % não encontrado', v_item->>'produto_id'; end if;
    if not v_prod.ativo then raise exception 'Produto "%" está inativo', v_prod.nome; end if;
    if v_prod.unidade in ('UN', 'CX') and v_qtd <> trunc(v_qtd) then
      raise exception 'Produto "%" é vendido por % (quantidade inteira)', v_prod.nome, v_prod.unidade;
    end if;
    if not p_permitir_estoque_negativo and v_prod.estoque < v_qtd then
      raise exception 'Estoque insuficiente para "%": disponível %, pedido %',
        v_prod.nome, v_prod.estoque, v_qtd;
    end if;

    v_preco := coalesce((v_item->>'preco_unitario')::numeric, v_prod.preco_venda);
    if v_preco < 0 then raise exception 'Preço inválido para "%"', v_prod.nome; end if;
    v_sub   := round(v_qtd * v_preco, 2);
    v_subtotal := v_subtotal + v_sub;

    insert into public.itens_venda
      (venda_id, produto_id, codigo, nome, unidade, quantidade, preco_unitario, preco_custo, subtotal)
    values
      (v_venda.id, v_prod.id, v_prod.codigo, v_prod.nome, v_prod.unidade, v_qtd, v_preco, v_prod.preco_custo, v_sub);

    perform public.movimentar_estoque(
      v_prod.id, 'SAIDA', v_qtd, 'VENDA', null, 'Venda #' || v_venda.numero, v_venda.id, null);
  end loop;

  v_total := greatest(v_subtotal - coalesce(p_desconto, 0), 0);

  update public.vendas
     set subtotal = v_subtotal,
         total = v_total,
         valor_recebido = p_valor_recebido,
         troco = case when p_valor_recebido is not null then greatest(p_valor_recebido - v_total, 0) end
   where id = v_venda.id
   returning * into v_venda;

  return v_venda;
end $$;

-- -----------------------------------------------------------------------------
--  RPC: cancelar venda (devolve os itens cadastrados ao estoque)
-- -----------------------------------------------------------------------------
create or replace function public.cancelar_venda(p_venda_id uuid, p_motivo text default null)
returns public.vendas
language plpgsql security definer set search_path = public as $$
declare
  v_venda public.vendas;
  v_item  public.itens_venda;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  select * into v_venda from public.vendas where id = p_venda_id for update;
  if not found then raise exception 'Venda não encontrada'; end if;
  if v_venda.status = 'CANCELADA' then raise exception 'Venda já cancelada'; end if;

  for v_item in select * from public.itens_venda where venda_id = p_venda_id and produto_id is not null loop
    perform public.movimentar_estoque(
      v_item.produto_id, 'ENTRADA', v_item.quantidade, 'CANCELAMENTO', null,
      'Cancelamento venda #' || v_venda.numero || coalesce(' - ' || p_motivo, ''), p_venda_id, null);
  end loop;

  update public.vendas set status = 'CANCELADA',
         observacao = concat_ws(' | ', observacao, 'Cancelada: ' || coalesce(p_motivo, 'sem motivo'))
   where id = p_venda_id returning * into v_venda;
  return v_venda;
end $$;

-- -----------------------------------------------------------------------------
--  RPC: resumo financeiro de um período  ->  select resumo_financeiro(inicio, fim);
--    lucro = faturamento (já com desconto) - custo das mercadorias vendidas
-- -----------------------------------------------------------------------------
create or replace function public.resumo_financeiro(p_inicio timestamptz, p_fim timestamptz)
returns jsonb
language sql stable set search_path = public as $$
  with v as (
    select * from public.vendas where created_at >= p_inicio and created_at < p_fim
  ),
  vf as (select * from v where status = 'FINALIZADA'),
  it as (select i.* from public.itens_venda i join vf on vf.id = i.venda_id),
  custo_venda as (
    select venda_id, sum(round(quantidade * preco_custo, 2)) as custo from it group by venda_id
  )
  select jsonb_build_object(
    'qtd_vendas',      (select count(*) from vf),
    'qtd_canceladas',  (select count(*) from v where status = 'CANCELADA'),
    'valor_cancelado', (select coalesce(sum(total), 0) from v where status = 'CANCELADA'),
    'bruto',           (select coalesce(sum(subtotal), 0) from vf),
    'descontos',       (select coalesce(sum(desconto), 0) from vf),
    'faturamento',     (select coalesce(sum(total), 0) from vf),
    'custo',           (select coalesce(sum(custo), 0) from custo_venda),
    'por_pagamento', coalesce((
      select jsonb_agg(x order by x.total desc) from (
        select forma_pagamento as forma, count(*) as qtd, sum(total) as total from vf group by 1
      ) x), '[]'::jsonb),
    'por_dia', coalesce((
      select jsonb_agg(x order by x.dia) from (
        select (vf.created_at at time zone 'America/Sao_Paulo')::date as dia,
               count(*) as qtd,
               sum(vf.total) as total,
               sum(vf.total) - coalesce(sum(cv.custo), 0) as lucro
          from vf left join custo_venda cv on cv.venda_id = vf.id
         group by 1
      ) x), '[]'::jsonb),
    'top_produtos', coalesce((
      select jsonb_agg(x order by x.total desc) from (
        select max(nome) as nome, max(unidade::text) as unidade,
               sum(quantidade) as quantidade, sum(subtotal) as total,
               sum(subtotal) - sum(round(quantidade * preco_custo, 2)) as lucro
          from it
         group by coalesce(produto_id::text, 'avulso:' || lower(nome))
         order by sum(subtotal) desc
         limit 10
      ) x), '[]'::jsonb)
  );
$$;

-- -----------------------------------------------------------------------------
--  VIEWS para o dashboard (security_invoker = respeitam o RLS)
-- -----------------------------------------------------------------------------
create or replace view public.vw_resumo_estoque with (security_invoker = true) as
select
  count(*)                                                    as total_produtos,
  count(*) filter (where estoque <= estoque_minimo)           as produtos_abaixo_minimo,
  count(*) filter (where estoque <= 0)                        as produtos_sem_estoque,
  coalesce(sum(greatest(estoque, 0) * preco_custo), 0)::numeric(14,2) as valor_custo_total,
  coalesce(sum(greatest(estoque, 0) * preco_venda), 0)::numeric(14,2) as valor_venda_total
from public.produtos
where ativo;

create or replace view public.vw_estoque_baixo with (security_invoker = true) as
select id, codigo, nome, unidade, estoque, estoque_minimo, localizacao,
       (estoque_minimo - estoque) as falta
from public.produtos
where ativo and estoque <= estoque_minimo
order by (estoque - estoque_minimo) asc, nome;

create or replace view public.vw_vendas_hoje with (security_invoker = true) as
select count(*) as quantidade, coalesce(sum(total), 0)::numeric(14,2) as total
from public.vendas
where status = 'FINALIZADA'
  and created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';

-- -----------------------------------------------------------------------------
--  RLS — qualquer usuário autenticado (funcionário da loja) opera o sistema.
--  Desative "Allow new users to sign up" em Authentication → Sign In / Providers
--  e crie os usuários manualmente em Authentication → Users.
-- -----------------------------------------------------------------------------
alter table public.produtos              enable row level security;
alter table public.produtos_fornecedores enable row level security;
alter table public.entradas_nfe          enable row level security;
alter table public.vendas                enable row level security;
alter table public.itens_venda           enable row level security;
alter table public.movimentacoes         enable row level security;

-- produtos
drop policy if exists "produtos_select" on public.produtos;
drop policy if exists "produtos_insert" on public.produtos;
drop policy if exists "produtos_update" on public.produtos;
create policy "produtos_select" on public.produtos for select to authenticated using (true);
create policy "produtos_insert" on public.produtos for insert to authenticated with check (true);
create policy "produtos_update" on public.produtos for update to authenticated using (true) with check (true);
-- sem policy de DELETE: produtos são desativados (ativo = false), nunca apagados

-- produtos_fornecedores
drop policy if exists "prodforn_all" on public.produtos_fornecedores;
create policy "prodforn_all" on public.produtos_fornecedores for all to authenticated using (true) with check (true);

-- entradas_nfe
drop policy if exists "nfe_select" on public.entradas_nfe;
drop policy if exists "nfe_insert" on public.entradas_nfe;
create policy "nfe_select" on public.entradas_nfe for select to authenticated using (true);
create policy "nfe_insert" on public.entradas_nfe for insert to authenticated with check (true);

-- vendas / itens: leitura pelo app; escrita apenas via finalizar_venda / cancelar_venda
drop policy if exists "vendas_select" on public.vendas;
create policy "vendas_select" on public.vendas for select to authenticated using (true);
drop policy if exists "itens_select" on public.itens_venda;
create policy "itens_select" on public.itens_venda for select to authenticated using (true);

-- movimentacoes: somente leitura (histórico imutável; escrita via movimentar_estoque)
drop policy if exists "mov_select" on public.movimentacoes;
create policy "mov_select" on public.movimentacoes for select to authenticated using (true);

-- -----------------------------------------------------------------------------
--  Proteção extra: o saldo (produtos.estoque) não pode ser alterado por UPDATE
--  direto do app — só pelas funções acima, que registram a movimentação.
-- -----------------------------------------------------------------------------
revoke all on public.produtos from anon;
revoke update, delete, truncate on public.produtos from authenticated;
grant select, insert on public.produtos to authenticated;
grant update (codigo, tipo_codigo, nome, descricao, categoria, marca, unidade,
              preco_custo, margem, preco_venda, estoque_minimo, localizacao, ativo)
  on public.produtos to authenticated;

revoke all on public.vendas, public.itens_venda, public.movimentacoes from anon;
revoke insert, update, delete on public.vendas, public.itens_venda, public.movimentacoes from authenticated;
grant select on public.vendas, public.itens_venda, public.movimentacoes to authenticated;

revoke all on public.entradas_nfe, public.produtos_fornecedores from anon;
grant select on public.vw_resumo_estoque, public.vw_estoque_baixo, public.vw_vendas_hoje to authenticated;
revoke all on public.vw_resumo_estoque, public.vw_estoque_baixo, public.vw_vendas_hoje from anon;

revoke execute on function public.proximo_codigo_interno(text) from public, anon;
revoke execute on function public.movimentar_estoque(uuid, tipo_movimentacao, numeric, origem_movimentacao, numeric, text, uuid, uuid) from public, anon;
revoke execute on function public.finalizar_venda(jsonb, text, numeric, numeric, text, text, boolean) from public, anon;
revoke execute on function public.cancelar_venda(uuid, text) from public, anon;
grant execute on function public.proximo_codigo_interno(text) to authenticated;
grant execute on function public.movimentar_estoque(uuid, tipo_movimentacao, numeric, origem_movimentacao, numeric, text, uuid, uuid) to authenticated;
grant execute on function public.finalizar_venda(jsonb, text, numeric, numeric, text, text, boolean) to authenticated;
grant execute on function public.cancelar_venda(uuid, text) to authenticated;
revoke execute on function public.resumo_financeiro(timestamptz, timestamptz) from public, anon;
grant execute on function public.resumo_financeiro(timestamptz, timestamptz) to authenticated;

-- Faz a API do Supabase (PostgREST) enxergar as tabelas/views novas imediatamente
notify pgrst, 'reload schema';

-- Pronto! ✅

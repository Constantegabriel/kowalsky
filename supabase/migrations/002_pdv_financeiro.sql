-- =============================================================================
--  Atualização 002 — PDV com item avulso + página Financeiro
--  Se você JÁ rodou o schema.sql antes, rode só este arquivo no SQL Editor.
--  (Rodar o schema.sql inteiro de novo também funciona.)
-- =============================================================================

alter table public.itens_venda alter column produto_id drop not null;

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
revoke execute on function public.finalizar_venda(jsonb, text, numeric, numeric, text, text, boolean) from public, anon;
revoke execute on function public.cancelar_venda(uuid, text) from public, anon;
revoke execute on function public.resumo_financeiro(timestamptz, timestamptz) from public, anon;
grant execute on function public.finalizar_venda(jsonb, text, numeric, numeric, text, text, boolean) to authenticated;
grant execute on function public.cancelar_venda(uuid, text) to authenticated;
grant execute on function public.resumo_financeiro(timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';

-- Pronto! ✅

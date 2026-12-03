export type Unidade = "UN" | "MT" | "KG" | "CX";
export type TipoCodigo = "EAN" | "INTERNO";
export type TipoMovimentacao = "ENTRADA" | "SAIDA" | "AJUSTE";
export type OrigemMovimentacao = "CADASTRO" | "MANUAL" | "NFE" | "VENDA" | "CANCELAMENTO";

export interface Produto {
  id: string;
  codigo: string;
  tipo_codigo: TipoCodigo;
  nome: string;
  descricao: string | null;
  categoria: string | null;
  marca: string | null;
  unidade: Unidade;
  preco_custo: number;
  margem: number;
  preco_venda: number;
  estoque: number;
  estoque_minimo: number;
  localizacao: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
}

export type ProdutoInput = Omit<Produto, "id" | "created_at" | "updated_at">;

export interface Movimentacao {
  id: string;
  produto_id: string;
  tipo: TipoMovimentacao;
  origem: OrigemMovimentacao;
  quantidade: number;
  estoque_anterior: number;
  estoque_posterior: number;
  custo_unitario: number | null;
  observacao: string | null;
  created_at: string;
}

export interface ResumoEstoque {
  total_produtos: number;
  produtos_abaixo_minimo: number;
  produtos_sem_estoque: number;
  valor_custo_total: number;
  valor_venda_total: number;
}

export interface EstoqueBaixo {
  id: string;
  codigo: string;
  nome: string;
  unidade: Unidade;
  estoque: number;
  estoque_minimo: number;
  localizacao: string | null;
  falta: number;
}

export const UNIDADES: { value: Unidade; label: string; fracionado: boolean }[] = [
  { value: "UN", label: "Unidade", fracionado: false },
  { value: "MT", label: "Metro", fracionado: true },
  { value: "KG", label: "Quilo", fracionado: true },
  { value: "CX", label: "Caixa", fracionado: false },
];

export const isFracionado = (u: Unidade) => u === "MT" || u === "KG";

export type FormaPagamento = "DINHEIRO" | "PIX" | "DEBITO" | "CREDITO" | "FIADO";

export const FORMAS_PAGAMENTO: { value: FormaPagamento; label: string }[] = [
  { value: "DINHEIRO", label: "Dinheiro" },
  { value: "PIX", label: "PIX" },
  { value: "DEBITO", label: "Débito" },
  { value: "CREDITO", label: "Crédito" },
  { value: "FIADO", label: "Fiado" },
];

export const labelPagamento = (f: string) => FORMAS_PAGAMENTO.find((x) => x.value === f)?.label ?? f;

export interface ItemVenda {
  id: string;
  venda_id: string;
  produto_id: string | null;
  codigo: string;
  nome: string;
  unidade: Unidade;
  quantidade: number;
  preco_unitario: number;
  preco_custo: number;
  subtotal: number;
}

export interface Venda {
  id: string;
  numero: number;
  subtotal: number;
  desconto: number;
  total: number;
  forma_pagamento: string;
  valor_recebido: number | null;
  troco: number | null;
  cliente_nome: string | null;
  observacao: string | null;
  status: "FINALIZADA" | "CANCELADA";
  created_at: string;
  itens_venda?: ItemVenda[];
}

export interface ResumoFinanceiro {
  qtd_vendas: number;
  qtd_canceladas: number;
  valor_cancelado: number;
  bruto: number;
  descontos: number;
  faturamento: number;
  custo: number;
  por_pagamento: { forma: string; qtd: number; total: number }[];
  por_dia: { dia: string; qtd: number; total: number; lucro: number }[];
  top_produtos: { nome: string; unidade: Unidade; quantidade: number; total: number; lucro: number }[];
}

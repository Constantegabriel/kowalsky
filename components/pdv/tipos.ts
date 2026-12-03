import type { Unidade } from "@/lib/types";

export interface ItemCarrinho {
  key: string;
  produto_id: string | null; // null = item avulso
  codigo: string;
  nome: string;
  unidade: Unidade;
  preco_unitario: number;
  preco_custo: number;
  quantidade: number;
  estoque: number | null;
}

export const arred2 = (n: number) => Math.round(n * 100) / 100;
export const subtotalItem = (i: ItemCarrinho) => arred2(i.quantidade * i.preco_unitario);

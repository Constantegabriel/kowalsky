"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Barcode, Hash, Loader2, Save, ScanLine } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { errorMessage, isValidGtin, num, parseDecimal, toInput } from "@/lib/format";
import { isFracionado, UNIDADES, type Produto, type TipoCodigo, type Unidade } from "@/lib/types";
import { BarcodeScanner } from "./barcode-scanner";
import { Alert, btn, Card, cn, Field, inputClass } from "./ui";

interface Props {
  produto?: Produto;
  codigoInicial?: string;
}

const arred = (n: number, casas = 2) => Math.round(n * 10 ** casas) / 10 ** casas;

export function ProdutoForm({ produto, codigoInicial }: Props) {
  const router = useRouter();
  const editando = Boolean(produto);

  const [codigo, setCodigo] = useState(produto?.codigo ?? codigoInicial ?? "");
  const [tipoCodigo, setTipoCodigo] = useState<TipoCodigo>(
    produto?.tipo_codigo ?? (codigoInicial && !/^\d+$/.test(codigoInicial) ? "INTERNO" : "EAN"),
  );
  const [nome, setNome] = useState(produto?.nome ?? "");
  const [unidade, setUnidade] = useState<Unidade>(produto?.unidade ?? "UN");
  const [custo, setCusto] = useState(toInput(produto?.preco_custo, 4));
  const [margem, setMargem] = useState(toInput(produto?.margem));
  const [venda, setVenda] = useState(toInput(produto?.preco_venda));
  const [estoqueInicial, setEstoqueInicial] = useState("");
  const [estoqueMinimo, setEstoqueMinimo] = useState(toInput(produto?.estoque_minimo, 3));
  const [localizacao, setLocalizacao] = useState(produto?.localizacao ?? "");
  const [categoria, setCategoria] = useState(produto?.categoria ?? "");
  const [marca, setMarca] = useState(produto?.marca ?? "");
  const [descricao, setDescricao] = useState(produto?.descricao ?? "");
  const [ativo, setAtivo] = useState(produto?.ativo ?? true);

  const [scanner, setScanner] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [duplicado, setDuplicado] = useState<{ id: string; nome: string } | null>(null);

  const fracionado = isFracionado(unidade);
  const eanInvalido = tipoCodigo === "EAN" && /^\d+$/.test(codigo) && codigo.length >= 8 && !isValidGtin(codigo);

  // ---- preço: custo + margem <-> venda
  function aoMudarCusto(v: string) {
    setCusto(v);
    const c = parseDecimal(v);
    const m = parseDecimal(margem);
    if (c > 0 && !Number.isNaN(m)) setVenda(toInput(arred(c * (1 + m / 100))));
  }
  function aoMudarMargem(v: string) {
    setMargem(v);
    const c = parseDecimal(custo);
    const m = parseDecimal(v);
    if (c > 0 && !Number.isNaN(m)) setVenda(toInput(arred(c * (1 + m / 100))));
  }
  function aoMudarVenda(v: string) {
    setVenda(v);
    const c = parseDecimal(custo);
    const pv = parseDecimal(v);
    if (c > 0 && pv > 0) setMargem(toInput(arred((pv / c - 1) * 100)));
  }

  async function verificarDuplicado(cod: string) {
    setDuplicado(null);
    if (!cod) return;
    const { data } = await createClient().from("produtos").select("id, nome").eq("codigo", cod).maybeSingle();
    const achado = data as { id: string; nome: string } | null;
    if (achado && achado.id !== produto?.id) setDuplicado(achado);
  }

  function aoBipar(cod: string) {
    setScanner(false);
    setCodigo(cod);
    setTipoCodigo(/^\d+$/.test(cod) ? "EAN" : "INTERNO");
    void verificarDuplicado(cod);
  }

  async function gerarCodigoInterno() {
    setGerando(true);
    setErro(null);
    try {
      const { data, error } = await createClient().rpc("proximo_codigo_interno");
      if (error) throw error;
      setCodigo(String(data));
      setTipoCodigo("INTERNO");
      setDuplicado(null);
    } catch (e) {
      setErro(errorMessage(e));
    } finally {
      setGerando(false);
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    const cod = codigo.trim().toUpperCase();
    const pCusto = custo ? parseDecimal(custo) : 0;
    const pVenda = venda ? parseDecimal(venda) : 0;
    const pMargem = margem ? parseDecimal(margem) : 0;
    const eMin = estoqueMinimo ? parseDecimal(estoqueMinimo) : 0;
    const eIni = estoqueInicial ? parseDecimal(estoqueInicial) : 0;

    if (!cod) return setErro("Informe o código: bipe o código de barras ou gere um código interno.");
    if (!nome.trim()) return setErro("Informe o nome do produto.");
    if ([pCusto, pVenda, pMargem, eMin, eIni].some(Number.isNaN)) return setErro("Há valores numéricos inválidos.");
    if (pVenda <= 0) return setErro("Informe o preço de venda.");
    if (!fracionado && (!Number.isInteger(eIni) || !Number.isInteger(eMin)))
      return setErro(`Produtos em ${unidade} usam quantidades inteiras.`);

    const dados = {
      codigo: cod,
      tipo_codigo: tipoCodigo,
      nome: nome.trim(),
      unidade,
      preco_custo: pCusto,
      margem: pMargem,
      preco_venda: pVenda,
      estoque_minimo: eMin,
      localizacao: localizacao.trim() || null,
      categoria: categoria.trim() || null,
      marca: marca.trim() || null,
      descricao: descricao.trim() || null,
      ativo,
    };

    setSalvando(true);
    try {
      const supabase = createClient();
      if (produto) {
        const { error } = await supabase.from("produtos").update(dados).eq("id", produto.id);
        if (error) throw error;
        router.push(`/produtos/${produto.id}`);
        router.refresh();
      } else {
        const { data, error } = await supabase
          .from("produtos")
          .insert({ ...dados, estoque: eIni })
          .select("id")
          .single();
        if (error) throw error;
        const id = (data as { id: string }).id;
        // Produto a granel: já abre a etiqueta QR para imprimir e colar na gaveta
        router.push(tipoCodigo === "INTERNO" ? `/produtos/${id}/etiqueta?novo=1` : `/produtos/${id}`);
        router.refresh();
      }
    } catch (err) {
      setErro(errorMessage(err));
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-4">
      {erro && <Alert>{erro}</Alert>}

      <Card className="space-y-3">
        <h2 className="text-lg font-bold">Código</h2>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setScanner(true)} className={cn(btn.base, btn.dark, "h-16 text-base")}>
            <ScanLine className="size-6" /> Bipar código
          </button>
          <button
            type="button"
            onClick={gerarCodigoInterno}
            disabled={gerando}
            className={cn(btn.base, btn.secondary, "h-16 text-base")}
          >
            {gerando ? <Loader2 className="size-6 animate-spin" /> : <Hash className="size-6" />}
            Gerar interno
          </button>
        </div>
        <Field
          label={tipoCodigo === "EAN" ? "Código de barras (EAN)" : "Código interno"}
          hint={
            tipoCodigo === "INTERNO"
              ? "Produto a granel/fracionado: imprima a etiqueta QR após salvar."
              : "Produto de fábrica: bipe a embalagem ou digite o EAN."
          }
        >
          <div className="relative">
            <Barcode className="pointer-events-none absolute top-1/2 left-4 size-5 -tranneutral-y-1/2 text-neutral-400" />
            <input
              value={codigo}
              onChange={(e) => {
                setCodigo(e.target.value);
                setTipoCodigo(/^\d*$/.test(e.target.value) ? "EAN" : "INTERNO");
              }}
              onBlur={() => void verificarDuplicado(codigo.trim().toUpperCase())}
              autoCapitalize="characters"
              inputMode={tipoCodigo === "EAN" ? "numeric" : "text"}
              placeholder="7891234567895 ou FER-0001"
              className={cn(inputClass, "pl-11 font-mono")}
            />
          </div>
        </Field>
        {eanInvalido && <Alert kind="info">Atenção: o dígito verificador deste EAN não confere. Confira o código.</Alert>}
        {duplicado && (
          <Alert>
            Código já usado por <b>{duplicado.nome}</b>.{" "}
            <Link href={`/produtos/${duplicado.id}`} className="font-semibold underline">
              Abrir produto
            </Link>
          </Alert>
        )}
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-bold">Preços {fracionado ? `(por ${unidade})` : ""}</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Preço de custo (R$)" hint="Quanto você paga">
            <input
              value={custo}
              onChange={(e) => aoMudarCusto(e.target.value)}
              inputMode="decimal"
              placeholder="0,00"
              className={cn(inputClass, "h-16 text-2xl font-bold")}
            />
          </Field>
          <Field label="Preço de venda (R$)" hint="Quanto o cliente paga">
            <input
              value={venda}
              onChange={(e) => aoMudarVenda(e.target.value)}
              inputMode="decimal"
              placeholder="0,00"
              className={cn(inputClass, "h-16 text-2xl font-bold")}
              required
            />
          </Field>
        </div>
        <Field label="Margem (%)" hint="Opcional: digite a margem para calcular o preço de venda automaticamente.">
          <input value={margem} onChange={(e) => aoMudarMargem(e.target.value)} inputMode="decimal" placeholder="Ex: 60" className={inputClass} />
        </Field>
        {(() => {
          const c = parseDecimal(custo);
          const v = parseDecimal(venda);
          if (!(c > 0) || !(v > 0)) return null;
          const lucro = v - c;
          return (
            <div className={cn("rounded-xl p-3 text-base ring-1", lucro >= 0 ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-red-50 text-red-800 ring-red-200")}>
              Lucro por {unidade}: <b>{lucro.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</b> ·{" "}
              {((lucro / v) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% do preço de venda
            </div>
          );
        })()}
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-bold">Produto</h2>
        <Field label="Nome / descrição curta">
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex: Parafuso sextavado 1/4 x 2”"
            className={inputClass}
            required
          />
        </Field>

        <div>
          <span className="mb-1.5 block text-sm font-semibold text-neutral-700">Unidade de medida</span>
          <div className="grid grid-cols-4 gap-2">
            {UNIDADES.map((u) => (
              <button
                key={u.value}
                type="button"
                onClick={() => setUnidade(u.value)}
                className={cn(
                  "flex h-16 flex-col items-center justify-center rounded-xl text-lg font-bold ring-1",
                  unidade === u.value
                    ? "bg-brand-500 text-black ring-brand-500"
                    : "bg-white text-neutral-700 ring-neutral-300 active:bg-neutral-100",
                )}
              >
                {u.value}
                <span className="text-[11px] font-medium opacity-80">{u.label}</span>
              </button>
            ))}
          </div>
          {fracionado && (
            <p className="mt-1 text-sm text-neutral-500">
              Vendido fracionado: aceita decimais ({unidade === "KG" ? "ex: 0,250 kg" : "ex: 1,5 m"}). Preço por {unidade}.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Categoria">
            <input value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="Fixação" className={inputClass} />
          </Field>
          <Field label="Marca">
            <input value={marca} onChange={(e) => setMarca(e.target.value)} placeholder="Tramontina" className={inputClass} />
          </Field>
        </div>
        <Field label="Localização (corredor / prateleira / gaveta)">
          <input
            value={localizacao}
            onChange={(e) => setLocalizacao(e.target.value)}
            placeholder="Corredor 3 · Gaveta 12"
            className={inputClass}
          />
        </Field>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-bold">Estoque</h2>
        <div className="grid grid-cols-2 gap-3">
          {!editando && (
            <Field label={`Estoque inicial (${unidade})`}>
              <input
                value={estoqueInicial}
                onChange={(e) => setEstoqueInicial(e.target.value)}
                inputMode={fracionado ? "decimal" : "numeric"}
                placeholder="0"
                className={inputClass}
              />
            </Field>
          )}
          <Field label={`Estoque mínimo (${unidade})`} className={editando ? "col-span-2" : undefined}>
            <input
              value={estoqueMinimo}
              onChange={(e) => setEstoqueMinimo(e.target.value)}
              inputMode={fracionado ? "decimal" : "numeric"}
              placeholder="0"
              className={inputClass}
            />
          </Field>
        </div>
        {editando && produto && (
          <p className="text-sm text-neutral-500">
            Saldo atual: <b>{num(produto.estoque).toLocaleString("pt-BR")} {produto.unidade}</b>. Para alterar o saldo use
            &quot;Movimentar estoque&quot; (fica registrado no histórico).
          </p>
        )}
      </Card>

      <Card className="space-y-4">
        <Field label="Observações">
          <textarea
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            rows={3}
            className={cn(inputClass, "h-auto py-3")}
          />
        </Field>
        {editando && (
          <label className="flex items-center justify-between gap-3">
            <span className="text-base font-semibold">Produto ativo (aparece no caixa)</span>
            <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} className="size-7 accent-black" />
          </label>
        )}
      </Card>

      <button type="submit" disabled={salvando} className={cn(btn.base, btn.primary, btn.lg, "w-full")}>
        {salvando ? <Loader2 className="size-6 animate-spin" /> : <Save className="size-6" />}
        {editando ? "Salvar alterações" : "Cadastrar produto"}
      </button>

      {scanner && (
        <BarcodeScanner title="Bipar código do produto" onDetected={aoBipar} onClose={() => setScanner(false)} />
      )}
    </form>
  );
}

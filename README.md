# Kowalsky — Estoque & Frente de Caixa (PWA)

Sistema de controle de estoque e PDV para **loja de ferragens e materiais de construção**, pensado para o celular.

- **Next.js 16** (App Router, Turbopack) + TypeScript + Tailwind CSS 4 + Lucide
- **PWA** instalável (manifest, ícones, meta tags Apple/Android, service worker com página offline)
- **Supabase** (Postgres + Auth + RLS) via `@supabase/ssr`
- **html5-qrcode** para ler EAN-13 / Code 128 / QR pela câmera e **qrcode.react** para etiquetas

## 1. Banco de dados (Supabase)

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Abra **SQL Editor → New query**, cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
3. Em **Authentication → Sign In / Providers**, desative *Allow new users to sign up*.
4. Em **Authentication → Users → Add user**, crie o usuário de cada funcionário (e-mail + senha, marque *Auto Confirm*).

**Atualizações:** se você já rodou o `schema.sql` antes, rode apenas os arquivos novos de
[`supabase/migrations/`](supabase/migrations) (em ordem). Rodar o `schema.sql` inteiro de novo também funciona.

O script cria:

| Objeto | Para quê |
| --- | --- |
| `produtos` | Cadastro (EAN ou código interno `FER-0001`), unidade `UN/MT/KG/CX`, custo, margem, venda, estoque (3 casas decimais), estoque mínimo, localização |
| `vendas`, `itens_venda` | Vendas do PDV (com snapshot de nome/preço/custo do item) |
| `movimentacoes` | Histórico imutável de toda entrada/saída/ajuste (saldo anterior → posterior) |
| `entradas_nfe`, `produtos_fornecedores` | Para o importador de XML (evitar nota duplicada; casar itens “SEM GTIN” pelo código do fornecedor) |
| `proximo_codigo_interno()` | Gera `FER-0001`, `FER-0002`, … |
| `movimentar_estoque(...)` | Única forma de alterar o saldo; registra a movimentação |
| `finalizar_venda(itens, ...)` | Venda atômica: cria venda + itens + baixa do estoque (bloqueia estoque insuficiente e fração em `UN/CX`) |
| `cancelar_venda(id)` | Estorna os itens ao estoque |
| `resumo_financeiro(inicio, fim)` | Faturamento, custo, lucro, por forma de pagamento, por dia e mais vendidos |
| `vw_resumo_estoque`, `vw_estoque_baixo`, `vw_vendas_hoje` | Dashboard |

**Segurança:** RLS ligado em tudo, `anon` não acessa nada; usuários autenticados leem tudo, mas **não conseguem alterar `produtos.estoque` diretamente** nem escrever em vendas/movimentações — só pelas funções acima, que deixam histórico.

## 2. Rodando localmente

```bash
cp .env.example .env.local   # preencha URL e anon key (Project Settings → API)
npm install
npm run dev
```

A câmera exige HTTPS (ou `localhost`). Para testar no celular em desenvolvimento, use o deploy da Vercel ou `next dev --experimental-https`.

## 3. Deploy na Vercel

1. Importe o repositório na Vercel (framework detectado: Next.js).
2. Em **Settings → Environment Variables**, adicione `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Deploy. No celular, abra o site e use **“Adicionar à tela inicial”** (iOS: Compartilhar → Adicionar à Tela de Início).

## Estrutura

```
app/
  login/                    login (e-mail/senha Supabase)
  (app)/                    área autenticada com navegação inferior
    page.tsx                dashboard: vendas do dia, valor do estoque, alerta de estoque mínimo
    produtos/               lista com busca e busca pela câmera
    produtos/novo/          cadastro híbrido (bipar EAN | gerar código interno)
    produtos/[id]/          detalhes, movimentar estoque, edição, histórico
    produtos/[id]/etiqueta  etiqueta QR imprimível (gaveta 50×30 / prateleira 100×50)
    pdv/                    caixa: busca por nome, câmera, leitor USB/Bluetooth, item avulso, troco, fiado
    financeiro/             faturamento, lucro, formas de pagamento, gráfico por dia, vendas e cancelamento
    entrada/                próxima etapa (importador de XML)
  manifest.ts               manifest do PWA
components/
  barcode-scanner.tsx       leitor html5-qrcode (lanterna, digitação manual, modo contínuo p/ PDV)
  produto-form.tsx          formulário de produto (custo ↔ margem ↔ venda)
lib/supabase/               clientes browser/server + renovação de sessão (proxy.ts)
public/sw.js                service worker
supabase/schema.sql         script do banco
```

## Próximas etapas

- [ ] Importador de XML de NF-e (`<det>/<prod>`: `cEAN`, `xProd`, `qCom`, `vUnCom`)
- [x] PDV: busca/bipar → carrinho → teclado numérico para `MT/KG` → `finalizar_venda`
- [x] Financeiro

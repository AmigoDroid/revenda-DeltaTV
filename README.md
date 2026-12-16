# DeltaTV · Portal do revendedor (v3) — React + Vite

Mesmo layout e funções do painel branco (Play+): menu lateral, topo com **Créditos**, busca, aviso de teste, status do servidor,
baixar app, tema e usuário; Painel com 6 números, **Plataformas** (com copiar link), **Pede ação** / **Atualizaram o app**,
faixa de canais oficiais, **Créditos (recarga por Pix)** e **Links úteis**. Tema claro por padrão, escuro no botão da lua.

## Rodar
    npm install
    npm run dev:mock     # dados de demonstração, sem backend (qualquer e-mail/senha entra)
    cp .env.example .env # depois preencha VITE_API_URL
    npm run dev          # com o backend de verdade
    npm run build        # gera dist/

## O que mudou em relação à v2
- CSS: de 11 arquivos (12 mil linhas de remendos) para **2** (`tokens.css` + `app.css`). Cor da marca: só `--accent` em `tokens.css`.
- Menu e topo novos (`Shell.jsx`); o botão "Ativar dispositivo" não sobrepõe mais o selo de licenças.
- Telas novas: `Planos`, `Comprar` (substitui "Créditos"), `Links`. "Relatórios" saiu do menu (não existia no backend).
- `src/config.js`: canais, plataformas e links de download (por `.env`). O backend pode assumir depois (`/partner/platforms`, `/partner/links`).
- `src/lib/mock.js`: backend de demonstração com o mesmo contrato de `docs/API.md`.

## Créditos e listas (v3.1)
- Menu **Créditos** (recarga por Pix, saldo e extrato) no lugar de licenças/planos.
- **Ativar dispositivo** e **Enviar lista** (Dispositivos): lista M3U ou código de parceiro + usuário + senha.

## Backend
Veja **`docs/API.md`**: o que o front já usa e existia, o que é novo, e o que cada tela faz quando a rota ainda não existe.
Rotas novas ausentes não quebram o painel: ele cai para as rotas antigas (Painel) ou mostra "ainda não configurado".

## Estrutura
- `src/Shell.jsx` — menu, topo, sino, busca, status, download.  `src/App.jsx` — sessão e rotas (`#/painel`, `#/comprar`...).
- `src/ui.jsx` — avisos, janelas, gaveta, selos, tabela paginada, `Stat`, `Tabs`, `CopyButton`.
- `src/pages/` — uma tela por arquivo.  `src/lib/api-client.js` — login e refresh de token (inalterado).

## v3.3 — CRUD completo e responsivo
- **CRUD que faltava** (todas as rotas já existiam no backend, nada novo a implementar lá):
  - **Dispositivos**: Detalhes (gaveta com as listas da TV e remoção de lista), **Excluir** (digitar o MAC + motivo) e seleção em lote (desvincular / excluir com `EXCLUIR`).
  - **Servidores (DNS)**: criar, editar, ativar/desativar e excluir (com prévia de uso e servidor substituto).
  - **Códigos** (tela nova): criar, editar, copiar, revogar e excluir códigos de ativação.
  - **Minhas revendas**: aba **Convites** (criar link, listar, revogar) e, na aba Revendas, aprovar, recusar, suspender, reativar e renovar.
  - Clientes já tinha CRUD completo. Tutoriais, Links úteis e Faturamento continuam só de leitura (conteúdo do admin).
- **Responsivo**: no celular (até 820px) as tabelas viram cartões com o rótulo de cada campo; formulários com fonte de 16px (sem zoom no iPhone), janelas e gaveta em tela cheia com respeito à área segura, barra de lote fixa, abas rolando na horizontal, alvos de toque maiores e ajustes para telas de 320px, tablets e telas largas.

## v3.6 — um DNS por código, sem failover
No painel da revenda cada DNS tem o seu próprio código e cada código tem um único DNS (sem prioridade, pool ou failover). Se o DNS cair, use **Trocar DNS** em Servidores (DNS): o endereço muda, o código continua o mesmo e os clientes passam a receber o novo. O backend (portal) impõe a regra: código exige DNS, um DNS não pode ter dois códigos vivos e o DNS de um código não muda (troca-se o endereço do DNS).

## v3.7 — Pagamentos da rede
Tela **Pagamentos da rede** (só para contas Master): cada revenda define como a sua rede paga os créditos — **Mercado Pago** (Access Token + assinatura secreta do webhook) e/ou **InfinitePay** (InfiniteTag). Rotas: `GET/PUT /partner/network/master-pix/settings|gateways`, `PATCH .../gateways/:provider`. Webhooks (backend, sem login): `POST /api/v1/webhooks/master-pix/mercadopago/:sellerId` (valida a assinatura x-signature) e `.../infinitepay/:sellerId` (só confirma após consultar `/payment_check`).

## v3.8 — sem licença por dispositivo
Na revenda, subir lista / ativar por código **não usa licença do estoque**: o dispositivo fica atrelado à revenda e segue a vigência do painel dela. Se o painel vence, é suspenso ou fica inadimplente, os dispositivos bloqueiam na hora (acesso derivado do estado do painel) e voltam sozinhos quando ela renova. O código criado pelo painel da revenda não tem mais licença (o backend impõe). Aparelhos antigos com licença do estoque continuam como estavam.

## Painel de Revenda (assinatura mensal)
Contas com `user.panelService` no login usam `/api/v1/revenda/*` (a tradução das rotas fica em `src/lib/panel.js`).
Nelas não aparecem Pagamentos da rede, Relatórios, Aparência do app, Faturamento nem envio de lista M3U.
A Revenda Master tem um **link de convite** em Minhas revendas; quem abre cria a conta já na rede dela, em teste grátis.


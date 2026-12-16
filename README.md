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

# DeltaTV · Portal do revendedor (v3) — React + Vite

Mesmo layout e funções do painel branco (Play+): menu lateral, topo com **Licenças**, busca, aviso de teste, status do servidor,
baixar app, tema e usuário; Painel com 6 números, **Plataformas** (com copiar link), **Pede ação** / **Atualizaram o app**,
faixa de canais oficiais, **Planos**, **Comprar licenças (Pix)** e **Links úteis**. Tema claro por padrão, escuro no botão da lua.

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

## Backend
O painel fala com `backend-deltaTV` (`/api/v1`). Precisa da versão do backend que tem `GET /partner/dashboard`.

Para publicar:
1. Backend: `CORS_ORIGINS` com o endereço do painel e `RESELLER_PORTAL_URL` com o mesmo endereço (links de convite e de nova senha).
2. Painel: `VITE_API_URL` no `.env` e `npm run build`; publique a pasta `dist/`.
3. Servidor web do painel: redirecionar rotas desconhecidas para `index.html` (nginx: `try_files $uri /index.html;`),
   senão o link `/redefinir-senha` do e-mail dá 404.

| Tela | O que faz | Rotas (`/partner/...`) |
|---|---|---|
| Painel | números e clientes vencidos | `dashboard` |
| Dispositivos | licenças do estoque (renovar, suspender, reativar, listas) e TVs por código (bloquear, transferir, desvincular, excluir) | `licenses`, `devices` |
| Clientes | criar, editar, renovar, excluir | `clients` |
| DNS / Códigos | criar, editar, desativar, excluir | `providers`, `codes` |
| Minhas revendas | convites, aprovar/suspender, entregar licenças, preços (só Master) | `network` |
| Planos / Comprar | Pix, ou créditos quando a revenda tem Master | `pix`, `stock`, `network/buy` |
| Links úteis | downloads cadastrados no painel admin | `app-downloads` |

O modo demonstração (`npm run dev:mock`) **não foi atualizado** para este contrato: várias telas mostram erro nele.

## Estrutura
- `src/Shell.jsx` — menu, topo, sino, busca, status, download.  `src/App.jsx` — sessão e rotas (`#/painel`, `#/comprar`...).
- `src/ui.jsx` — avisos, janelas, gaveta, selos, tabela paginada, `Stat`, `Tabs`, `CopyButton`.
- `src/pages/` — uma tela por arquivo.  `src/lib/api-client.js` — login e refresh de token (inalterado).

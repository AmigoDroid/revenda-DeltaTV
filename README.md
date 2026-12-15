# DeltaTV · Portal do revendedor (v2) — React + Vite

Front-end novo, em **React 18 + Vite**, com o layout do painel clone (menu lateral, topo com busca rápida, cartões de números,
tabelas, gaveta, janelas, sino de avisos, tema claro/escuro) e a paleta do DeltaTV (azul `#668ffb`, fundo `#090e1b`).
Nenhuma tela do painel antigo foi mantida; só os endpoints do backend foram reaproveitados.

## Rodar
    npm install
    cp .env.example .env     # VITE_API_URL=https://sua-api
    npm run dev              # desenvolvimento
    npm run build            # gera dist/

## Estrutura
- `src/css/` — CSS do clone. `tokens.css` tem a paleta DeltaTV (escuro e claro).
- `src/App.jsx` — sessão e rotas (`#/painel`, `#/clientes`...).  `src/Shell.jsx` — menu, topo, sino, busca rápida.
- `src/ui.jsx` — avisos, janelas, gaveta, selos, tabela paginada (`ListPage`, `useList`, `useLoad`).
- `src/pages/` — uma tela por arquivo, cada uma com o endpoint que usa.
- `src/lib/api-client.js` — o mesmo cliente de login/refresh do painel antigo (`iptv-reseller-auth`).

## Telas ligadas ao backend
Painel, Dispositivos (bloquear/desbloquear/desvincular), Clientes (criar, editar, +1 mês, excluir), Minhas revendas, DNS (leitura),
Créditos (estoque), Tutoriais, Faturamento (faturas), Configurações (trocar senha), Avisos, Ativar dispositivo (`/partner/stock/apply`), Busca rápida.

## Sem função por enquanto
Links úteis e Relatórios (sem rota no backend); compra de estoque por Pix, transferir licença, listas e DNS por TV, convites e preços da rede,
Player Web, planos e aparência. As rotas de várias delas existem no painel antigo (`/partner/pix/*`, `/partner/licenses/*`, `/partner/mac/*`, `/partner/network/*`).

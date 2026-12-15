# Contrato da API usada pelo front

Base: `{VITE_API_URL}/api/v1`. Autenticação Bearer + refresh (`src/lib/api-client.js`, inalterado).
Listas: `{ data: [...], meta: { total, page, pageSize, totalPages } }`. Erros: `{ message, code }` com o status HTTP.
Legenda: **[já existia]** = a v2 do front já consumia; **[novo]** = a tela nova precisa; **[opcional]** = o front tem plano B.
Os formatos exatos estão no código de `src/lib/mock.js` (é o contrato executável).

## Sessão
- **[já existia]** `POST /auth/login` `{email,password,audience:'partner'}` · `POST /auth/refresh` · `POST /auth/logout`
- **[já existia]** `POST /auth/password-reset/request` · `POST /auth/change-password`
- **[já existia]** `GET /partner/me` → `{ id, name, email, effectiveStatus, deviceCount, deviceLimit, endsAt, dueDay, graceDays }`
  - **[novo, opcional]** `trialEndsAt` (data): mostra o selo "Teste: vence em N dias" no topo.

## Painel
- **[novo, opcional]** `GET /partner/dashboard` →
  `{ active, activeOwn, activeTree, online, accessesToday, updated24h, clients, platforms:{[id]:{active}}, actions:{requests:[],awaiting:[],overdue:[{name,mac,phone,daysLeft}]}, updated:[{mac,platform,version,at}] }`
  - Sem esta rota, o Painel monta o que dá com `/partner/devices`, `/partner/devices/presence` e `/partner/clients`;
    "Acessos ao app hoje" e "Atualizaram o app" aparecem como "—".
- **[opcional]** `GET /partner/platforms` → `{ data:[{ id, name?, store?, url?, available? }] }` sobrescreve `src/config.js` (links de download e disponibilidade).
- **[opcional]** `GET /partner/links` → `{ data:[{ id, title, description, url }] }` (Links úteis)
- **[já existia]** `GET /partner/notifications` · `POST /partner/notifications/read-all` · `POST /partner/notifications/:id/read`

## Dispositivos e clientes — **[já existia]**
- `GET /partner/devices?q&online&status&showRemoved&page` · `GET /partner/devices/presence` · `POST /partner/devices/:id/(block|unblock|revoke)`
- `GET /partner/clients?q&filter(all|overdue|due_soon|no_due|unregistered)&page` · `GET /partner/clients/summary`
- `POST /partner/clients` · `PATCH /partner/clients/:id` · `DELETE /partner/clients/:id`
- Linha de dispositivo precisa de `platform` (`android|androidtv|fire|tizen|webos|roku|ios|web`) para a contagem por plataforma.

## Licenças, planos e compra
- **[já existia]** `GET /partner/stock?page&pageSize` → `{ balances:[{months,quantity}], ledger:{data,meta} }`
- **[já existia]** `POST /partner/stock/apply` `{mac,months}` → `{ action:'activate'|'renew', expiresAt }`
- **[novo]** `GET /partner/plans` → `{ data:[{ months, priceCents, label?, featured? }] }` (tela Planos e Comprar)
- **[novo / confirmar com `/partner/pix/*` do painel antigo]**
  - `POST /partner/pix/orders` `{months,quantity}` → `{ id, status, amountCents, expiresAt, qrCode (copia e cola), qrImage? (data URL) }`
  - `GET /partner/pix/orders/:id` → `{ id, status:'pending'|'paid' }` (o front consulta a cada 4 s). Ao virar `paid`, o backend credita o estoque.

## Rede, DNS, ajuda, faturamento — **[já existia]**
`GET /partner/network` (`children`, `childrenTotal`; aceita `q`) · `GET /partner/providers` · `GET /partner/help` · `GET /partner/invoices`

## Fora desta versão (precisam de backend)
Transferir licença entre revendas, convites e preços da rede, listas/DNS por TV, Player Web, relatórios.

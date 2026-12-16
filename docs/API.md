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

## Créditos e ativação de dispositivo
Crédito serve só para criar/renovar revendas (1 crédito = 1 revenda por 1 mês). Clientes e aparelhos não gastam crédito. Licenças por MAC ficam fora por enquanto.
- **[já existia no backend]** `GET /partner/credits` → `{ balance, rateCents, canRecharge, maxRecharge, purchaseViaMaster }` · `GET /partner/credits/ledger?page&pageSize`
- **[já existia no backend]** `POST /partner/pix/credits` `{credits}` → cobrança Pix (`id, status, amountCents, qrCode, qrCodeBase64, expiresAt`) · `GET /partner/pix/charges/:id` (o front consulta a cada 4 s até `paid`)
- **[novo]** `POST /partner/mac/upload-list` `{mac,name,url}` → sobe uma lista M3U (link Xtream) no dispositivo, sem licença nem crédito. Cria/atualiza a ativação da própria revenda no MAC.
- **[já existia]** `POST /partner/mac/configure` `{mac, configuration:{mode:'partner',confirm:true,code,username,password}}` → ativa com código de parceiro + usuário + senha.
- O botão **Ativar dispositivo** e o botão **Enviar lista** (em Dispositivos) usam o mesmo formulário com essas duas abas.

## Rede, DNS, ajuda, faturamento — **[já existia]**
`GET /partner/network` (`children`, `childrenTotal`; aceita `q`) · `GET /partner/providers` · `GET /partner/help` · `GET /partner/invoices`

## Fora desta versão (precisam de backend)
Transferir licença entre revendas, convites e preços da rede, listas/DNS por TV, Player Web, relatórios.

## v3.3 — rotas usadas pelas telas novas (todas **[já existia]** no backend)
- Dispositivos: `DELETE /partner/devices/:id` `{confirmMac, reason}` · `POST /partner/devices/bulk-(delete|revoke)` `{ids, reason, confirmation?}` · `GET /partner/devices/:id/lists` · `POST /partner/devices/:id/remove-list`
- Servidores: `POST /partner/providers` · `PATCH /partner/providers/:id` · `GET /partner/providers/:id/deletion-preview` · `DELETE /partner/providers/:id` `{confirmation, reason?, replacementProviderId?, force?}`
- Códigos: `GET|POST /partner/codes` · `PATCH|DELETE /partner/codes/:id` · `POST /partner/codes/:id/revoke` · `GET /partner/codes/:id/deletion-preview`
- Rede: `GET|POST /partner/network/invites` · `POST /partner/network/invites/:id/revoke` · `POST /partner/network/children/:id/(approve|suspend|reject|renew)`

## Telas trazidas do painel clone (**[novo]** no backend)
Sem a rota (404/405), a tela abre com o aviso de indisponível.
- `GET /partner/reports/versions?tree=1` → `{ published:{[platform]:version}, data:[{platform,version,devices}] }`
- `GET /partner/reports/problems?tree=1` → `{ stats:{total,devices}, hosts:[{name,count}], models:[{name,count}], recent:[{id,at,deviceCode,model,server,type,message}] }` (últimos 14 dias)
- `DELETE /partner/reports/problems`: zera só os relatórios da própria revenda
- `GET|PUT /partner/branding` → `{ appName, logoUrl, notice, welcomeText }`
- `GET|PUT /partner/support` → `{ whatsapp, clientText }`
O backend precisa filtrar tudo pela revenda autenticada e validar os campos.

## v3.9 — convite e cadastro manual de revenda
- Link de convite (gerado pelo backend): `{RESELLER_PORTAL_URL}/#cadastro?convite=TOKEN`. O front guarda o token na aba, limpa a barra de endereço e abre a tela pública **Cadastro** (funciona mesmo com outra sessão aberta).
- **[já existia]** `POST /auth/network-invite/verify` `{token}` → `{ masterName, expiresAt }` (410 = convite inválido/vencido/esgotado).
- **[já existia]** `POST /auth/register-reseller` `{contactName,email,phone,password(>=12),inviteToken}` → 202. Convite válido = conta ativa na rede do Master; sem convite = aguarda aprovação.
- **[novo no backend]** `POST /partner/network/children` `{contactName, name?, email, phone?, password(>=12)}` → 201 `{id,name,email,status}`. Só Master com `canInvite`; respeita limite de filhos/profundidade; 409 `EMAIL_IN_USE`; bloqueado em impersonação. A revenda nasce ativa, com os recursos sensíveis (servers, white_label, remote, web, codes) desligados até o Master liberar, igual ao cadastro por convite.

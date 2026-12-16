# Painel Revenda Pro

Painel do serviço Revenda Pro (React + Vite, sem outras dependências). Fala com a API do DeltaTV em `/api/v1/revenda-pro`.

## Rodar no computador
```
cp .env.example .env    # VITE_API_URL = endereço da API
npm install
npm run dev             # http://localhost:5177
```

## Publicar
1. Defina `VITE_API_URL=https://api.seu-dominio.com.br` e rode `npm run build`.
2. Publique a pasta `dist/` em um endereço próprio (ex.: `https://revendapro.seu-dominio.com.br`).
3. Na API, coloque esse endereço em `REVENDA_PRO_URL` e reinicie. Ele é usado no link de convite, na
   redefinição de senha e liberado no CORS.

Todo caminho precisa responder com o `index.html` (o link de redefinição de senha usa `/redefinir-senha`).
Netlify e Cloudflare Pages já usam `public/_redirects`. No nginx: `try_files $uri /index.html;`

## Onde mexer
| Arquivo | O que tem |
|---|---|
| `src/App.jsx` | Menu e rotas (uma linha por tela) |
| `src/pages/` | Uma tela por arquivo |
| `src/api.js` | Login e chamadas à API |
| `src/ui.jsx` | Diálogo, tabela, avisos |
| `src/styles.css` | Visual (cor da marca em `--accent`) |

Preço, dias de teste, limite do teste, carência e contato do suporte são editados no admin, em
**Revenda Pro → Configurações**. Não precisa publicar o painel de novo.

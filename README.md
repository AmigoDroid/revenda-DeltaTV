# Painel Revenda Pro

Painel do serviço Revenda Pro (React + Vite, sem outras dependências). Fala com a API do DeltaTV em `/api/v1/revenda-pro`.

## Rodar no computador
```
cp .env.example .env    # VITE_API_URL = endereço da API
npm install
npm run dev             # http://localhost:5177
```

## Publicar
1. Defina `VITE_API_URL=https://api.seu-dominio.com.br` e rode `npm install` e `npm run build` (o `npm install` é obrigatório quando o `package.json` muda: o gerador de vídeo usa a biblioteca `mediabunny`).
2. Publique a pasta `dist/` em um endereço próprio (ex.: `https://revenda.deltatv.com.br`).
3. Na API, coloque esse endereço em `REVENDA_PRO_URL` e reinicie. Ele é usado no link de convite, na
   redefinição de senha e liberado no CORS.

Todo caminho precisa responder com o `index.html` (o link de redefinição de senha usa `/redefinir-senha`).
Netlify e Cloudflare Pages já usam `public/_redirects`. No nginx: `try_files $uri /index.html;`

## Versão do painel
Aparece no topo do menu lateral, embaixo do nome (no celular, dentro de **Menu**): `Revenda Pro · v1.1.0`. Ao passar o
mouse, mostra a data e o código do último commit. O número vem do `package.json`. A cada novidade, antes do commit:
```
npm version patch --no-git-tag-version   # correção:        1.1.0 → 1.1.1
npm version minor --no-git-tag-version   # função nova:     1.1.0 → 1.2.0
npm version major --no-git-tag-version   # mudança grande:  1.1.0 → 2.0.0
```
Mesmo sem mudar o número, a data mostra qual código está no ar. O `npm run build` precisa rodar dentro do repositório
(com a pasta `.git`) para a data aparecer.

## Onde mexer
| Arquivo | O que tem |
|---|---|
| `src/App.jsx` | Menu e rotas (uma linha por tela) |
| `src/pages/` | Uma tela por arquivo |
| `src/api.js` | Login e chamadas à API |
| `src/ui.jsx` | Diálogo, tabela, avisos |
| `src/css/` | Visual (cor da marca em `--accent` no `tokens.css`) |

Preço, dias de teste, limite do teste, carência e contato do suporte são editados no admin, em
**Revenda Pro → Configurações**. Não precisa publicar o painel de novo.

## Visual
Mesmo visual do painel do revendedor v3.2: `src/css/tokens.css` e `src/css/app.css` são cópias dele (cor da marca: `--accent` em `tokens.css`).
Ajustes só do Revenda Pro ficam em `src/css/revenda-pro.css`. Menu e topo em `src/Shell.jsx`; tema claro por padrão, escuro no botão da lua.
A faixa de canais e os links por plataforma são opcionais (`VITE_CHANNEL_*`, `VITE_URL_*` no `.env`).

## Instalar no celular (PWA)
Publicado em HTTPS, o painel pode ser instalado: botão **Instalar no celular** (Android) ou
Safari → Compartilhar → Adicionar à Tela de Início (iPhone). Arquivos: `public/manifest.webmanifest`,
`public/sw.js`, `public/icon-*.png`. No nginx, não coloque cache longo em `sw.js` e `index.html`.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Versão que aparece no topo do menu, embaixo do nome: o número vem do package.json; a data e o código, do último commit.
// É a data do commit, e não a da publicação, de propósito: publicar de novo o mesmo código gera arquivos idênticos, e
// quem está com o painel aberto não recebe o aviso "O painel foi atualizado" à toa (src/update.js).
const here = fileURLToPath(new URL('.', import.meta.url));
const lastCommit = () => {
  try { return execFileSync('git', ['log', '-1', '--format=%H %cI'], { cwd: here, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split(' '); }
  catch { return []; } // sem Git ou fora do repositório: o painel é montado do mesmo jeito, só com o número
};
const [commit = '', at = ''] = lastCommit();
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  plugins: [react()], worker: { format: 'es' }, server: { port: 5177, strictPort: true }, preview: { port: 5177 },
  define: { __PANEL_VERSION__: JSON.stringify({ number: version, commit: commit.slice(0, 7), at }) },
});

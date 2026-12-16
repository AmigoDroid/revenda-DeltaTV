import { rp } from '../api.js';
import { CopyButton, Page, useLoad } from '../ui.jsx';

/** Só http(s): o link vem do cadastro do admin, mas nunca abrimos outro esquema. */
const safe = (url) => (/^https?:\/\//i.test(url || '') ? url : null);

export default function Apps() {
  const load = useLoad(() => rp('/apps', { query: { pageSize: 100 } }), []);
  const rows = load.data?.data || [];
  return (
    <Page title="Aplicativos">
      <p className="muted">Aplicativos DeltaTV para instalar nas TVs e aparelhos dos seus clientes. Depois de instalar, use o seu código de parceiro (tela “DNS e códigos”).</p>
      {load.error && <p className="error" role="alert">{load.error}</p>}
      {load.loading && <p className="muted">Carregando…</p>}
      {load.data && !rows.length && <p className="muted">Nenhum aplicativo publicado ainda.</p>}
      <div className="grid">
        {rows.map((app) => (
          <div className="card" key={app.id}>
            <h2>{app.name}{app.version && <small className="muted"> {app.version}</small>}</h2>
            {app.downloaderCode && <p>Código Downloader: <b className="mono">{app.downloaderCode}</b></p>}
            <div className="actions">
              {safe(app.downloadUrl) && <a className="btn primary" href={app.downloadUrl} target="_blank" rel="noopener noreferrer">{app.kind === 'link' ? 'Abrir' : 'Baixar'}</a>}
              {safe(app.downloadUrl) && <CopyButton text={app.downloadUrl} label="Copiar link" />}
            </div>
          </div>
        ))}
      </div>
    </Page>
  );
}

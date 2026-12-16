import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { CopyButton, Empty, LoadError, Page, useLoad } from '../ui.jsx';

/** Só http(s): o link vem do cadastro do admin, mas nunca abrimos outro esquema. */
const safe = (url) => (/^https?:\/\//i.test(url || '') ? url : null);

export default function Apps() {
  const load = useLoad(() => rp('/app-downloads', { query: { pageSize: 100 } }), []);
  const rows = load.data?.data || [];
  return (
    <Page title="Links úteis" sub="Aplicativos DeltaTV para as TVs dos seus clientes. Depois de instalar, use o seu código de parceiro (tela “DNS e códigos”).">
      <LoadError load={load} />
      {load.data && !rows.length && <Empty icon="download" title="Nenhum aplicativo publicado ainda" />}
      <div className="links">
        {rows.map((app) => {
          const url = safe(app.downloadUrl);
          return (
            <div className={`link-card ${url ? '' : 'is-off'}`} key={app.id}>
              <span className="link-ic"><Icon name={app.kind === 'link' ? 'link' : 'download'} /></span>
              <div><b>{app.name}{app.version ? ` ${app.version}` : ''}</b><small>{app.downloaderCode ? `Código Downloader: ${app.downloaderCode}` : url || 'Link ainda não configurado'}</small></div>
              {url && <>
                <CopyButton text={url} label="" aria={`Copiar link de ${app.name}`} done="Link copiado." className="small ghost" />
                <a className="btn small ghost icon-only" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${app.name}`}><Icon name="external-link" className="icon--sm" /></a>
              </>}
            </div>
          );
        })}
      </div>
    </Page>
  );
}

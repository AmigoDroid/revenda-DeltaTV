import { useEffect, useRef } from 'react';
import { rp } from '../api.js';
import { androidApp, devicesWith, instructions, isTvBrand, MSX_HOST, ROKU_STORE, rokuApp, safeLink } from '../apps-data.js';
import { fmtSize, storePage, useStoreApps } from '../store-data.js';
import arte from '../assets/deltatv.jpg';
import icone from '../assets/deltatv-icone.jpg';
import roku from '../assets/deltatv-arte.png';
import { Icon } from '../icons.jsx';
import { CopyButton, LoadError, Page, useLoad } from '../ui.jsx';
import DeviceGrid from './DeviceGrid.jsx';

const step = (text) => {
  const [before, after] = text.split(MSX_HOST);
  return after === undefined ? text : <>{before}<code>{MSX_HOST}</code>{after}</>;
};

const Open = ({ url, children, primary }) => <a className={`btn ${primary ? 'primary' : ''}`} href={url} target="_blank" rel="noopener noreferrer">{children}</a>;

/** App publicado na Loja Delta TV (Windows, Linux e qualquer sistema novo): baixar, copiar link e abrir na loja. */
function StoreDownload({ device }) {
  const app = device.app;
  if (!app) return <p className="muted">Ainda não há app para {device.title} na Loja Delta TV.</p>;
  const url = safeLink(app.downloadUrl);
  const web = app.platform === 'web' || !app.hosted;
  const info = [app.version && `Versão ${app.version}`, fmtSize(app.fileSize), app.fileExt && `.${app.fileExt}`].filter(Boolean).join(' · ');
  return (
    <>
      <div className="dv-store">
        <img src={app.iconUrl || icone} alt="" onError={(e) => { e.currentTarget.src = icone; }} />
        <span><b>{app.name}{app.platformLabel ? ` para ${app.platformLabel}` : ''}</b><small>{info || 'Loja Delta TV'}</small>
          {app.requirements && <small>Requisitos: {app.requirements}</small>}</span>
      </div>
      {app.downloaderCode && <div className="dv-code"><div><small>Código do Downloader</small><strong>{app.downloaderCode}</strong></div><CopyButton text={app.downloaderCode} label="Copiar código" done="Código copiado." /></div>}
      {url ? (
        <div className="btn-row">
          <Open url={url} primary><Icon name={web ? 'external-link' : 'download'} />{web ? 'Abrir' : 'Baixar'}</Open>
          <CopyButton text={url} label="Copiar link" done="Link copiado." />
          <Open url={storePage(app)}><Icon name="external-link" />Ver na loja</Open>
        </div>
      ) : <p className="muted">O link de download ainda não foi publicado. Peça ao suporte.</p>}
    </>
  );
}

function Download({ device, items }) {
  if (device.store && (device.app || !device.fallback)) return <StoreDownload device={device} />;
  if (device.msx) return (
    <>
      <div className="dv-code"><div><small>Endereço para digitar no Start Parameter</small><strong className="dv-host">{MSX_HOST}</strong></div>
        <CopyButton text={MSX_HOST} label="Copiar endereço" done="Endereço copiado." /></div>
      <p className="muted">Ative o cadeado HTTPS antes de confirmar.</p>
    </>
  );
  if (device.id === 'roku') {
    const url = safeLink(rokuApp(items)?.downloadUrl);
    return (
      <>
        <div className="dv-roku"><img src={roku} alt="Ícone do DeltaTV na Loja Roku" /><span><b>Este é o ícone do DeltaTV na Loja Roku</b><small>Procure por esse ícone na Loja de Canais da TV.</small></span></div>
        <div className="btn-row"><Open url={url || ROKU_STORE} primary><Icon name="external-link" />Abrir loja da Roku</Open>{url && <CopyButton text={url} label="Copiar link" done="Link copiado." />}</div>
      </>
    );
  }
  const app = androidApp(items, device.id === 'tvbox' ? 'tv' : 'mobile');
  const url = safeLink(app?.downloadUrl);
  return (
    <>
      {app?.downloaderCode && <div className="dv-code"><div><small>Código do Downloader</small><strong>{app.downloaderCode}</strong></div><CopyButton text={app.downloaderCode} label="Copiar código" done="Código copiado." /></div>}
      {url ? <div className="btn-row"><Open url={url} primary><Icon name="download" />Baixar APK</Open><CopyButton text={url} label="Copiar link" done="Link copiado." /></div>
        : <p className="muted">O link de download ainda não foi publicado. Peça ao suporte.</p>}
    </>
  );
}

export default function Apps({ sub }) {
  const load = useLoad(() => rp('/app-downloads', { query: { pageSize: 100 } }), []);
  const items = load.data?.data || [];
  const devices = devicesWith(useStoreApps());
  const device = devices.find((d) => d.id === sub) || devices.find((d) => d.id === 'tvbox');
  const guide = useRef(null);
  // Veio de um toque num aparelho: desce até o passo a passo.
  // O menu volta ao topo na troca de tela, por isso a rolagem espera um instante.
  useEffect(() => {
    if (!sub) return undefined;
    const timer = setTimeout(() => guide.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    return () => clearTimeout(timer);
  }, [sub]);
  const others = items.filter((x) => !isTvBrand(x));
  const app = device.app || (device.id === 'roku' ? rokuApp(items) : device.msx ? null : androidApp(items, device.id === 'tvbox' ? 'tv' : 'mobile'));
  return (
    <Page title="Aplicativos" sub="Todos os aparelhos em que o DeltaTV funciona. Toque em um para ver como instalar.">
      <LoadError load={load} />
      <header className="dv-hero">
        <div><h2>Delta<span>TV</span> em todos os seus dispositivos</h2><p>Escolha o aparelho do cliente e siga o passo a passo.</p></div>
        <img src={arte} alt="DeltaTV" />
      </header>
      <DeviceGrid selected={device.id} onPick={(id) => window.location.replace(`#/aplicativos/${id}`)} />
      <section className="card dv-guide" ref={guide} aria-labelledby="guide-t">
        <div className="card-head"><h2 className="card-title" id="guide-t">Como instalar: {device.title}</h2><span className={`dv-tag ${device.store && !device.app && !device.fallback ? 'is-soon' : ''}`}>{device.status}</span></div>
        <div className="dv-body">
          <ol className="dv-steps">{device.steps.map((s, i) => <li key={s}><b>{i + 1}</b><span>{step(s)}</span></li>)}</ol>
          <Download device={device} items={items} />
          <CopyButton text={instructions(device, app)} label="Copiar passo a passo para o cliente" done="Passo a passo copiado." className="primary-line" />
        </div>
      </section>
      {others.length > 0 && (
        <>
          <h2 className="dv-title">Downloads e links</h2>
          <div className="links">
            {others.map((item) => {
              const url = safeLink(item.downloadUrl);
              return (
                <div className={`link-card ${url ? '' : 'is-off'}`} key={item.id}>
                  <img className="link-logo" src={icone} alt="" />
                  <div><b>{item.name}{item.version ? ` ${item.version}` : ''}</b><small>{item.downloaderCode ? `Código Downloader: ${item.downloaderCode}` : url || 'Link ainda não configurado'}</small></div>
                  {url && <>
                    <CopyButton text={url} label="" aria={`Copiar link de ${item.name}`} done="Link copiado." className="small ghost" />
                    <a className="btn small ghost icon-only" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${item.name}`}><Icon name="external-link" className="icon--sm" /></a>
                  </>}
                </div>
              );
            })}
          </div>
        </>
      )}
    </Page>
  );
}

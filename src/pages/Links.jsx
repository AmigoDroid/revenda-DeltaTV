import { Icon } from '../icons.jsx';
import { CHANNELS, EXTRA_LINKS, PLATFORMS } from '../config.js';
import { apiOr } from '../lib/api.js';
import { copyText } from '../lib/format.js';
import { LoadError, PageHead, useLoad, useUi } from '../ui.jsx';

function LinkCard({ icon, title, desc, url }) {
  const { toast } = useUi();
  const copy = async (e) => { e.preventDefault(); e.stopPropagation(); const ok = await copyText(url); toast(ok ? 'Link copiado.' : 'Não foi possível copiar.', ok ? 'success' : 'error'); };
  const body = <><span className="link-ic"><Icon name={icon} /></span><div><b>{title}</b><small>{url || desc || 'Link ainda não configurado'}</small></div>{url && <button type="button" className="btn small ghost icon-only" aria-label={`Copiar ${title}`} onClick={copy}><Icon name="copy" className="icon--sm" /></button>}</>;
  return url ? <a className="link-card" href={url} target="_blank" rel="noopener noreferrer">{body}</a> : <div className="link-card is-off">{body}</div>;
}

/** Links úteis: apps por plataforma, canais e links extras (config.js + GET /partner/links). */
export default function Links({ platforms = PLATFORMS }) {
  const d = useLoad(() => apiOr('/partner/links', {}, { data: [] }));
  const extra = [...EXTRA_LINKS, ...(d.data?.data || [])];
  return (
    <section className="page">
      <PageHead title="Links úteis" />
      <LoadError error={d.error} onRetry={d.reload} />
      <h2 className="card-title">Baixar o app</h2>
      <div className="links">{platforms.filter((p) => p.available).map((p) => <LinkCard key={p.id} icon={p.icon || 'download'} title={p.name} desc={p.store} url={p.url} />)}</div>
      {(CHANNELS.whatsapp || CHANNELS.telegram) && <><h2 className="card-title">Canais oficiais</h2>
        <div className="links">
          {CHANNELS.whatsapp && <LinkCard icon="message-circle" title="Canal no WhatsApp" url={CHANNELS.whatsapp} />}
          {CHANNELS.telegram && <LinkCard icon="send" title="Canal no Telegram" url={CHANNELS.telegram} />}
        </div></>}
      {extra.length > 0 && <><h2 className="card-title">Outros links</h2><div className="links">{extra.map((l) => <LinkCard key={l.id || l.url} icon="link" title={l.title} desc={l.description} url={l.url} />)}</div></>}
    </section>
  );
}

import { useId, useState } from 'react';
import { ago, day, money, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { PLATFORM } from '../config.js';
import { Badge, copyText, RowActions, useUi } from '../ui.jsx';
import { AppVersion, STATUS } from './Devices.jsx';

const HUES = [262, 200, 160, 24, 330, 45, 190, 290];
export const hueOf = (text) => HUES[[...String(text || '')].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % HUES.length];
export const initials = (name) => String(name || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
const PLATFORM_ICON = { roku: 'tv', rokutv: 'tv', tizen: 'tv', webos: 'tv', androidtv: 'tv', fire: 'tv', firetv: 'tv', android: 'smartphone', ios: 'smartphone', windows: 'monitor', linux: 'monitor', linuxtv: 'monitor', macos: 'monitor', web: 'monitor', webtv: 'monitor' };
const hourMin = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const sameDay = (a, b) => a.toLocaleDateString('pt-BR') === b.toLocaleDateString('pt-BR');

/** Situação do vencimento: texto, tom e quanto do mês ainda resta (barra). */
function dueInfo(c) {
  if (c.isTrial && c.trialEndsAt) {
    const end = new Date(c.trialEndsAt);
    const left = end - Date.now();
    return left > 0
      ? { title: sameDay(end, new Date()) ? `Hoje, ${hourMin(c.trialEndsAt)}` : day(c.trialEndsAt.slice(0, 10)), badge: ['info', `Teste até ${hourMin(c.trialEndsAt)}`], pct: Math.min(100, (left / (6 * 3600_000)) * 100), tone: 'info' }
      : { title: 'Teste acabou', badge: ['warn', `Acabou ${ago(c.trialEndsAt)}`], pct: 0, tone: 'warn', hint: 'Chame o cliente para fechar' };
  }
  if (!c.dueDate) return { title: 'Sem vencimento', badge: null, pct: 0, tone: 'muted', hint: 'Defina em Editar' };
  const d = c.daysLeft;
  const badge = d < 0 ? ['alert', `Vencido há ${-d} dia${d === -1 ? '' : 's'}`] : d === 0 ? ['warn', 'Vence hoje'] : d <= 7 ? ['warn', `Faltam ${d} dia${d === 1 ? '' : 's'}`] : ['ok', `Faltam ${d} dias`];
  return { title: day(c.dueDate), badge, pct: Math.max(0, Math.min(100, (d / 30) * 100)), tone: d < 0 ? 'alert' : d <= 7 ? 'warn' : 'ok' };
}

function Copyable({ text, label }) {
  const { toast } = useUi();
  if (!text) return <span className="muted">—</span>;
  return (
    <button type="button" className="cl-copy mono" title={`Copiar ${label}`} onClick={async (e) => { e.stopPropagation(); toast(await copyText(text) ? `${label} copiado.` : 'Não foi possível copiar.'); }}>
      {text}<Icon name="copy" className="icon--xs" />
    </button>
  );
}

/** Um cliente e a TV dele: quem é, vencimento, plano, aparelho (online, app, visto por último) e a lista (servidor, usuário). */
export default function ClientCard({ c, latest, selected, onSelect, actions, tvButtons = [], waText = '', onOpen, onRenew, onCharge, onConvert, onEdit, onRename, onActivate, onMigrate, onAddDevice, deviceRow }) {
  const tv = c.device;
  const due = dueInfo(c);
  const wa = whatsapp(c.phone);
  const [stText, stTone] = tv ? STATUS[tv.status] || [tv.status, 'muted'] : [];
  const name = c.clientId ? c.name : 'TV sem cadastro';
  const hue = hueOf(c.name || c.mac);
  // cliente com várias TVs: cada uma numa linha própria dentro do cartão
  const many = c.devices?.length > 1 ? c.devices : null;
  const anyOn = many ? many.some((t) => (t.device || t.tv)?.online) : null;
  const onCount = many ? many.filter((t) => (t.device || t.tv)?.online).length : 0;
  return (
    <article className={`cl-card tone-${due.tone} ${selected ? 'is-sel' : ''}`} aria-label={name}>
      <header className="cl-head">
        {c.clientId ? <input type="checkbox" className="cl-check" aria-label={`Marcar ${name}`} checked={selected} onChange={onSelect} /> : <span className="cl-check" />}
        <button type="button" className="cl-avatar" style={{ '--h': hue }} onClick={onOpen} aria-label={`Abrir ${name}`}>
          {c.clientId ? initials(c.name) : <Icon name="tv" />}
          {many ? <i className={`cl-dot ${anyOn ? 'on' : ''}`} title={anyOn ? `${onCount} TV(s) ligada(s) agora` : 'TVs desligadas'} />
            : (tv || c.tv) && <i className={`cl-dot ${(tv || c.tv).online ? 'on' : ''}`} title={(tv || c.tv).online ? 'TV ligada agora' : 'TV desligada'} />}
        </button>
        <div className="cl-who">
          <div className="cl-namerow">
            <button type="button" className="cl-name" onClick={onOpen}>{name}</button>
            {onRename && <button type="button" className="cl-rename" onClick={onRename} title="Editar nome" aria-label={`Editar nome de ${name}`}><Icon name="pencil" className="icon--xs" /></button>}
          </div>
          <div className="cl-tags">
            {c.isTrial && <Badge tone="info">Teste grátis</Badge>}
            {!c.isTrial && c.trialConvertedAt && <Badge tone="ok">Veio do teste</Badge>}
            {due.badge && <Badge tone={due.badge[0]}>{due.badge[1]}</Badge>}
            {many && <Badge tone="info">{many.length} TVs{onCount ? ` · ${onCount} ligada${onCount > 1 ? 's' : ''}` : ''}</Badge>}
            {!many && tv && tv.status !== 'active' && <Badge tone={stTone}>{stText}</Badge>}
          </div>
          <div className="cl-contact">
            {c.phone && (wa ? <a href={wa} target="_blank" rel="noopener noreferrer"><Icon name="phone" className="icon--xs" />{c.phone}</a> : <span><Icon name="phone" className="icon--xs" />{c.phone}</span>)}
            {c.address && <span><Icon name="info" className="icon--xs" />{c.address}</span>}
            {c.clientSince && <span className="muted">Cliente desde {new Date(c.clientSince).toLocaleDateString('pt-BR')}</span>}
          </div>
        </div>
        <div className="cl-quick">
          {onConvert && <button type="button" className="btn small primary" onClick={onConvert}><Icon name="user-plus" className="icon--sm" />Virou cliente</button>}
          {!c.isTrial && c.clientId && <button type="button" className="btn small" onClick={onRenew} title="Soma 1 mês ao vencimento"><Icon name="history" className="icon--sm" />+1 mês</button>}
          {onCharge && <button type="button" className="btn small" onClick={onCharge} title="A TV do cliente abre o QR do Pix"><Icon name="qr-code" className="icon--sm" />Cobrar na TV</button>}
          {onAddDevice && <button type="button" className="btn small" onClick={onAddDevice} title="Ativar mais uma TV para este cliente (mesmo vencimento)"><Icon name="plus" className="icon--sm" />TV</button>}
          {wa && <a className="btn small" href={waText ? `${wa}?text=${encodeURIComponent(waText)}` : wa} target="_blank" rel="noopener noreferrer" title={waText ? 'Abre o WhatsApp com a mensagem de fim de teste' : 'Abrir conversa no WhatsApp'}><Icon name="message-circle" className="icon--sm" />WhatsApp</a>}
          <RowActions items={actions} />
        </div>
      </header>
      {!many && tvButtons.length > 0 && (
        <section className="cl-tvbar" aria-label="Controle da TV">
          <div className="cl-sep"><span><Icon name="tv" className="icon--xs" />Controle da TV</span></div>
          <div className="cl-actions">
            {tvButtons.map((a) => (
              <button key={a.label} type="button" className={`cl-act${a.danger ? ' is-danger' : ''}`} onClick={a.onClick} title={a.title || a.label}><Icon name={a.icon} className="icon--sm" /><span>{a.label}</span></button>
            ))}
          </div>
        </section>
      )}

      <div className="cl-grid">
        <section className="cl-box">
          <span className="cl-k"><Icon name="calendar" className="icon--xs" />{c.isTrial ? 'Teste' : 'Vencimento'}</span>
          <b className="cl-v">{due.title}</b>
          <span className="cl-bar"><i style={{ width: `${due.pct}%` }} /></span>
          {due.hint && <span className="cl-s">{due.hint}</span>}
        </section>
        <section className="cl-box">
          <span className="cl-k"><Icon name="wallet" className="icon--xs" />Plano</span>
          <b className="cl-v">{c.priceCents != null ? <>{money(c.priceCents)}<small>/mês</small></> : <span className="muted">Sem valor</span>}</b>
          {c.clientId ? <button type="button" className="cl-link" onClick={onEdit}>Editar cadastro</button> : <button type="button" className="cl-link" onClick={onEdit}>Cadastrar cliente</button>}
        </section>
        {!many && <>
        <section className="cl-box">
          <span className="cl-k"><Icon name={PLATFORM_ICON[tv?.platform] || 'tv'} className="icon--xs" />Aparelho</span>
          {tv ? (
            <>
              <b className="cl-v">{PLATFORM[tv.platform] || tv.platform || 'TV'} <span className={`cl-live ${tv.online ? 'on' : ''}`}>{tv.online ? 'Ligada agora' : tv.lastSeenAt ? `Visto ${ago(tv.lastSeenAt)}` : 'Nunca conectou'}</span></b>
              <Copyable text={c.mac} label="MAC" />
              {tv.appVersion ? <span className="cl-s">App <AppVersion device={tv} latest={latest} /></span> : <span className="cl-s muted">Versão do app ainda não informada</span>}
              {tv.playing && <span className="cl-s">Assistindo: <b>{tv.playing}</b></span>}
            </>
          ) : (
            <>
              <b className="cl-v muted">TV sem lista {c.tv && <span className={`cl-live ${c.tv.online ? 'on' : ''}`}>{c.tv.online ? 'Ligada agora: pode mandar a lista' : c.tv.lastSeenAt ? `Visto ${ago(c.tv.lastSeenAt)}` : ''}</span>}</b>
              <Copyable text={c.mac} label="MAC" />
              <button type="button" className="cl-link" onClick={onActivate}>Ativar TV</button>
            </>
          )}
        </section>
        <section className="cl-box">
          <span className="cl-k"><Icon name="server" className="icon--xs" />Lista</span>
          {tv && (tv.provider || tv.username || tv.playlistName) ? (
            <>
              <b className="cl-v">{tv.provider || tv.playlistName || 'Lista própria'}</b>
              {tv.username && <span className="cl-s">Usuário <Copyable text={tv.username} label="Usuário" /></span>}
              {tv.code && <span className="cl-s">Código {tv.code}</span>}
              {tv.activatedAt && <span className="cl-s muted">Ativada em {new Date(tv.activatedAt).toLocaleDateString('pt-BR')}</span>}
              {onMigrate && tv.username && (
                <span className="cl-links">
                  {onMigrate && tv.provider && <button type="button" className="cl-link" onClick={onMigrate}>Migrar DNS</button>}
                </span>
              )}
            </>
          ) : <b className="cl-v muted">{tv ? 'Sem detalhes da lista' : '—'}</b>}
        </section>
        </>}
      </div>
      {many && (
        <TvDrawer name={name} count={many.length} online={onCount} note="mesmo vencimento e valor">
          {many.map((t) => <TvRow key={t.mac} t={t} latest={latest} row={deviceRow ? deviceRow(t) : { buttons: [], items: [] }} />)}
        </TvDrawer>
      )}
      {c.notes && <p className="cl-notes"><Icon name="pencil" className="icon--xs" />{c.notes}</p>}
    </article>
  );
}

/** Gaveta das TVs de um cliente com 2 ou mais: começa fechada, para o cartão não ficar enorme. */
export function TvDrawer({ name, count, online = 0, note = '', children }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className="cl-tvs" aria-label={`TVs de ${name}`}>
      <button type="button" className={`cl-drawer${open ? ' is-open' : ''}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Icon name="tv" className="icon--sm" />
        <span className="cl-drawer-t"><b>{count} TVs deste cliente</b><small>{online ? `${online} ligada${online > 1 ? 's' : ''} agora` : 'Nenhuma ligada agora'}{note && ` · ${note}`}</small></span>
        <span className="cl-drawer-a">{open ? 'Esconder' : 'Ver todas'}</span>
        <Icon name="chevron-down" className="icon--sm cl-drawer-i" />
      </button>
      <div id={id} className="cl-drawer-body" hidden={!open}>{open && children}</div>
    </section>
  );
}

/** Cartão de uma TV: estado, app, lista e os controles dela. `children`: linha extra (ex.: de quem é a ficha). */
export function TvRow({ t, latest, row, children }) {
  const d = t.device;
  const live = d || t.tv;
  const [stText, stTone] = d ? STATUS[d.status] || [d.status, 'muted'] : [];
  return (
    <div className="cl-tv">
      <div className="cl-tv-main">
        <span className="cl-tv-ico"><Icon name={PLATFORM_ICON[(d || t.tv)?.platform] || 'tv'} />{live && <i className={`cl-dot ${live.online ? 'on' : ''}`} />}</span>
        <div className="cl-tv-who">
          <b>{PLATFORM[(d || t.tv)?.platform] || (d || t.tv)?.platform || 'TV'} <span className={`cl-live ${live?.online ? 'on' : ''}`}>{live?.online ? 'Ligada agora' : live?.lastSeenAt ? `Visto ${ago(live.lastSeenAt)}` : d ? 'Nunca conectou' : 'Sem lista'}</span>
            {d && d.status !== 'active' && <Badge tone={stTone}>{stText}</Badge>}</b>
          <span className="cl-tv-meta">
            <Copyable text={t.mac} label="MAC" />
            {(d || t.tv)?.appVersion && <span>App <AppVersion device={d || t.tv} latest={latest} /></span>}
            {d?.provider && <span><Icon name="server" className="icon--xs" />{d.provider}</span>}
            {d?.username && <span>Usuário <Copyable text={d.username} label="Usuário" /></span>}
            {d?.playing && <span>Assistindo: <b>{d.playing}</b></span>}
          </span>
          {children}
        </div>
        <RowActions items={row.items} />
      </div>
      {row.buttons.length > 0 && (
        <div className="cl-actions cl-tv-actions">
          {row.buttons.map((a) => (
            <button key={a.label} type="button" className={`cl-act${a.danger ? ' is-danger' : ''}`} onClick={a.onClick} title={a.title || a.label}><Icon name={a.icon} className="icon--sm" /><span>{a.label}</span></button>
          ))}
        </div>
      )}
    </div>
  );
}

const QUICK = ['Cobrar na TV', 'Enviar mensagem'];
/** Uma TV numa linha só (gaveta dos clientes de um painel). Os dois botões do dia a dia ficam à vista; o resto, no menu, com o que apaga por último. */
export function TvLine({ t, latest, row, children }) {
  const d = t.device;
  const live = d || t.tv;
  const [stText, stTone] = d ? STATUS[d.status] || [d.status, 'muted'] : [];
  const all = [...row.items, ...row.buttons.filter((b) => !QUICK.includes(b.label))];
  return (
    <div className="tvl">
      <span className="tvl-ico"><Icon name={PLATFORM_ICON[live?.platform] || 'tv'} />{live && <i className={`cl-dot ${live.online ? 'on' : ''}`} />}</span>
      <div className="tvl-c">
        <b>{PLATFORM[live?.platform] || live?.platform || 'TV'}{d && d.status !== 'active' && <Badge tone={stTone}>{stText}</Badge>}</b>
        <span className={live?.online ? 'is-on' : ''}>{d?.playing ? `Assistindo ${d.playing}` : live?.online ? 'Ligada agora' : live?.lastSeenAt ? `Visto ${ago(live.lastSeenAt)}` : d ? 'Nunca conectou' : 'Sem lista'}</span>
      </div>
      <div className="tvl-c">
        <Copyable text={t.mac} label="MAC" />
        <span>{live?.appVersion ? <>App <AppVersion device={live} latest={latest} /></> : 'Versão não informada'}{d?.provider && `, ${d.provider}`}</span>
      </div>
      <div className="tvl-c">{children}</div>
      <div className="tvl-act">
        {row.buttons.filter((b) => QUICK.includes(b.label)).map((b) => <button key={b.label} type="button" className="btn small" onClick={b.onClick} title={b.title || b.label}><Icon name={b.icon} className="icon--sm" />{b.label}</button>)}
        <RowActions label="Ações" compact items={[...all.filter((i) => i && !i.danger), ...all.filter((i) => i?.danger)]} />
      </div>
    </div>
  );
}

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
/** (85) 99999-0000, com ou sem o 55 na frente; número de outro formato aparece como foi salvo. */
export const phoneText = (p) => { const m = String(p || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '').match(/^(\d{2})(\d{4,5})(\d{4})$/); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : p; };
const hourMin = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const sameDay = (a, b) => a.toLocaleDateString('pt-BR') === b.toLocaleDateString('pt-BR');

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** Vencimento como frase: [tom, frase, linha de baixo]. */
function dueInfo(c) {
  if (c.isTrial && c.trialEndsAt) {
    const end = new Date(c.trialEndsAt);
    return end > Date.now()
      ? ['info', `Teste até ${hourMin(c.trialEndsAt)}`, sameDay(end, new Date()) ? 'Acaba hoje' : `Acaba em ${day(end.toLocaleDateString('en-CA'))}`]
      : ['warn', 'Teste acabou', `${ago(c.trialEndsAt)}. Chame para fechar`];
  }
  if (!c.dueDate) return ['muted', null, null];
  const d = c.daysLeft; const on = day(c.dueDate);
  if (d < 0) return ['alert', d === -1 ? 'Venceu ontem' : <>Venceu há <b>{-d}</b> dias</>, `Venceu em ${on}`];
  if (d <= 7) return ['warn', d === 0 ? 'Vence hoje' : d === 1 ? 'Vence amanhã' : <>Faltam <b>{d}</b> dias</>, `Vence em ${on}`];
  return ['ok', <>Faltam <b>{d}</b> dias</>, `Vence em ${on}`];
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

/** Foto do WhatsApp; se o link venceu ou não abriu, ficam as iniciais. O WhatsApp não recebe o endereço do painel. */
function Photo({ url }) {
  const [bad, setBad] = useState('');
  return url && bad !== url ? <img src={url} alt="" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(url)} /> : null;
}

/** Um cliente numa linha: quem é, vencimento, valor e TVs. As TVs dele abrem numa gaveta logo abaixo. */
export default function ClientRow({ c, photo = null, latest, selected, onSelect, actions, tvButtons = [], waText = '', onOpen, onRenew, onCharge, onConvert, onEdit, onActivate, onMigrate, onAddDevice, deviceRow }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const [tone, phrase, under] = dueInfo(c);
  const wa = whatsapp(c.phone);
  const name = c.clientId ? c.name : 'TV sem cadastro';
  const many = c.devices?.length > 1 ? c.devices : null;
  const tvs = many || [{ mac: c.mac, device: c.device, tv: c.tv }];
  const isOn = (t) => (t.device || t.tv)?.online;
  const onCount = tvs.filter(isOn).length;
  const one = many ? null : c.device || c.tv;
  const [stText, stTone] = !many && c.device && c.device.status !== 'active' ? STATUS[c.device.status] || [c.device.status, 'muted'] : [];
  const urgent = tone === 'alert' || tone === 'warn';
  const rowOf = (t) => (many ? deviceRow(t) : {
    buttons: c.device ? tvButtons : [{ label: 'Ativar TV', icon: 'plus', onClick: onActivate }],
    items: [onMigrate && { label: 'Migrar de DNS', onClick: onMigrate }].filter(Boolean),
  });
  const since = [c.clientSince && `Cliente desde ${new Date(c.clientSince).toLocaleDateString('pt-BR')}`, c.address].filter(Boolean).join(', ');
  return (
    <article className={`pr tone-${tone}${open ? ' is-open' : ''}${selected ? ' is-sel' : ''}`} aria-label={name}>
      <div className="pr-row">
        <div className="pr-id">
          {c.clientId ? <input type="checkbox" className="cl-check" aria-label={`Marcar ${name}`} checked={selected} onChange={onSelect} /> : <span className="cl-check" />}
          <span className="cl-avatar" aria-hidden="true">{c.clientId ? initials(c.name) : <Icon name="tv" />}<Photo url={photo} />{(many || one) && <i className={`cl-dot ${onCount ? 'on' : ''}`} />}</span>
          <div className="pr-who">
            <div className="pr-name">
              <button type="button" className="cl-name" onClick={onOpen} title="Ver detalhes">{name}</button>
              {c.isTrial && <Badge tone="info">Teste grátis</Badge>}
              {!c.isTrial && c.trialConvertedAt && <Badge tone="ok">Veio do teste</Badge>}
              {stText && <Badge tone={stTone}>{stText}</Badge>}
            </div>
            <div className="cl-contact">{c.phone ? <span>{phoneText(c.phone)}</span> : <Copyable text={c.mac} label="MAC" />}</div>
          </div>
        </div>
        <div className="pr-c pr-due">
          {phrase ? <><span className="pr-n">{phrase}</span><span className="pr-s">{under}</span></>
            : <><span className="pr-s">Sem vencimento</span><button type="button" className="cl-link" onClick={onEdit}>{c.clientId ? 'Definir' : 'Cadastrar cliente'}</button></>}
        </div>
        <div className="pr-c pr-pack">
          {c.priceCents != null ? <><b className="pr-v">{money(c.priceCents)}</b><span className="pr-s">por mês</span></> : <span className="pr-s">Sem valor</span>}
        </div>
        <div className="pr-c pr-tv">
          <button type="button" className="pr-tvs" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
            <Icon name={many ? 'tv' : PLATFORM_ICON[one?.platform] || 'tv'} className="icon--sm" />
            <span><b>{many ? `${many.length} TVs` : c.device ? PLATFORM[c.device.platform] || c.device.platform || '1 TV' : 'TV sem lista'}</b>
              <small className={onCount ? 'is-on' : ''}>{many ? (onCount ? count(onCount, 'ligada', 'ligadas') : 'desligadas') : onCount ? 'ligada' : c.device ? 'desligada' : 'falta ativar'}</small></span>
            <Icon name="chevron-down" className="icon--sm pr-chev" />
          </button>
        </div>
        <div className="pr-act">
          {onConvert ? <button type="button" className="btn small is-soft" onClick={onConvert}><Icon name="user-plus" className="icon--sm" />Virou cliente</button>
            : c.clientId && !c.isTrial ? <button type="button" className={`btn small${urgent ? ' is-soft' : ''}`} onClick={onRenew} title="Soma 1 mês ao vencimento"><Icon name="history" className="icon--sm" />+1 mês</button>
              : <button type="button" className="btn small" onClick={onEdit}><Icon name="user-plus" className="icon--sm" />Cadastrar</button>}
          {wa && <a className="btn small icon-only pr-wa" href={waText ? `${wa}?text=${encodeURIComponent(waText)}` : wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${name}`} title={waText ? 'Abre o WhatsApp com a mensagem de fim de teste' : 'WhatsApp'}><Icon name="message-circle" className="icon--sm" /></a>}
          <RowActions label="Mais" compact items={[
            onCharge && { label: 'Cobrar na TV', onClick: onCharge },
            onAddDevice && { label: 'Ativar mais uma TV', onClick: onAddDevice },
            ...actions,
          ]} />
        </div>
      </div>
      {c.notes && <p className="pr-note"><Icon name="pencil" className="icon--xs" />{c.notes}</p>}
      <section id={id} className="cr-open" aria-label={`TVs de ${name}`} hidden={!open}>
        {open && <>
          <div className="pr-body">{tvs.map((t) => (
            <TvLine key={t.mac} t={t} latest={latest} row={rowOf(t)}>
              {t.device?.username ? <Copyable text={t.device.username} label="Usuário" /> : t.device?.playlistName ? <b>{t.device.playlistName}</b> : null}
              <span>{t.device ? [t.device.code && `Código ${t.device.code}`, t.device.activatedAt && `desde ${new Date(t.device.activatedAt).toLocaleDateString('pt-BR', { dateStyle: 'short' })}`].filter(Boolean).join(' ') || (t.device.username ? 'Usuário da lista' : 'Sem detalhes da lista') : 'Mande a lista para esta TV'}</span>
            </TvLine>
          ))}</div>
          {since && <p className="cr-since">{since}</p>}
        </>}
      </section>
    </article>
  );
}

const QUICK = ['Cobrar na TV', 'Enviar mensagem', 'Ativar TV'];
/** Uma TV numa linha só (gaveta do cliente). Os dois botões do dia a dia ficam à vista; o resto, no menu, com o que apaga por último. */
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

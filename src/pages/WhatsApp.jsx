import { useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { ago, dateTime, day, money } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Field, LoadError, Page, useLoad, useUi } from '../ui.jsx';

const phoneLabel = (p) => {
  const d = String(p || '').replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('55')) return `(${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`;
  if (d.length === 12 && d.startsWith('55')) return `(${d.slice(2, 4)}) ${d.slice(4, 8)}-${d.slice(8)}`;
  return d ? `+${d}` : '—';
};
const wa = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 10 ? `https://wa.me/${d}` : null; };

/** WhatsApp do atendimento automático: conectar o número (QR code), menu do bot, testes gerados e quem pediu atendente. */
export default function WhatsApp() {
  const load = useLoad(() => rp('/whatsapp'));
  const d = load.data;
  const status = d?.bot?.status || 'disconnected';

  return (
    <Page title="WhatsApp" sub="Conecte o seu número e o bot atende sozinho: oferece o menu, gera o teste grátis e chama você quando o cliente pede.">
      <LoadError load={load} />
      {d && !d.configured && <Callout tone="danger" icon="circle-alert">O WhatsApp ainda não foi ativado neste servidor. Fale com o suporte DeltaTV.</Callout>}
      {d?.configured && (
        <div className="wa-grid">
          <Connection status={status} bot={d.bot} onChange={load.reload} />
          <Activity d={d} onChange={load.reload} />
        </div>
      )}
      {d?.configured && d.bot && <Renew d={d} onChange={load.reload} />}
      {d?.configured && <Settings d={d} onSaved={load.reload} />}
    </Page>
  );
}

function Connection({ status, bot, onChange }) {
  const { toast, form } = useUi();
  const [qr, setQr] = useState(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearInterval(timer.current), []);
  const watch = () => {
    clearInterval(timer.current);
    timer.current = setInterval(async () => {
      try {
        const r = await rp('/whatsapp/poll');
        if (r.status === 'connected') { clearInterval(timer.current); setQr(null); toast('WhatsApp conectado!'); onChange(); }
        else if (r.status === 'disconnected') { clearInterval(timer.current); setQr(null); onChange(); }
        else if (r.qr) setQr((old) => ({ ...old, img: r.qr, code: r.pairingCode }));
      } catch { /* tenta de novo no próximo ciclo */ }
    }, 4000);
  };
  const start = async () => {
    setBusy(true);
    try {
      const r = await rp('/whatsapp/connect', { method: 'POST', body: {} });
      if (r.status === 'connected') { toast('WhatsApp já está conectado.'); onChange(); }
      else { setQr({ img: r.qr, code: r.pairingCode }); watch(); }
    } catch (e) { toast(e.message, 'bad'); } finally { setBusy(false); }
  };
  const stop = async () => {
    if (!await form({ title: 'Desconectar WhatsApp', submit: 'Desconectar', danger: true, text: 'O bot para de responder. Para voltar, é só ler o QR code de novo.',
      onSubmit: () => rp('/whatsapp/disconnect', { method: 'POST', body: {} }) })) return;
    onChange();
  };

  return (
    <section className="card wa-conn">
      <div className="card-head"><h2 className="card-title"><Icon name="phone" />Número do atendimento</h2>
        {qr ? <Badge tone="warn">Aguardando leitura</Badge> : status === 'connected' ? <Badge tone="ok">Conectado</Badge> : <Badge>Desconectado</Badge>}</div>
      <div className="wa-conn-body">
        {status === 'connected' && !qr ? (
          <>
            <div className="wa-number"><b>{phoneLabel(bot?.phone)}</b>{bot?.profileName && <span className="muted">{bot.profileName}</span>}</div>
            <p className="muted">{bot?.enabled ? 'O bot está respondendo as mensagens deste número.' : 'O bot está desligado (veja abaixo).'}{bot?.lastEventAt ? ` Última mensagem ${ago(bot.lastEventAt)}.` : ''}</p>
            <div className="btn-row"><button type="button" className="btn ghost danger" onClick={stop}>Desconectar</button></div>
          </>
        ) : qr ? (
          <div className="wa-qr">
            {qr.img ? <img src={qr.img} alt="QR code para conectar o WhatsApp" width="240" height="240" /> : <p className="muted">Gerando QR code…</p>}
            <ol>
              <li>No celular, abra o <b>WhatsApp</b>.</li>
              <li>Toque em <b>Mais opções (⋮)</b> ou <b>Configurações</b> → <b>Aparelhos conectados</b>.</li>
              <li>Toque em <b>Conectar aparelho</b> e aponte a câmera para o QR.</li>
            </ol>
            {qr.code && <p className="muted">Ou use o código de conexão: <b className="mono">{qr.code}</b></p>}
            <button type="button" className="btn ghost" onClick={() => { clearInterval(timer.current); setQr(null); }}>Cancelar</button>
          </div>
        ) : (
          <>
            <p>Use o WhatsApp que os seus clientes já conhecem. Ele continua funcionando no seu celular normalmente.</p>
            <button type="button" className="btn primary" onClick={start} disabled={busy}><Icon name="qr-code" />{busy ? 'Preparando…' : 'Conectar WhatsApp'}</button>
          </>
        )}
        <Callout>O bot só <b>responde</b> quem chama, nunca dispara mensagens em massa. Mesmo assim, use um número com histórico: número novo tem mais risco de bloqueio pelo WhatsApp.</Callout>
      </div>
    </section>
  );
}

function Activity({ d, onChange }) {
  const { run } = useUi();
  const resume = async (c) => { if (await run(() => rp(`/whatsapp/chats/${c.id}/resume`, { method: 'POST', body: {} }), 'O bot voltou a responder essa conversa.')) onChange(); };
  const close = async (c) => { if (await run(() => rp(`/whatsapp/chats/${c.id}/close`, { method: 'POST', body: {} }), 'Atendimento encerrado. O bot mandou a despedida.')) onChange(); };
  return (
    <section className="card wa-act">
      <div className="card-head"><h2 className="card-title"><Icon name="activity" />Atendimento</h2><span className="muted">{d.testsToday} teste{d.testsToday === 1 ? '' : 's'} pelo WhatsApp em 24 h</span></div>
      <div className="wa-act-body">
        <h3>Pediram atendente</h3>
        {!d.waiting.length ? <p className="muted">Ninguém esperando agora.</p> : (
          <ul className="wa-list">
            {d.waiting.map((c) => (
              <li key={c.id}>
                <div><b>{c.name || 'Cliente'}</b><small className="muted">{phoneLabel(c.phone)} · {ago(c.wantsAt)}</small></div>
                <div className="btn-row">{wa(c.phone) && <a className="btn small primary" href={wa(c.phone)} target="_blank" rel="noopener noreferrer">Responder</a>}
                  <button type="button" className="btn small" onClick={() => close(c)} title="Manda a despedida e o bot fica quieto até o cliente mandar menu">Encerrar</button>
                  <button type="button" className="btn small ghost" onClick={() => resume(c)}>Devolver ao bot</button></div>
              </li>
            ))}
          </ul>
        )}
        <h3>Testes pelo WhatsApp</h3>
        {!d.tests.length ? <p className="muted">Nenhum teste ainda.</p> : (
          <ul className="wa-list">
            {d.tests.map((t, i) => (
              <li key={i}>
                <div><b>{phoneLabel(t.phone)}</b><small className="muted">{dateTime(t.createdAt)}{t.username ? ` · usuário ${t.username}` : ''}</small></div>
                {t.status === 'ok' ? <Badge tone="ok">Enviado</Badge> : <span title={t.error || ''}><Badge tone="bad">Falhou</Badge></span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

const PERIODS = [1, 3, 6, 12];
const toCents = (v) => { const n = Number(String(v || '').replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0; };
const fromCents = (c) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');
const RSTATUS = { pending: ['Aguardando pagamento', 'warn'], paid: ['Pago', 'ok'], expired: ['Pagamento vencido', 'muted'], failed: ['Cobrança não saiu', 'bad'], manual: ['Pediu ao atendente', 'info'] };

/** Renovação pelo WhatsApp: preços, Mercado Pago da revenda, lembrete e as renovações recentes. */
function Renew({ d, onChange }) {
  const { toast, run } = useUi();
  const r = d.renew || { settings: {}, renewals: [], month: {} };
  const st = r.settings || {};
  const [f, setF] = useState(() => ({ enabled: !!st.enabled, reminder: !!st.reminder, reminderDays: st.reminderDays || 2,
    prices: Object.fromEntries(PERIODS.map((m) => [m, fromCents(st.prices?.[m])])), token: '',
    provider: st.provider || 'mercadopago', ipHandle: st.ipHandle || '', ipKey: '' }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setPrice = (m) => (e) => setF((x) => ({ ...x, prices: { ...x.prices, [m]: e.target.value.replace(/[^0-9,.]/g, '') } }));
  const save = async (e, extra = {}) => {
    e?.preventDefault?.(); setBusy(true);
    try {
      const body = { enabled: f.enabled, reminder: f.reminder, reminderDays: Number(f.reminderDays) || 2,
        prices: Object.fromEntries(PERIODS.map((m) => [m, toCents(f.prices[m])])), provider: f.provider, ipHandle: f.ipHandle.trim(), ...extra };
      if (f.token.trim() && extra.mpToken === undefined) body.mpToken = f.token.trim();
      if (f.ipKey.trim() && extra.ipKey === undefined) body.ipKey = f.ipKey.trim();
      if (body.enabled && !PERIODS.some((m) => body.prices[m] > 0)) { toast('Coloque o preço de pelo menos um período.', 'bad'); return; }
      const out = await rp('/whatsapp/renew', { method: 'PUT', body });
      toast(out.mpAccount ? `Mercado Pago conectado (${out.mpAccount}). Renovação salva.` : 'Renovação salva.');
      setF((x) => ({ ...x, token: '', ipKey: '' })); onChange();
    } catch (ex) { toast(ex.message, 'bad'); } finally { setBusy(false); }
  };
  const lineDone = async (x) => { if (await run(() => rp(`/whatsapp/renewals/${x.id}/line-done`, { method: 'POST', body: {} }), 'Marcado como renovado no painel.')) onChange(); };

  return (
    <form className="card wa-renew" onSubmit={save}>
      <div className="card-head"><h2 className="card-title"><Icon name="refresh-cw" />Renovação pelo WhatsApp</h2>
        <label className="wa-switch"><input type="checkbox" checked={f.enabled} onChange={set('enabled')} /> Ligada</label></div>
      <div className="wa-renew-body">
        <p className="muted wa-note">O cliente manda <b>5</b> (ou “renovar”), escolhe o período e recebe o pagamento <b>na sua conta</b>: Pix copia e cola do <b>Mercado Pago</b> ou link de pagamento da <b>InfinitePay</b> (Pix ou cartão). Quando o Pix cai, o DeltaTV renova o vencimento sozinho e avisa o cliente.
          A linha no painel IPTV renova sozinha se o gerador do DNS tiver <b>link de renovação</b> (em <a href="#/codigos">DNS e códigos</a>); se não tiver, você recebe o aviso no sino para renovar no painel.</p>
        <div className="wa-renew-grid">
          <div className="wa-col">
            <span className="wa-renew-label">Preços</span>
            <div className="wa-prices">
              {PERIODS.map((m) => (
                <Field key={m} label={m === 1 ? '1 mês' : `${m} meses`}>
                  <input inputMode="decimal" placeholder="sem" value={f.prices[m]} onChange={setPrice(m)} aria-label={`Preço de ${m} mês(es) em reais`} />
                </Field>
              ))}
            </div>
            <small className="muted">Em reais. Período em branco não aparece para o cliente. Sem nenhum preço, vale o valor mensal da ficha do cliente.</small>
            <label className="wa-switch"><input type="checkbox" checked={f.reminder} onChange={set('reminder')} /> Lembrar o cliente antes de vencer</label>
            {f.reminder && (
              <Field label="Quantos dias antes" hint="1 mensagem por vencimento, das 9h às 20h, só para clientes com telefone na ficha.">
                <select value={f.reminderDays} onChange={set('reminderDays')}>{[1, 2, 3, 5, 7].map((n) => <option key={n} value={n}>{n} dia{n > 1 ? 's' : ''} antes</option>)}</select>
              </Field>
            )}
          </div>
          <div className="wa-col">
            <span className="wa-renew-label">Onde o pagamento cai</span>
            <div className="wa-prov" role="radiogroup" aria-label="Onde o pagamento cai">
              {[['mercadopago', 'Mercado Pago', 'Pix copia e cola no chat'], ['infinitepay', 'InfinitePay', 'Link com Pix ou cartão']].map(([v, name, sub]) => (
                <label key={v} className={`wa-prov-opt ${f.provider === v ? 'on' : ''}`}>
                  <input type="radio" name="provider" value={v} checked={f.provider === v} onChange={set('provider')} />
                  <b>{name}</b><small className="muted">{sub}</small>
                </label>
              ))}
            </div>
            {f.provider === 'mercadopago' ? (<>
              {r.hasMpToken
                ? <div className="wa-mp ok"><Icon name="circle-check" /><div><b>Conectado</b><small className="muted">Os Pix das renovações caem na sua conta Mercado Pago.</small></div>
                    <button type="button" className="btn small ghost" disabled={busy} onClick={() => save(null, { mpToken: '' })}>Desconectar</button></div>
                : <div className="wa-mp"><Icon name="circle-alert" /><div><b>Não conectado</b><small className="muted">Sem conta conectada o bot anota o pedido e chama você para passar o Pix.</small></div></div>}
              <Field label={r.hasMpToken ? 'Trocar Access Token' : 'Access Token de produção'} hint="Mercado Pago → Seu negócio → Configurações → Credenciais de produção. Começa com APP_USR-. Fica guardado criptografado.">
                <input type="password" autoComplete="off" placeholder="APP_USR-…" value={f.token} onChange={set('token')} />
              </Field>
            </>) : (<>
              <div className={`wa-mp ${st.provider === 'infinitepay' && st.ipHandle ? 'ok' : ''}`}><Icon name={st.provider === 'infinitepay' && st.ipHandle ? 'circle-check' : 'circle-alert'} />
                <div><b>{st.provider === 'infinitepay' && st.ipHandle ? `Recebendo em $${st.ipHandle}` : 'Ainda não salvo'}</b>
                  <small className="muted">O cliente recebe um link da InfinitePay e paga com Pix ou cartão. Quando o pagamento cai, o DeltaTV confere na InfinitePay e renova.</small></div></div>
              <Field label="Sua InfiniteTag" hint="O seu nome de usuário no app InfinitePay (sem o $).">
                <input autoComplete="off" placeholder="minhaloja" value={f.ipHandle} onChange={set('ipHandle')} />
              </Field>
              <Field label={r.hasIpKey ? 'Trocar API Key (opcional)' : 'API Key do Checkout (opcional)'} hint="Com a API Key o link aceita um pagamento só e vence em 24 h. Começa com inchk_. Fica guardada criptografada.">
                <input type="password" autoComplete="off" placeholder="inchk_…" value={f.ipKey} onChange={set('ipKey')} />
              </Field>
              {r.hasIpKey && <button type="button" className="link-btn" disabled={busy} onClick={() => save(null, { ipKey: '' })}>Remover a API Key</button>}
              <Callout icon="info">No app da InfinitePay, em <b>Checkout → Configurações</b>, ligue <b>“Habilitar checkout integrado”</b>. Sem isso a InfinitePay recusa o link.</Callout>
            </>)}
            <div className="wa-renew-stats">
              <div><b>{r.month?.paid || 0}</b><small className="muted">renovações pagas no mês</small></div>
              <div><b>{money(r.month?.cents || 0)}</b><small className="muted">recebido pelo bot</small></div>
              <div className={r.month?.lineTodo ? 'warn' : ''}><b>{r.month?.lineTodo || 0}</b><small className="muted">linhas para renovar no painel</small></div>
            </div>
          </div>
        </div>
        <h3 className="wa-renew-h">Últimas renovações</h3>
        {!r.renewals.length ? <p className="muted">Nenhuma renovação pelo WhatsApp ainda.</p> : (
          <ul className="wa-list">
            {r.renewals.map((x) => {
              const [label, tone] = RSTATUS[x.status] || [x.status, 'muted'];
              return (
                <li key={x.id}>
                  <div><b>{x.clientName || phoneLabel(x.phone)}</b>
                    <small className="muted">{x.months === 1 ? '1 mês' : `${x.months} meses`} · {money(x.amountCents)} · {dateTime(x.createdAt)}{x.renewedUntil ? ` · até ${day(x.renewedUntil)}` : ''}</small>
                    {x.status === 'paid' && x.lineStatus !== 'renewed' && <small className="wa-line-todo">Renove a linha no painel IPTV{x.lineError ? ` (${x.lineError})` : ''}</small>}</div>
                  <div className="btn-row">
                    {x.provider === 'infinitepay' && <Badge tone="muted">InfinitePay</Badge>}
                    <Badge tone={tone}>{label}</Badge>
                    {x.status === 'paid' && (x.lineStatus === 'renewed' ? <Badge tone="ok">Linha renovada</Badge>
                      : <button type="button" className="btn small" onClick={() => lineDone(x)}>Já renovei no painel</button>)}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="drawer-foot" style={{ justifyContent: 'flex-end', padding: '0 20px 20px' }}>
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar renovação'}</button>
      </div>
    </form>
  );
}

function Settings({ d, onSaved }) {
  const { toast } = useUi();
  const s = d.bot?.settings || d.defaults;
  const [f, setF] = useState({ enabled: d.bot?.enabled ?? true, welcome: s.welcome, menu: s.menu, install: s.install, trial: s.trial, attendant: s.attendant,
    close: s.close ?? d.defaults.close, thanks: s.thanks ?? d.defaults.thanks, trialFail: s.trialFail ?? d.defaults.trialFail,
    pauseHours: s.pauseHours ?? 12, closedHours: s.closedHours ?? 24, trialProviderId: s.trialProviderId || '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const gens = d.generators.filter((g) => g.enabled);
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const body = { ...f, pauseHours: Number(f.pauseHours) || 12, closedHours: Number(f.closedHours) || 24, trialProviderId: f.trialProviderId || null };
      for (const k of ['welcome', 'menu', 'install', 'trial', 'attendant', 'close', 'thanks', 'trialFail']) if (body[k] === d.defaults[k]) body[k] = null; // igual ao padrão: segue o padrão
      await rp('/whatsapp/settings', { method: 'PUT', body });
      toast('Bot salvo.'); onSaved();
    } catch (ex) { toast(ex.message, 'bad'); } finally { setBusy(false); }
  };
  const reset = (k) => setF((x) => ({ ...x, [k]: d.defaults[k] }));

  return (
    <form className="card wa-settings" onSubmit={save}>
      <div className="card-head"><h2 className="card-title"><Icon name="sliders-horizontal" />O que o bot responde</h2>
        <label className="wa-switch"><input type="checkbox" checked={f.enabled} onChange={set('enabled')} /> Bot ligado</label></div>
      <div className="wa-settings-body">
        {!gens.length && <Callout tone="danger" icon="circle-alert">Para a opção <b>1 – Teste grátis</b> funcionar, configure o gerador de teste em <a href="#/codigos">DNS e códigos</a>.</Callout>}
        <div className="wa-two">
          <div className="wa-col">
            <Txt label="Boas-vindas" hint="{nome} = primeiro nome do cliente · {revenda} = nome da sua revenda" value={f.welcome} onChange={set('welcome')} onReset={() => reset('welcome')} rows={2} />
            <Txt label="Menu" hint="Mantenha as opções 1 a 4 (e a 5, se a renovação estiver ligada): são elas que o bot entende. No menu padrão a opção 5 aparece sozinha." value={f.menu} onChange={set('menu')} onReset={() => reset('menu')} rows={6} />
            <Txt label="Opção 2 – Como instalar" value={f.install} onChange={set('install')} onReset={() => reset('install')} rows={6} />
          </div>
          <div className="wa-col">
            {gens.length > 0 && (
              <Field label="Opção 1 – Teste grátis: de qual DNS?">
                <select value={f.trialProviderId} onChange={set('trialProviderId')}>
                  <option value="">Automático ({gens[0].name})</option>
                  {gens.map((g) => <option key={g.providerId} value={g.providerId}>{g.name} — {g.hours} h</option>)}
                </select>
              </Field>
            )}
            <Txt label="Mensagem do teste" hint="{codigo} {usuario} {senha} {horas} {fim}" value={f.trial} onChange={set('trial')} onReset={() => reset('trial')} rows={8} />
            <Txt label="Quando o painel não libera o teste" hint="O cliente não vê o motivo técnico: o bot passa a conversa para você e avisa no sino." value={f.trialFail} onChange={set('trialFail')} onReset={() => reset('trialFail')} rows={2} />
            <Txt label="Opção 3 – Falar com atendente" value={f.attendant} onChange={set('attendant')} onReset={() => reset('attendant')} rows={3} />
            <Txt label="Opção 4 – Encerrar atendimento" value={f.close} onChange={set('close')} onReset={() => reset('close')} rows={3} />
            <Txt label="Quando o cliente agradece (obrigado, ok, 👍)" hint="O bot responde uma vez e encerra, sem mandar o menu de novo." value={f.thanks} onChange={set('thanks')} onReset={() => reset('thanks')} rows={2} />
            <div className="wa-nums">
              <Field label="Depois de encerrar, o bot fica quieto por (horas)"><input type="number" min="1" max="168" value={f.closedHours} onChange={set('closedHours')} /></Field>
              <Field label="Quando você ou o atendente responde, o bot fica quieto por (horas)"><input type="number" min="1" max="72" value={f.pauseHours} onChange={set('pauseHours')} /></Field>
            </div>
            <p className="muted wa-note">Nos dois casos o cliente volta ao bot mandando <b>menu</b>. Mensagens que o bot não entende recebem o menu no máximo 1 vez a cada 10 minutos.</p>
          </div>
        </div>
        <Preview f={f} />
      </div>
      <div className="drawer-foot" style={{ justifyContent: 'flex-end', padding: '0 20px 20px' }}>
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  );
}

const Txt = ({ label, hint, value, onChange, onReset, rows }) => (
  <label className="field wa-txt">
    <span className="wa-txt-head">{label}<button type="button" className="link-btn" onClick={onReset}>Padrão</button></span>
    <textarea rows={rows} value={value} onChange={onChange} maxLength={1500} />
    {hint && <small>{hint}</small>}
  </label>
);

/** Prévia da conversa como o cliente vê no WhatsApp (negrito com *texto*). */
function Preview({ f }) {
  const bold = (t) => String(t).split(/(\*[^*\n]+\*)/g).map((p, i) => (p.startsWith('*') && p.endsWith('*') && p.length > 2 ? <b key={i}>{p.slice(1, -1)}</b> : p));
  const welcome = f.welcome.replace('{nome}', ', Marcos').replace('{revenda}', 'sua revenda');
  const trial = f.trial.replace('{codigo}', '123456').replace('{usuario}', '84512').replace('{senha}', 'x7k2p9').replace('{horas}', '4').replace('{fim}', '20/12 às 22:00');
  return (
    <div className="wa-preview" aria-label="Prévia da conversa">
      <span className="wa-preview-title">Prévia</span>
      <div className="wa-bubble in">oi, quero testar</div>
      <div className="wa-bubble out">{bold(`${welcome}\n\n${f.menu}`)}</div>
      <div className="wa-bubble in">1</div>
      <div className="wa-bubble out">{bold(trial)}</div>
    </div>
  );
}

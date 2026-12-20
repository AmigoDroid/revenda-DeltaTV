import { useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { ago, dateTime } from '../format.js';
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
            <Txt label="Menu" hint="Mantenha as opções 1 a 4: são elas que o bot entende." value={f.menu} onChange={set('menu')} onReset={() => reset('menu')} rows={6} />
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

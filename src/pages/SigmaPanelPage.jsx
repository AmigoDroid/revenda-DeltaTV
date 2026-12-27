import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { rp } from '../api.js';
import { useFeature } from '../features.jsx';
import { Icon } from '../icons.jsx';
import { connectDirect, drainPaid, forgetDirect, savedLink, startDirect } from '../sigma-direct.js';
import { operate, sigmaAsk } from '../sigma-panel.js';
import { Callout, Card, Empty, Field, LoadError, Page, useLoad, useUi } from '../ui.jsx';
import PanelClients from './PanelClients.jsx';
import PanelIcon from './PanelIcon.jsx';
import { Access, History } from './SigmaBrowser.jsx';
import { PaidQueue } from './SigmaPanels.jsx';

const AT = '/panels/navegador';

/** O acesso já está salvo no painel, então é um toque. Uma tentativa por clique; código e verificação aparecem se o Sigma pedir. */
function Enter({ panel, queue, again, onDone }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [ask, setAsk] = useState(false); const [code, setCode] = useState(''); const capBox = useRef(null);
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const a = await rp(`/panels/integracao-sigma/paineis/${panel.id}/acesso`, { method: 'POST' });
      await connectDirect({ address: a.url, username: a.username, password: a.password, code: ask ? code : '', panelId: panel.id }, () => rp(`${AT}/codigo`, { method: 'POST' }), capBox.current);
      await onDone();
    } catch (ex) { setError(ex.message); if (ex.code2fa) setAsk(true); setBusy(false); }
  };
  return (
    <Card icon="monitor" title={again ? 'Entrar no Sigma de novo' : 'Entrar no Sigma'}>
      <form className="sb-form" onSubmit={go} autoComplete="off">
        <p>{panel.host} · <b className="mono">{panel.username}</b></p>
        {queue > 0 && <Callout icon="hourglass">{queue === 1 ? 'Há 1 cliente que pagou esperando' : `Há ${queue} clientes que pagaram esperando`} a renovação. Ao entrar, {queue === 1 ? 'ele é renovado' : 'eles são renovados'}.</Callout>}
        {ask && <Field label="Código em duas etapas" icon="shield-check"><input value={code} onChange={(e) => setCode(e.target.value)} required inputMode="numeric" autoComplete="one-time-code" maxLength={12} /></Field>}
        <div ref={capBox} className="sb-cap" aria-live="polite" />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="btn-row"><button className="btn primary" disabled={busy}>{busy ? 'Entrando…' : queue > 0 ? 'Entrar e renovar quem pagou' : 'Entrar'}</button></div>
        <p className="muted">Usa a internet deste navegador. A sessão dura enquanto o Revenda Pro estiver aberto.</p>
      </form>
    </Card>
  );
}

/** Um painel Sigma cadastrado, na mesma tela dos outros painéis (PanelClients.jsx). Quem fala com o Sigma é esta página. */
export default function SigmaPanelPage({ id, me }) {
  const on = useFeature('integracao-sigma'); const { run, form, toast } = useUi();
  const load = useLoad(async () => { if (!on) return null; const [reg, nav] = await Promise.all([rp('/panels/integracao-sigma'), rp(AT)]); return { panel: reg.panels.find((p) => p.id === id) || null, paid: reg.renovacoes.filter((r) => r.panelId === id), nav }; }, [on, id], { live: false });
  const dnsLoad = useLoad(() => rp('/providers'), [], { live: false });
  const [link, setLink] = useState(savedLink); const [busy, setBusy] = useState(false);
  const { reload } = load;
  useEffect(() => { startDirect(); const up = () => { setLink(savedLink()); reload(); }; const t = setInterval(() => { if (!document.hidden) reload(); }, 5000);
    window.addEventListener('sigma-direct', up); window.addEventListener('sigma-paid', reload);
    return () => { clearInterval(t); window.removeEventListener('sigma-direct', up); window.removeEventListener('sigma-paid', reload); }; }, [reload]);
  const ask = useMemo(() => sigmaAsk(id), [id]);
  const reg = load.data?.panel; const paid = load.data?.paid || []; const queue = paid.filter((r) => r.status === 'fila').length; const pending = paid.filter((r) => r.status !== 'renovado');
  const mine = link?.panelId === id ? link : null; const inside = !!mine?.token;
  const urls = useMemo(() => new Map((dnsLoad.data?.data || []).map((p) => [p.id, p.baseUrl])), [dnsLoad.data]);
  const panel = reg && { id, name: reg.name, type: 'sigma', label: 'Sigma', ask, dns: reg.dns.map((d) => ({ ...d, baseUrl: urls.get(d.id) || '' })) };
  const since = load.data?.nav?.browser?.pairedAt || ''; const ops = inside ? (load.data?.nav?.operations || []).filter((o) => o.createdAt >= since) : []; // nada do painel que estava ligado antes
  const trial = ops.find((o) => o.kind === 'teste' && o.hasResult);

  const renewPaid = useCallback(async () => {
    setBusy(true); const r = await run(() => drainPaid()); setBusy(false); reload();
    if (r) toast(r.bad ? `${r.done} renovado(s). ${r.reason}` : r.done ? (r.done === 1 ? '1 cliente renovado.' : `${r.done} clientes renovados.`) : 'Ninguém pago esperando.', r.bad ? 'bad' : 'ok');
  }, [reload, run, toast]);
  const entered = async () => { setLink(savedLink()); await reload(); if (queue > 0) await renewPaid(); };
  const newTrial = async () => {
    setBusy(true); const tests = await run(async () => (await operate({ kind: 'testes', confirm: undefined })).tests); setBusy(false); if (!tests?.length) return;
    if (await form({ title: 'Criar um teste', submit: 'Criar teste', text: 'O Sigma escolhe o usuário, a senha e a duração. O acesso aparece aqui quando estiver conferido.',
      fields: [{ name: 'packageId', label: 'Teste', value: tests[0].id, options: tests.map((t) => [t.id, `${t.name}${t.server ? ` · ${t.server}` : ''}`]) }],
      onSubmit: (v) => operate({ kind: 'teste', packageId: v.packageId, label: tests.find((t) => t.id === v.packageId).name.slice(0, 128) }) })) { toast('Teste criado.'); reload(); window.dispatchEvent(new Event('sigma-paid')); }
  };
  const leave = async () => {
    if (await form({ title: 'Sair do Sigma?', submit: 'Sim, sair', cancel: 'Não', fields: [], text: 'A sessão termina neste navegador. O painel continua cadastrado e nada muda nos clientes, mas quem pagar só é renovado quando você entrar de novo.', onSubmit: () => rp(AT, { method: 'DELETE' }) })) { forgetDirect(); setLink(null); reload(); }
  };

  return (
    <Page title={reg ? <span className="pi-title"><PanelIcon type="sigma" size={40} host={reg.host} />{reg.name}</span> : 'Sigma'} sub={reg ? `Clientes do painel ${reg.host}, lidos na hora.` : 'Clientes do seu Sigma.'}
      actions={<>{inside && <button type="button" className="btn ghost" onClick={leave}>Sair do Sigma</button>}<a className="btn" href="#/paineis"><Icon name="settings" />Painéis</a></>}>
      {(load.error || dnsLoad.error) && <LoadError load={load.error ? load : dnsLoad} />}
      {load.data && !reg && <Empty icon="monitor" title="Painel não encontrado" text="Ele pode ter sido removido. Volte para Painéis." />}
      {!on && <Empty icon="lock" title="Ainda não liberado para a sua conta" text="Esta novidade está em teste com algumas contas." />}
      {reg && !inside && <Enter panel={reg} queue={queue} again={!!mine} onDone={entered} />}
      {reg && !reg.dns.length && <Callout icon="info">Este painel ainda não tem DNS. Em <a href="#/paineis"><b>Painéis</b></a>, toque em “Ligar DNS a este Sigma” para ver as TVs de cada cliente e renovar quem pagar.</Callout>}
      {pending.length > 0 && <Card icon="wallet" title="Renovações pagas" extra={inside && queue > 0 && <button type="button" className="btn small primary" disabled={busy} onClick={renewPaid}><Icon name="refresh-cw" className="icon--sm" />Renovar pagos agora</button>}><div className="card-body"><PaidQueue rows={pending} /></div></Card>}
      {inside && trial && <Access key={trial.id} op={trial} />}
      {inside && panel && <PanelClients key={mine.link} panel={panel} me={me}
        actions={<button type="button" className="btn" disabled={busy} onClick={newTrial}><Icon name="zap" />Novo teste</button>}
        history={<div className="stack">{paid.some((r) => r.status === 'renovado') && <Card icon="wallet" title="Pagos já renovados"><div className="card-body"><PaidQueue rows={paid.filter((r) => r.status === 'renovado')} /></div></Card>}<Card icon="history" title="Pedidos ao Sigma"><div className="card-body"><History ops={ops} /></div></Card></div>} />}
    </Page>
  );
}

import { useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { ago, dateTime, day, money } from '../format.js';
import { useFeature } from '../features.jsx';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Field, LoadError, Page, useLoad, useUi } from '../ui.jsx';
import TvLinks from './TvLinks.jsx';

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
  const photos = useFeature('fotos-whatsapp');

  return (
    <Page title="WhatsApp" sub="Conecte o seu número e o bot atende sozinho: oferece o menu, gera o teste grátis e chama você quando o cliente pede.">
      <LoadError load={load} />
      {d && !d.configured && <Callout tone="danger" icon="circle-alert">O WhatsApp ainda não foi ativado neste servidor. Fale com o suporte DeltaTV.</Callout>}
      {d?.configured && d.bot && d.bot.enabled === false && (
        <Callout tone="danger" icon="circle-alert"><b>O bot está desligado:</b> ele não responde nenhum cliente. Para ligar, marque <b>“Bot ligado”</b> em Mensagens do bot (vale na hora).</Callout>
      )}
      {d?.configured && d.bot && d.bot.enabled !== false && d.bot.status !== 'connected' && (
        <Callout tone="danger" icon="circle-alert"><b>O WhatsApp está desconectado:</b> o bot só responde com o número conectado. Leia o QR code de novo em “Número do atendimento”.</Callout>
      )}
      {d?.configured && (
        <div className="wa-grid">
          <Connection status={status} bot={d.bot} onChange={load.reload} />
          <Activity d={d} onChange={load.reload} />
        </div>
      )}
      {d?.configured && photos && <Photos d={d} onSaved={load.reload} />}
      {d?.configured && <TvLinks />}
      {d?.configured && <Renew d={d} onChange={load.reload} />}
      {d?.configured && <Settings d={d} onSaved={load.reload} />}
    </Page>
  );
}

/** Em que pé estão as fotos, em uma frase. */
function photosNow(s) {
  if (!(s.found + s.none + s.failed + s.waiting)) return <>Nenhum cliente consultado ainda. A busca começa sozinha em alguns minutos, ou na hora se você abrir <a href="#/clientes">Clientes e TVs</a>.</>;
  const left = s.waiting ? ` Faltam consultar: ${s.waiting}.` : '';
  const more = s.paused ? ' O WhatsApp parou de responder. Tentamos de novo em até 10 minutos.'
    : !left ? '' : s.dayLimit ? `${left} Por hoje chega, para proteger o seu número. Continua amanhã.` : `${left} Vai aos poucos e pode levar alguns dias.`;
  return <><b>Resultado até agora:</b> {s.found} com foto, {s.none} sem foto ou com a foto escondida, {s.failed} sem resposta.{more}</>;
}

/** Liga e desliga as fotos de perfil em Clientes e TVs. Vale na hora; já vem ligado. */
function Photos({ d, onSaved }) {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  const on = Boolean(d.bot?.settings?.photos);
  const live = on && d.bot?.status === 'connected' && d.bot.photoStats;
  const refresh = async () => {
    setBusy(true);
    try { await rp('/whatsapp/photos/refresh', { method: 'POST' }); toast('Certo. As fotos vão ser atualizadas aos poucos, para proteger o seu número.'); onSaved(); }
    catch (ex) { toast(ex.message, 'bad'); }
    finally { setBusy(false); }
  };
  const toggle = async () => {
    setBusy(true);
    try { await rp('/whatsapp/settings', { method: 'PUT', body: { photos: !on } }); toast(on ? 'Fotos desligadas.' : 'Fotos ligadas.'); onSaved(); }
    catch (ex) { toast(ex.message, 'bad'); }
    finally { setBusy(false); }
  };
  return (
    <section className="card wa-photos">
      <div>
        <h2>Fotos dos clientes</h2>
        <p>Mostra a foto de perfil do WhatsApp ao lado do nome em <a href="#/clientes">Clientes e TVs</a>. Se o cliente trocar a foto, ela muda aqui quando ele mandar mensagem. Quem escondeu a foto ou não tem uma continua com as iniciais.</p>
        <p>Guardamos só o link, nunca a foto. O seu número consulta cada cliente uma vez só, aos poucos. Mesmo assim, consultas automáticas podem aumentar o risco de bloqueio do número. Se preferir, desligue.</p>
        {on && d.bot?.status !== 'connected' && <p className="wa-photos-off">Conecte o número acima para as fotos aparecerem.</p>}
        {live && <p className="wa-photos-now">{photosNow(live)}</p>}
        {live && <div className="wa-photos-do"><button type="button" className="btn" disabled={busy || Boolean(live.nextRefreshAt)} onClick={refresh}><Icon name="refresh-cw" /> Atualizar fotos</button>
          <span>{live.nextRefreshAt ? `Você pode atualizar de novo em ${day(live.nextRefreshAt)}.` : 'Confere de novo a foto de todos, aos poucos. Dá para usar uma vez por semana.'}</span></div>}
      </div>
      <label className="wa-switch"><input type="checkbox" checked={on} disabled={busy} onChange={toggle} /> {on ? 'Ligadas' : 'Desligadas'}</label>
    </section>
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
            <p className="muted">{bot?.enabled ? 'O bot está respondendo as mensagens deste número.' : 'O bot está desligado (veja abaixo).'}{bot?.lastMessageAt ? ` Última mensagem de cliente: ${ago(bot.lastMessageAt)}.` : ' Nenhuma mensagem de cliente recebida ainda.'}</p>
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
                  <button type="button" className="btn small" onClick={() => close(c)} title="Manda a despedida. O bot volta a atender quando o cliente escolher uma opção ou mandar menu">Encerrar</button>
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
                <div><b>{t.name || phoneLabel(t.phone)}</b><small className="muted">{t.name ? `${phoneLabel(t.phone)} · ` : ''}{dateTime(t.createdAt)}{t.username ? ` · usuário ${t.username}` : ''}</small></div>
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

/** Renovação pelo WhatsApp: preços, lembrete e as renovações recentes. */
function Renew({ d, onChange }) {
  const { toast, run } = useUi();
  const r = d.renew || { settings: {}, renewals: [], month: {} };
  const st = r.settings || {};
  const [f, setF] = useState(() => ({ enabled: !!st.enabled, reminder: !!st.reminder, reminderDays: st.reminderDays || 2,
    prices: Object.fromEntries(PERIODS.map((m) => [m, fromCents(st.prices?.[m])])) }));
  // A conta é escolhida em Recebimentos; aqui só aparece qual é.
  const account = st.provider === 'infinitepay' ? (st.ipHandle ? `InfinitePay: $${st.ipHandle}` : '') : r.hasMpToken ? 'Mercado Pago conectado' : '';
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setPrice = (m) => (e) => setF((x) => ({ ...x, prices: { ...x.prices, [m]: e.target.value.replace(/[^0-9,.]/g, '') } }));
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const body = { enabled: f.enabled, reminder: f.reminder, reminderDays: Number(f.reminderDays) || 2,
        prices: Object.fromEntries(PERIODS.map((m) => [m, toCents(f.prices[m])])) };
      if (body.enabled && !PERIODS.some((m) => body.prices[m] > 0)) { toast('Coloque o preço de pelo menos um período.', 'bad'); return; }
      await rp('/whatsapp/renew', { method: 'PUT', body });
      toast('Renovação salva.'); onChange();
    } catch (ex) { toast(ex.message, 'bad'); } finally { setBusy(false); }
  };
  const lineRetry = async (x) => {
    setBusy(true);
    try { const r = await rp(`/whatsapp/renewals/${x.id}/line-retry`, { method: 'POST', body: {} }); toast(r.message, r.status === 'renewed' ? undefined : 'bad'); }
    catch (ex) { toast(ex.status === 0 ? 'O painel demorou. Confira no painel IPTV se renovou antes de tentar de novo.' : ex.message, 'bad'); }
    finally { setBusy(false); onChange(); }
  };
  const lineDone = async (x) => { if (await run(() => rp(`/whatsapp/renewals/${x.id}/line-done`, { method: 'POST', body: {} }), 'Marcado como renovado no painel.')) onChange(); };

  return (
    <form className="card wa-renew" onSubmit={save}>
      <div className="card-head"><h2 className="card-title"><Icon name="refresh-cw" />Renovação pelo WhatsApp</h2>
        <label className="wa-switch"><input type="checkbox" checked={f.enabled} onChange={set('enabled')} /> Ligada</label></div>
      <div className="wa-renew-body">
        {d.appRenew?.enabled && <Callout icon="tv">Sua rede tem a <b>renovação pelo app</b>: perto do vencimento, a TV do cliente pergunta “Deseja renovar seu pacote hoje?”, mostra primeiro o valor do cadastro dele e depois os períodos desta tabela, e ele paga com o QR na tela, direto na sua conta. Basta ter uma conta conectada em <a href="#/recebimentos">Recebimentos</a>. Funciona mesmo com o WhatsApp desconectado.</Callout>}
        {d.bot?.status !== 'connected' && <Callout icon="info">Você já pode deixar os preços prontos. A renovação começa a funcionar quando o número do WhatsApp estiver conectado.</Callout>}
        <p className="muted wa-note">O cliente manda <b>5</b> (ou “renovar”, “assinar”), escolhe o período e recebe o pagamento <b>na sua conta</b>: Pix copia e cola do <b>Mercado Pago</b> ou link de pagamento da <b>InfinitePay</b> (Pix ou cartão). Quando o Pix cai, o DeltaTV renova o vencimento sozinho e avisa o cliente.
          A linha no painel IPTV renova sozinha se o DNS estiver num <b>painel</b> (em <a href="#/paineis">Painéis</a>); se não tiver, você recebe o aviso no sino para renovar no painel.<br /><b>Quem está em teste também paga:</b> o cliente manda <b>5</b> (ou assina pela TV) e continua com o mesmo usuário. Se o painel não conseguir oficializar o teste, o bot não cobra e chama você.</p>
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
            <div className={`wa-mp ${account ? 'ok' : ''}`}><Icon name={account ? 'circle-check' : 'circle-alert'} />
              <div><b>{account || 'Nenhuma conta conectada'}</b>
                <small className="muted">{account ? 'É a conta que está em Recebimentos.' : 'Sem conta conectada o bot anota o pedido e chama você para passar o pagamento.'}</small></div>
              <a className={`btn small ${account ? 'ghost' : 'primary'}`} href="#/recebimentos">{account ? 'Trocar' : 'Conectar'}</a></div>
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
                    {x.status === 'paid' && x.lineStatus === 'queued' && <small className="muted">{x.lineError || 'Na fila do Sigma'}</small>}
                    {x.status === 'paid' && !['renewed', 'queued'].includes(x.lineStatus) && <small className="wa-line-todo">Renove a linha no painel IPTV{x.lineError ? ` (${x.lineError})` : ''}</small>}</div>
                  <div className="btn-row">
                    {x.provider === 'infinitepay' && <Badge tone="muted">InfinitePay</Badge>}
                    <Badge tone={tone}>{label}</Badge>
                    {x.status === 'paid' && (x.lineStatus === 'renewed' ? <Badge tone="ok">Linha renovada</Badge>
                      : x.lineStatus === 'queued' ? <><Badge tone="info">Na fila do Sigma</Badge><button type="button" className="btn small ghost" onClick={() => lineDone(x)} disabled={busy}>Já renovei no painel</button></>
                      : <><button type="button" className="btn small" onClick={() => lineRetry(x)} disabled={busy} title="Confere no servidor antes: se já renovou, não gasta crédito">Tentar de novo</button><button type="button" className="btn small ghost" onClick={() => lineDone(x)} disabled={busy}>Já renovei no painel</button></>)}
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

/* ------------------------------------------------------------------ mensagens do bot */

const VARS = {
  nome: ['primeiro nome', ', Marcos'], revenda: ['nome da revenda', 'Neey Imports'],
  codigo: ['código de parceiro', '123456'], usuario: ['usuário do teste', '84512937'], senha: ['senha do teste', 'x7k2p9'],
  horas: ['duração do teste', '4'], fim: ['quando o teste acaba', '20/12 às 22:00'],
  assinatura: ['nome do cliente', 'Ivo Silva'], tv: ['final do MAC da TV', '34:01'], situacao: ['vence/venceu em…', 'vence em *23/12/2026*'],
  planos: ['lista de períodos e preços', '1️⃣ 1 mês — *R$ 35,00*\n2️⃣ 3 meses — *R$ 99,00*'],
  periodo: ['período escolhido', '3 meses'], valor: ['valor a pagar', 'R$ 99,00'], vencimento: ['data de vencimento', '23/03/2027'],
};
const STEPS = [
  { group: 'Início', key: 'welcome', label: 'Boas-vindas', when: 'Primeira mensagem do dia de cada cliente, antes do menu.', vars: ['nome', 'revenda'], rows: 3,
    chat: [['in', 'oi, boa noite'], ['out', '@welcome\n\n@menu']] },
  { group: 'Início', key: 'menu', label: 'Menu', when: 'Mostrado depois das boas-vindas e quando o cliente manda “menu”. O bot entende os números 1 a 5.', vars: [], rows: 7, needNums: ['1', '2', '3', '4'],
    chat: [['in', 'menu'], ['out', '@menu']] },
  { group: 'Teste grátis', key: 'trial', label: 'Teste pronto', when: 'Opção 1: quando o painel IPTV libera o teste.', vars: ['codigo', 'usuario', 'senha', 'horas', 'fim'], required: ['codigo', 'usuario', 'senha'], rows: 9,
    chat: [['in', '1'], ['out', '⏳ Gerando seu teste, só um instante…'], ['out', '@trial']] },
  { group: 'Teste grátis', key: 'trialFail', label: 'Teste não saiu', when: 'Quando o painel IPTV recusa o teste. O bot passa a conversa para você e avisa no sino.', vars: [], rows: 3,
    chat: [['in', '1'], ['out', '⏳ Gerando seu teste, só um instante…'], ['out', '@trialFail']] },
  { group: 'Ativar na TV', key: 'install', label: 'Ativar canais na TV', when: 'Opção 2, ou quando o cliente fala em instalar ou ativar. O seu texto vem antes da lista de aparelhos; o passo a passo de cada TV e o link para ativar vão sozinhos.', vars: [], rows: 4,
    chat: [['in', '2'], ['out', '@install\n\n*Qual é o seu aparelho?* Mande só o número:\n\n1️⃣ TV Box, Android TV ou Google TV\n2️⃣ Fire TV Stick\n3️⃣ TV Samsung\n4️⃣ TV LG\n5️⃣ TV Roku\n…'], ['in', '5'],
      ['out', '📺 *TV Roku: passo a passo*\n\n*1.* Na TV, aperte o botão da *casinha*…'], ['out', '👇 *Último passo:* com o DeltaTV aberto na TV, toque neste link aqui no celular e *aponte a câmera para o QR Code* (ou digite o MAC):\n\nhttps://ativar.deltatv.com.br/…', 'link']] },
  { group: 'Atendimento', key: 'attendant', label: 'Chamou atendente', when: 'Opção 3: o bot fica quieto na conversa e chama você no sino.', vars: [], rows: 3,
    chat: [['in', '3'], ['out', '@attendant']] },
  { group: 'Atendimento', key: 'close', label: 'Encerrar', when: 'Opção 4 ou quando você clica em Encerrar no painel.', vars: [], rows: 3,
    chat: [['in', '4'], ['out', '@close']] },
  { group: 'Atendimento', key: 'thanks', label: 'Agradecimento', when: 'Quando o cliente agradece (obrigado, ok, 👍). O bot responde uma vez e encerra.', vars: [], rows: 2,
    chat: [['in', 'obrigado!'], ['out', '@thanks']] },
  { group: 'Renovação', key: 'renewPlans', label: 'Escolher o período', when: 'Opção 5: o bot achou a assinatura e mostra os períodos com preço.', vars: ['assinatura', 'tv', 'situacao', 'planos'], required: ['planos'], rows: 6,
    chat: [['in', '5'], ['out', '@renewPlans']] },
  { group: 'Renovação', key: 'renewPix', label: 'Pix (Mercado Pago)', when: 'Depois de escolher o período. Em seguida vai o código Pix copia e cola.', vars: ['periodo', 'valor'], rows: 6,
    chat: [['in', '2'], ['out', '@renewPix'], ['out', '00020126580014br.gov.bcb.pix0136…', 'mono']] },
  { group: 'Renovação', key: 'renewLink', label: 'Link (InfinitePay)', when: 'Depois de escolher o período. Em seguida vai o link de pagamento.', vars: ['periodo', 'valor'], rows: 6,
    chat: [['in', '2'], ['out', '@renewLink'], ['out', 'https://checkout.infinitepay.io/sualoja/…', 'link']] },
  { group: 'Renovação', key: 'renewPaid', label: 'Pagamento recebido', when: 'Quando o pagamento cai e a assinatura é renovada.', vars: ['periodo', 'vencimento', 'valor'], rows: 4,
    chat: [['out', '@renewPaid']] },
  { group: 'Renovação', key: 'renewReminder', label: 'Lembrete de vencimento', when: 'Enviado antes de vencer, se o lembrete estiver ligado na Renovação.', vars: ['nome', 'revenda', 'vencimento'], rows: 4,
    chat: [['out', '@renewReminder']] },
  { group: 'Ajustes', key: '_behavior', label: 'Comportamento', when: 'Qual DNS gera o teste e por quanto tempo o bot fica quieto.' },
];
const TEXT_KEYS = STEPS.filter((x) => !x.key.startsWith('_')).map((x) => x.key);
const EMOJIS = ['😊', '😉', '👋', '👍', '🙏', '✅', '❌', '⚠️', '⏳', '⏰', '📺', '📲', '📱', '🔑', '👤', '🔒', '💳', '💰', '🎁', '🚀', '🔥', '⭐', '❤️', '🎉', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '👉'];
const MAX = { menu: 800, install: 1500, trial: 1200, welcome: 600, attendant: 600, close: 600, thanks: 400, trialFail: 400, renewPlans: 800, renewPix: 800, renewLink: 800, renewPaid: 600, renewReminder: 600 };

/** Formatação do WhatsApp: *negrito* _itálico_ ~riscado~ ```mono``` (e links). */
function WaText({ text }) {
  const out = [];
  const re = /(```[\s\S]+?```|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|https?:\/\/\S+)/g;
  let last = 0; let m; let i = 0;
  const str = String(text ?? '');
  while ((m = re.exec(str))) {
    if (m.index > last) out.push(str.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('```')) out.push(<code key={i++}>{t.slice(3, -3)}</code>);
    else if (t.startsWith('*')) out.push(<b key={i++}>{t.slice(1, -1)}</b>);
    else if (t.startsWith('_')) out.push(<i key={i++}>{t.slice(1, -1)}</i>);
    else if (t.startsWith('~')) out.push(<s key={i++}>{t.slice(1, -1)}</s>);
    else out.push(<span key={i++} className="wa-link">{t}</span>);
    last = m.index + t.length;
  }
  if (last < str.length) out.push(str.slice(last));
  return out;
}

const sample = (t) => String(t ?? '').replace(/\{(\w+)\}/g, (all, k) => (VARS[k] ? VARS[k][1] : all));

function problemsOf(step, value) {
  const list = [];
  const v = String(value ?? '');
  if (!v.trim()) list.push('A mensagem está vazia: o bot vai usar o texto padrão.');
  for (const k of step.required || []) if (!v.includes(`{${k}}`)) list.push(k === 'planos'
    ? 'Falta {planos}: sem a lista o cliente não tem o que escolher (o bot põe a lista no fim).'
    : `Falta {${k}}: o cliente precisa disso para entrar (o bot acrescenta no fim).`);
  for (const n of step.needNums || []) if (!new RegExp(`(^|\\D)${n}(\\D|$)|${n}\uFE0F?\u20E3`).test(v)) list.push(`O menu não mostra a opção ${n}.`);
  const unknown = [...new Set([...v.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).filter((k) => !(step.vars || []).includes(k)))];
  if (unknown.length) list.push(`Esta mensagem não conhece ${unknown.map((k) => `{${k}}`).join(', ')}: vai aparecer assim para o cliente.`);
  return list;
}

function Settings({ d, onSaved }) {
  const { toast } = useUi();
  const s = d.bot?.settings || d.defaults;
  const [f, setF] = useState(() => ({
    enabled: d.bot?.enabled ?? true, pauseHours: s.pauseHours ?? 12, closedHours: s.closedHours ?? 24, trialProviderId: s.trialProviderId || '',
    ...Object.fromEntries(TEXT_KEYS.map((k) => [k, s[k] ?? d.defaults[k] ?? ''])),
  }));
  const [cur, setCur] = useState('welcome');
  const [busy, setBusy] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const area = useRef(null);
  const step = STEPS.find((x) => x.key === cur);
  const gens = d.generators.filter((g) => g.enabled);
  const dirty = TEXT_KEYS.some((k) => f[k] !== (s[k] ?? d.defaults[k] ?? ''))
    || String(f.pauseHours) !== String(s.pauseHours ?? 12) || String(f.closedHours) !== String(s.closedHours ?? 24) || f.trialProviderId !== (s.trialProviderId || '');
  const setVal = (k, v) => setF((x) => ({ ...x, [k]: v }));

  // Insere no cursor (ou envolve a seleção) mantendo o foco no texto.
  const insert = (before, after = '') => {
    const el = area.current; if (!el) return;
    const { selectionStart: a, selectionEnd: b, value } = el;
    const next = value.slice(0, a) + before + value.slice(a, b) + after + value.slice(b);
    setVal(cur, next.slice(0, MAX[cur] || 1500));
    requestAnimationFrame(() => { el.focus(); const pos = b + before.length + (a === b ? 0 : after.length); el.setSelectionRange(a === b ? a + before.length : pos, a === b ? a + before.length : pos); });
  };
  // Liga/desliga vale na hora (sem depender do "Salvar"): o bot para ou volta a responder imediatamente.
  const toggle = async (on) => {
    setVal('enabled', on); setBusy(true);
    try { await rp('/whatsapp/settings', { method: 'PUT', body: { enabled: on } }); toast(on ? 'Bot ligado: ele já está respondendo.' : 'Bot desligado: ele não responde ninguém até você ligar de novo.'); onSaved(); }
    catch (ex) { setVal('enabled', !on); toast(ex.message, 'bad'); }
    finally { setBusy(false); }
  };
  const save = async (e) => {
    e?.preventDefault(); setBusy(true);
    try {
      const body = { enabled: f.enabled, pauseHours: Number(f.pauseHours) || 12, closedHours: Number(f.closedHours) || 24, trialProviderId: f.trialProviderId || null };
      for (const k of TEXT_KEYS) body[k] = !f[k]?.trim() || f[k] === d.defaults[k] ? null : f[k]; // igual ao padrão (ou vazio): segue o padrão
      await rp('/whatsapp/settings', { method: 'PUT', body });
      toast('Mensagens salvas.'); onSaved();
    } catch (ex) { toast(ex.message, 'bad'); } finally { setBusy(false); }
  };
  const groups = [...new Set(STEPS.map((x) => x.group))];
  const custom = (k) => f[k] !== d.defaults[k];
  const issues = step.key.startsWith('_') ? [] : problemsOf(step, f[cur]);
  const resolve = (t) => t.replace(/(^|\n\n)@(\w+)/g, (all, gap, k) => gap + sample(f[k]));

  return (
    <form className="card wa-settings" onSubmit={save}>
      <div className="card-head"><h2 className="card-title"><Icon name="message-circle" />Mensagens do bot</h2>
        <div className="btn-row">
          <label className="wa-switch" title="Vale na hora, sem precisar salvar"><input type="checkbox" checked={f.enabled} disabled={busy} onChange={(e) => toggle(e.target.checked)} /> Bot ligado</label>
          <button className="btn primary small" type="submit" disabled={busy || !dirty}>{busy ? 'Salvando…' : dirty ? 'Salvar mudanças' : 'Salvo'}</button>
        </div></div>
      {!gens.length && <div style={{ padding: '0 20px' }}><Callout tone="danger" icon="circle-alert">Para a opção <b>1 – Teste grátis</b> funcionar, configure o gerador de teste em <a href="#/codigos">DNS e códigos</a>.</Callout></div>}
      <div className="wa-ed">
        <nav className="wa-steps" aria-label="Mensagens">
          {groups.map((g) => (
            <div key={g} className="wa-steps-group">
              <span className="wa-steps-title">{g}</span>
              {STEPS.filter((x) => x.group === g).map((x) => {
                const warn = !x.key.startsWith('_') && problemsOf(x, f[x.key]).length > 0;
                return (
                  <button type="button" key={x.key} className={`wa-step ${cur === x.key ? 'on' : ''}`} aria-current={cur === x.key ? 'true' : undefined} onClick={() => { setCur(x.key); setEmoji(false); }}>
                    <span>{x.label}</span>
                    {warn ? <i className="wa-dot warn" title="Precisa de atenção" /> : !x.key.startsWith('_') && custom(x.key) ? <i className="wa-dot" title="Personalizada" /> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="wa-editor">
          <div className="wa-editor-head">
            <div><h3>{step.label}</h3><p className="muted">{step.when}</p></div>
            {!step.key.startsWith('_') && (custom(cur)
              ? <button type="button" className="btn small ghost" onClick={() => setVal(cur, d.defaults[cur])}><Icon name="history" />Voltar ao padrão</button>
              : <Badge tone="muted">Texto padrão</Badge>)}
          </div>

          {step.key === '_behavior' ? (
            <div className="wa-behavior">
              {gens.length > 0 && (
                <Field label="Opção 1 – Teste grátis: de qual DNS?">
                  <select value={f.trialProviderId} onChange={(e) => setVal('trialProviderId', e.target.value)}>
                    <option value="">Automático ({gens[0].name})</option>
                    {gens.map((g) => <option key={g.providerId} value={g.providerId}>{g.name} — {g.hours} h</option>)}
                  </select>
                </Field>
              )}
              <div className="wa-nums">
                <Field label="Depois de encerrar, o bot não puxa assunto por (horas)" hint="Se o cliente mandar uma opção do menu, ele atende na hora."><input type="number" min="1" max="168" value={f.closedHours} onChange={(e) => setVal('closedHours', e.target.value)} /></Field>
                <Field label="Quando você responde pelo celular, o bot fica quieto por (horas)"><input type="number" min="1" max="72" value={f.pauseHours} onChange={(e) => setVal('pauseHours', e.target.value)} /></Field>
              </div>
              <p className="muted wa-note">Nos dois casos o cliente volta ao bot mandando <b>menu</b>. Mensagens que o bot não entende recebem o menu no máximo 1 vez a cada 10 minutos.</p>
            </div>
          ) : (<>
            <div className="wa-toolbar" role="toolbar" aria-label="Formatação">
              <button type="button" className="wa-tool" onClick={() => insert('*', '*')} title="Negrito: *texto*"><b>B</b></button>
              <button type="button" className="wa-tool" onClick={() => insert('_', '_')} title="Itálico: _texto_"><i>I</i></button>
              <button type="button" className="wa-tool" onClick={() => insert('~', '~')} title="Riscado: ~texto~"><s>S</s></button>
              <button type="button" className="wa-tool mono" onClick={() => insert('```', '```')} title="Monoespaçado: ```texto```">{'</>'}</button>
              <span className="wa-tool-sep" />
              <div className="wa-emoji-wrap">
                <button type="button" className={`wa-tool ${emoji ? 'on' : ''}`} onClick={() => setEmoji((v) => !v)} aria-expanded={emoji} title="Emojis">😊</button>
                {emoji && <div className="wa-emoji">{EMOJIS.map((e) => <button type="button" key={e} onClick={() => { insert(e); setEmoji(false); }}>{e}</button>)}</div>}
              </div>
              <span className="wa-count muted">{String(f[cur] || '').length}/{MAX[cur] || 1500}</span>
            </div>
            <textarea ref={area} className="wa-area" rows={step.rows || 5} value={f[cur]} maxLength={MAX[cur] || 1500}
              onChange={(e) => setVal(cur, e.target.value)} spellCheck aria-label={`Texto: ${step.label}`} />
            {step.vars?.length > 0 && (
              <div className="wa-vars">
                <span className="muted">Inserir:</span>
                {step.vars.map((k) => (
                  <button type="button" key={k} className={`wa-var ${(step.required || []).includes(k) ? 'req' : ''}`} onClick={() => insert(`{${k}}`)} title={VARS[k][0]}>
                    {`{${k}}`}<small>{VARS[k][0]}</small>
                  </button>
                ))}
              </div>
            )}
            {issues.length > 0 && <ul className="wa-issues">{issues.map((x) => <li key={x}><Icon name="circle-alert" />{x}</li>)}</ul>}
            <p className="muted wa-note">Dica: <b>*negrito*</b>, <i>_itálico_</i>, <s>~riscado~</s>. Linha em branco separa os blocos. As variáveis viram os dados de cada cliente.</p>
          </>)}
        </div>

        <div className="wa-phone" aria-label="Prévia no WhatsApp do cliente">
          <div className="wa-phone-head"><span className="wa-phone-avatar">{(d.bot?.profileName || 'R').slice(0, 1)}</span>
            <div><b>{d.bot?.profileName || 'Sua revenda'}</b><small>online</small></div></div>
          <div className="wa-phone-chat">
            {(step.chat || [['in', 'oi'], ['out', '@welcome\n\n@menu']]).map(([dir, t, kind], i) => (
              <div key={i} className={`wa-bubble ${dir} ${kind || ''}`}><WaText text={resolve(t)} /><span className="wa-time">{dir === 'in' ? '21:40 ✓✓' : '21:40'}</span></div>
            ))}
          </div>
          <small className="wa-phone-foot muted">Prévia com dados de exemplo</small>
        </div>
      </div>
    </form>
  );
}

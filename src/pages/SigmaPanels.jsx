import { useEffect, useState } from 'react';
import { rp } from '../api.js';
import { autoState } from '../sigma-auto.js';
import { drainPaid, savedLink } from '../sigma-direct.js';
import { sigmaAsk, sigmaStats } from '../sigma-panel.js';
import { dateTime, day } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, RowActions, useUi } from '../ui.jsx';
import PanelIcon from './PanelIcon.jsx';
import PanelSummary from './PanelStats.jsx';

/*
 * Painéis Sigma na lista de painéis. Quem entra no Sigma é o navegador da revenda
 * (SigmaBrowser.jsx) ou, se estiver ligado, o PC executor; a VPS nunca entra. Só
 * renova quem PAGOU: o pagamento de uma TV, num DNS deste painel, entra na fila.
 */
const AT = '/panels/integracao-sigma';
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const AUTO = [['sim', 'Sim — assim que o pagamento cair'], ['nao', 'Não — eu toco em “Renovar pagos agora”']];
const STATE = { fila: ['Na fila', 'info'], enviado: ['Renovando', 'info'], executando: ['Renovando', 'info'], renovado: ['Renovado', 'ok'], conferir: ['Confira no Sigma', 'warn'], falhou: ['Não renovou', 'bad'] };
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

/** Formulário de criar/editar um painel Sigma. Na edição, senha em branco mantém a atual. */
export async function sigmaPanelForm(form, panel = null) {
  const ok = await form({
    title: panel ? `Editar ${panel.name}` : 'Novo painel Sigma', submit: panel ? 'Salvar' : 'Criar painel',
    text: 'O login é feito pelo seu navegador, sem instalar nada. A senha fica cifrada no servidor do Revenda Pro.',
    fields: [
      { name: 'name', label: 'Nome', value: panel?.name || '', required: true, minLength: 2, maxLength: 80, placeholder: 'Meu Sigma' },
      { name: 'url', label: 'Endereço do Sigma', value: panel?.host ? `https://${panel.host}` : '', required: !panel, maxLength: 300, placeholder: 'https://seupainel.sigmab.pro', spellCheck: false, autoCapitalize: 'none' },
      { name: 'username', label: 'Usuário do Sigma', value: panel?.username || '', required: !panel, maxLength: 128, spellCheck: false, autoCapitalize: 'none', autoComplete: 'off' },
      { name: 'password', label: panel ? 'Senha (em branco mantém a atual)' : 'Senha do Sigma', type: 'password', maxLength: 200, required: !panel, autoComplete: 'off' },
      { name: 'autoRenovar', label: 'Renovar sozinho quem pagou', value: !panel || panel.autoRenovar ? 'sim' : 'nao', options: AUTO, hint: 'Cliente vencido que não pagou nunca é renovado.' },
    ],
    onSubmit: (v) => {
      const body = { name: v.name.trim(), autoRenovar: v.autoRenovar === 'sim' };
      if (v.url.trim()) { try { body.url = new URL(/^[a-z]+:\/\//i.test(v.url.trim()) ? v.url.trim() : `https://${v.url.trim()}`).origin; } catch { throw new Error('Endereço do Sigma inválido.'); } }
      if (v.username.trim()) body.username = v.username.trim();
      if (v.password) body.password = v.password;
      return rp(panel ? `${AT}/paineis/${panel.id}` : `${AT}/paineis`, { method: panel ? 'PATCH' : 'POST', body: panel ? body : { status: 'ativo', ...body } });
    },
  });
  if (ok) window.dispatchEvent(new Event('panel-config'));
  return ok;
}

/** Quem pagou e como está a renovação no Sigma. */
export function PaidQueue({ rows }) {
  const { form, toast } = useUi();
  if (!rows.length) return null;
  const decide = async (r, acao) => {
    const done = acao === 'feito'; const who = r.name || r.username;
    if (!(await form({ title: done ? `${who} já está renovado?` : `Renovar ${who} mesmo assim?`, submit: done ? 'Sim, já está' : 'Sim, renovar', cancel: 'Não', danger: !done, fields: [],
      text: done ? 'Confira o vencimento no Sigma antes. Nenhum crédito é gasto, e o cliente é avisado de que está renovado.' : `Soma ${plural(r.months, 'mês', 'meses')} ao vencimento atual no Sigma e pode gastar crédito, mesmo que ele já tenha sido renovado à mão.`,
      onSubmit: () => rp(`${AT}/fila/${r.id}/decidir`, { method: 'POST', body: { acao, confirm: true } }) }))) return;
    window.dispatchEvent(new Event('sigma-paid')); if (done) toast('Marcado como renovado.'); else { const link = savedLink(); if (link?.token && link.panelId === r.panelId) await drainPaid().catch(() => {}); else toast('Voltou para a fila.'); }
  };
  return <>
    <ul className="sg-queue" aria-label="Renovações pagas">{rows.map((r) => {
      const [label, tone] = STATE[r.status] || [r.status];
      return <li key={r.id}><div><b>{r.name || r.username}</b> <span className="mono">{r.username}</span><small className="muted">{plural(r.months, 'mês', 'meses')} · pago em {dateTime(r.paidAt)}{r.until ? ` · até ${day(new Date(r.until).toLocaleDateString('en-CA', { timeZone: 'America/Fortaleza' }))}` : ''}</small>{r.reason && <small>{r.reason}</small>}</div><div className="sg-act"><Badge tone={tone}>{label}</Badge>{['conferir', 'falhou'].includes(r.status) && <><button type="button" className="btn small" onClick={() => decide(r, 'feito')}>Já está renovado</button><button type="button" className="btn small ghost" onClick={() => decide(r, 'renovar')}>Renovar mesmo assim</button></>}</div></li>;
    })}</ul>
  </>;
}

/** Um cartão por painel Sigma, no mesmo desenho dos outros painéis (Panels.jsx). */
export default function SigmaPanels({ data, dnsRow, reload, onAddDns, onFindDns }) {
  const { form, run, toast } = useUi();
  const { panels, worker, renovacoes = [] } = data; const online = worker?.state === 'online';
  const moving = renovacoes.some((r) => ['fila', 'enviado', 'executando'].includes(r.status));
  useEffect(() => { if (!moving) return undefined; const t = setInterval(() => { if (!document.hidden) reload(); }, 8000); return () => clearInterval(t); }, [moving, reload]);
  const [link0, setLink] = useState(savedLink); const here = link0?.token ? link0.panelId : ''; // painel com sessão aberta neste navegador
  useEffect(() => { const up = () => setLink(savedLink()); const paid = () => reload(); window.addEventListener('sigma-direct', up); window.addEventListener('sigma-auto', up); window.addEventListener('sigma-paid', paid); return () => { window.removeEventListener('sigma-direct', up); window.removeEventListener('sigma-auto', up); window.removeEventListener('sigma-paid', paid); }; }, [reload]);
  if (!panels.length) return null; // a criação é pelo botão Adicionar painel → Sigma

  const page = (p) => `#/sigma-navegador/${p.id}`;
  const abrir = async (p) => {
    if (!online) { // sem PC executor: esta página mesma renova; sem sessão, abre o painel para entrar
      if (here !== p.id) { window.location.hash = page(p); return; }
      const d = await run(() => drainPaid()); reload();
      if (d) toast(d.bad ? `${plural(d.done, 'cliente renovado', 'clientes renovados')}. ${d.reason}` : d.done ? `${plural(d.done, 'cliente renovado', 'clientes renovados')}.` : 'Ninguém pago esperando.', d.bad ? 'bad' : 'ok');
      return;
    }
    const r = await run(() => rp(`${AT}/paineis/${p.id}/abrir`, { method: 'POST' }));
    if (!r) return;
    if (r.modo !== 'worker') { window.location.hash = page(p); return; } // desligou agora há pouco
    toast(r.tarefa.kind === 'renovar' ? 'Renovando quem pagou…' : 'Conferindo o Sigma…');
    let t = r.tarefa; const end = Date.now() + 180_000;
    while (['aguardando', 'em_execucao'].includes(t.estado) && Date.now() < end) { await sleep(1500); t = await rp(`${AT}/tarefas/${t.id}`).catch(() => t); }
    const s = t.report?.sync; reload();
    if (['aguardando', 'em_execucao'].includes(t.estado)) toast('Ainda em andamento. O resultado aparece aqui.');
    else if (t.estado !== 'concluido') toast(`Não concluiu: ${t.motivo || t.estado}`, 'bad');
    else if (t.kind !== 'renovar') toast(`Conexão certa: ${plural(s?.clientes ?? 0, 'cliente', 'clientes')} no Sigma. Ninguém pago esperando.`);
    else { const bad = (s?.incertos?.length || 0) + (s?.falhas?.length || 0); toast(`${plural(s?.renovados?.length || 0, 'cliente renovado', 'clientes renovados')}${bad ? `, ${bad} para conferir` : ''}`, bad ? 'bad' : 'ok'); }
  };
  const toggle = async (p) => { if (await run(() => rp(`${AT}/paineis/${p.id}`, { method: 'PATCH', body: { autoRenovar: !p.autoRenovar } }))) reload(); };
  const remove = async (p) => { if (await form({ title: `Remover ${p.name}?`, submit: 'Sim, remover', cancel: 'Não', danger: true, fields: [], text: 'O DeltaTV esquece o acesso deste Sigma. Nada muda no painel nem nas TVs.', onSubmit: () => rp(`${AT}/paineis/${p.id}`, { method: 'DELETE' }) })) { window.dispatchEvent(new Event('panel-config')); reload(); } };
  const pair = async () => {
    if (worker && !(await form({ title: 'Trocar o PC executor?', submit: 'Gerar código novo', cancel: 'Não', fields: [], text: `Quando o novo entrar, ${worker.computer || 'o atual'} é desligado.` }))) return;
    const r = await run(() => rp(`${AT}/executores/codigo`, { method: 'POST' })); if (!r) return;
    await form({ title: 'Ligar o PC executor', submit: 'Pronto', cancel: 'Fechar', text: `É opcional: serve para renovar com o Revenda Pro fechado. No PC, na pasta do programa integracao-sigma, rode o primeiro comando e depois o segundo. O código vale até ${dateTime(r.expiresAt)} e só uma vez.`,
      fields: [{ name: 'a', label: '1. Parear', value: `node src/index.js parear ${r.code}`, readOnly: true, onFocus: (e) => e.target.select() }, { name: 'b', label: '2. Deixar ligado', value: 'node src/index.js rodar', readOnly: true, onFocus: (e) => e.target.select() }] });
    reload();
  };

  const auto = autoState();
  return panels.map((p) => {
    const mine = renovacoes.filter((r) => r.panelId === p.id && r.status !== 'renovado'); const queue = mine.filter((r) => r.status === 'fila').length;
    const active = p.status === 'ativo'; const inside = here === p.id;
    return (
      <section key={p.id} className="pn-card" aria-label={`Painel ${p.name}`}>
        <header className="pn-head">
          <PanelIcon type="sigma" size={48} host={p.host} />
          <div className="pn-who">
            <h2>{p.name}</h2>
            <div className="cl-tags"><Badge tone="info">Sigma</Badge>
              {!active ? <Badge tone="bad">Inativo</Badge> : !p.rows.length ? <Badge tone="warn">Sem DNS</Badge> : p.autoRenovar ? <Badge tone="ok">Renova sozinho</Badge> : <Badge>Renovação manual</Badge>}
              {active && (inside ? <Badge tone="ok">Conectado</Badge> : online ? <Badge tone="ok">PC executor ligado</Badge> : <Badge tone="warn">Desconectado</Badge>)}</div>
            <small className="mono">{[p.host, p.username].filter(Boolean).join(' · ')}</small>
          </div>
          <div className="cl-quick">
            {queue > 0 && <button type="button" className="btn small primary" onClick={() => abrir(p)}><Icon name="refresh-cw" className="icon--sm" />Renovar pagos ({queue})</button>}
            {active && <a className={`btn small${queue ? '' : ' primary'}`} href={page(p)}><Icon name="users" className="icon--sm" />Clientes</a>}
            <button type="button" className="btn small" onClick={() => sigmaPanelForm(form, p).then((ok) => ok && reload())}><Icon name="pencil" className="icon--sm" />Editar</button>
            <RowActions label="Mais" items={[
              { label: p.autoRenovar ? 'Não renovar sozinho' : 'Renovar sozinho quem pagou', onClick: () => toggle(p) },
              { label: worker ? 'Trocar PC executor' : 'Usar um PC executor (opcional)', onClick: pair },
            ]} />
            <button type="button" className="btn small ghost icon-only" aria-label={`Remover o painel ${p.name}`} title="Remover painel" onClick={() => remove(p)}><Icon name="trash-2" className="icon--sm" /></button>
          </div>
        </header>
        {active && (inside ? <PanelSummary key={link0.token} id={p.id} source={sigmaStats} />
          : <div className="ps ps-off" role="status"><span>{auto.busy && auto.panelId === p.id ? 'Entrando no Sigma…' : 'Os números aparecem quando o Sigma estiver conectado.'}</span>{!auto.busy && <a className="btn small" href={page(p)}>Entrar</a>}</div>)}
        <div className="pn-body">
          <PaidQueue rows={mine} />
          {p.rows.map((r) => dnsRow(r, p))}
          <div className="pn-adds">
            <button type="button" className="pn-add" onClick={() => onAddDns(p)}><Icon name="plus" className="icon--sm" />Adicionar DNS neste painel</button>
            {inside && <button type="button" className="pn-add" onClick={() => onFindDns({ ...p, ask: sigmaAsk(p.id) })}><Icon name="search" className="icon--sm" />Buscar DNS no painel</button>}
          </div>
        </div>
      </section>
    );
  });
}

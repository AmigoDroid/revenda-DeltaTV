import { useEffect } from 'react';
import { rp } from '../api.js';
import { dateTime, day } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, useUi } from '../ui.jsx';
import PanelIcon from './PanelIcon.jsx';

/*
 * Painéis Sigma na lista de painéis. Quem entra no Sigma é o PC executor (worker
 * num PC de casa); a VPS nunca entra. Só renova quem PAGOU: o pagamento
 * confirmado de uma TV, num DNS deste painel, entra na fila e o executor renova.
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
    text: 'Quem entra no Sigma é o seu PC executor. A senha fica cifrada e não volta para a tela.',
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

export default function SigmaPanels({ data, loose, dnsRow, reload }) {
  const { form, run, toast } = useUi();
  const { panels, worker, renovacoes = [] } = data; const online = worker?.state === 'online';
  const moving = renovacoes.some((r) => ['fila', 'enviado', 'executando'].includes(r.status));
  useEffect(() => { if (!moving) return undefined; const t = setInterval(() => { if (!document.hidden) reload(); }, 8000); return () => clearInterval(t); }, [moving, reload]);
  if (!panels.length) return null; // a criação é pelo botão Adicionar painel → Sigma

  const abrir = async (p) => {
    const r = await run(() => rp(`${AT}/paineis/${p.id}/abrir`, { method: 'POST' }));
    if (!r) return;
    if (r.modo !== 'worker') { toast('O PC executor está desligado. Ligue o programa nele e tente de novo.', 'bad'); reload(); return; }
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
  const remove = async (p) => { if (await form({ title: `Remover ${p.name}?`, submit: 'Sim, remover', cancel: 'Não', danger: true, fields: [], text: 'O DeltaTV esquece o acesso deste Sigma. Nada muda no painel nem nas TVs.', onSubmit: () => rp(`${AT}/paineis/${p.id}`, { method: 'DELETE' }) })) reload(); };
  const link = async (p) => { if (await form({ title: `Ligar DNS a ${p.name}`, submit: 'Ligar', text: 'Quando um cliente deste DNS pagar, a renovação dele vai para este Sigma.',
    fields: [{ name: 'dns', label: 'DNS', value: loose[0].id, options: loose.map((d) => [d.id, d.provider.name]) }], onSubmit: (v) => rp(`${AT}/paineis/${p.id}/dns`, { method: 'PUT', body: { providerId: v.dns, on: true } }) })) reload(); };
  const unlink = async (p, d) => { if (await form({ title: `Tirar ${d.name} deste Sigma?`, submit: 'Sim, tirar', cancel: 'Não', fields: [], text: 'O DNS continua funcionando nas TVs, mas quem pagar nele não será mais renovado por aqui.', onSubmit: () => rp(`${AT}/paineis/${p.id}/dns`, { method: 'PUT', body: { providerId: d.id, on: false } }) })) reload(); };
  const pair = async () => {
    if (worker && !(await form({ title: 'Trocar o PC executor?', submit: 'Gerar código novo', cancel: 'Não', fields: [], text: `Quando o novo entrar, ${worker.computer || 'o atual'} é desligado.` }))) return;
    const r = await run(() => rp(`${AT}/executores/codigo`, { method: 'POST' })); if (!r) return;
    await form({ title: 'Ligar o PC executor', submit: 'Pronto', cancel: 'Fechar', text: `No PC, na pasta do programa integracao-sigma, rode o primeiro comando e depois o segundo. O código vale até ${dateTime(r.expiresAt)} e só uma vez.`,
      fields: [{ name: 'a', label: '1. Parear', value: `node src/index.js parear ${r.code}`, readOnly: true, onFocus: (e) => e.target.select() }, { name: 'b', label: '2. Deixar ligado', value: 'node src/index.js rodar', readOnly: true, onFocus: (e) => e.target.select() }] });
    reload();
  };

  return (
    <section className="pn-card" aria-label="Painéis Sigma">
      <header className="pn-head">
        <PanelIcon type="navegador" size={48} />
        <div className="pn-who">
          <h2>Sigma</h2>
          <div className="cl-tags">{!worker ? <Badge tone="warn">Sem PC executor</Badge> : <Badge tone={online ? 'ok' : 'warn'}>{online ? `PC ${worker.computer || 'executor'} ligado` : `PC ${worker.computer || 'executor'} desligado`}</Badge>}</div>
          <small>Só renova quem pagou. Quem entra no Sigma é o seu PC executor, não a VPS.</small>
        </div>
        <div className="cl-quick"><button type="button" className="btn small" onClick={pair}><Icon name="monitor" className="icon--sm" />{worker ? 'Trocar PC' : 'Ligar PC executor'}</button></div>
      </header>
      <div className="pn-body">
        {panels.map((p) => {
          const mine = renovacoes.filter((r) => r.panelId === p.id); const queue = mine.filter((r) => r.status === 'fila').length;
          return (
            <div key={p.id} className="sg-panel">
              <div className={`pn-dns${p.status !== 'ativo' ? ' is-off' : ''}`}>
                <div className="pn-dns-who"><b><Icon name="monitor" className="icon--sm" />{p.name}{p.status !== 'ativo' && <Badge tone="bad">Inativo</Badge>}</b><span className="mono">{[p.host, p.username].filter(Boolean).join(' · ')}</span></div>
                <div className="pn-cell"><small>Renovar sozinho quem pagou</small><button type="button" className="pn-link" aria-pressed={p.autoRenovar} onClick={() => toggle(p)}>{p.autoRenovar ? <Badge tone="ok">Ligado</Badge> : <Badge>Desligado</Badge>}</button></div>
                <div className="pn-cell"><small>Pagos na fila</small><b>{queue}</b></div>
                <div className="pn-dns-act">
                  <button type="button" className={`btn small${queue ? ' primary' : ''}`} onClick={() => abrir(p)}><Icon name="refresh-cw" className="icon--sm" />{queue ? 'Renovar pagos agora' : 'Testar conexão'}</button>
                  <button type="button" className="btn small" onClick={() => sigmaPanelForm(form, p)}><Icon name="pencil" className="icon--sm" />Editar</button>
                  <button type="button" className="btn small ghost icon-only" aria-label={`Remover ${p.name}`} title="Remover" onClick={() => remove(p)}><Icon name="trash-2" className="icon--sm" /></button>
                </div>
              </div>
              {!p.dns.length && <Callout icon="info">Ligue os DNS deste Sigma. Sem isso, o DeltaTV não sabe que o pagamento é de um cliente daqui.</Callout>}
              {p.rows.map((r) => dnsRow(r, null, true))}
              <div className="pn-adds">
                {loose.length > 0 && <button type="button" className="pn-add" onClick={() => link(p)}><Icon name="plus" className="icon--sm" />Ligar DNS a este Sigma</button>}
                {p.dns.map((d) => <button key={d.id} type="button" className="pn-add" onClick={() => unlink(p, d)}><Icon name="x" className="icon--sm" />Tirar {d.name}</button>)}
              </div>
              {mine.length > 0 && <ul className="sg-queue" aria-label="Renovações pagas">{mine.map((r) => {
                const [label, tone] = STATE[r.status] || [r.status];
                return <li key={r.id}><div><b>{r.name || r.username}</b> <span className="mono">{r.username}</span><small className="muted">{plural(r.months, 'mês', 'meses')} · pago em {dateTime(r.paidAt)}{r.until ? ` · até ${day(new Date(r.until).toLocaleDateString('en-CA', { timeZone: 'America/Fortaleza' }))}` : ''}</small>{r.reason && <small>{r.reason}</small>}</div><Badge tone={tone}>{label}</Badge></li>;
              })}</ul>}
              {mine.some((r) => ['conferir', 'falhou'].includes(r.status)) && <a className="pn-link" href="#/whatsapp">Tentar de novo ou marcar como feita em WhatsApp → Renovação</a>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

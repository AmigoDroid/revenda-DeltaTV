/**
 * Vencimentos: clientes cuja data no Revenda Pro está diferente da data no painel IPTV. A revenda marca e sincroniza (a data do painel vai para a ficha).
 * O painel nunca é mudado aqui. As travas ficam no servidor (due-sync.service.js); a tela só mostra o motivo.
 */
import { useEffect, useState } from 'react';
import { rp } from '../api.js';
import { ago, day } from '../format.js';
import { Icon } from '../icons.jsx';
import { useFeature } from '../features.jsx';
import { Badge, Callout, Empty, EmptyOk, LoadError, Page, notifyChanged, useLoad, useUi } from '../ui.jsx';

const CHUNK = 50;
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const HELD = { fila: 'Pagou e está na fila para renovar no painel. Não mexa: a data se acerta sozinha.', falta: 'Pagou e falta renovar no painel. Renove lá primeiro.', cobranca: 'Tem uma cobrança em aberto. Espere o pagamento ou cancele a cobrança.' };
/** Manda em partes. Devolve { ok, itens }. */
export async function applyDates(itens, lido = false, step) {
  const out = { ok: 0, itens: [] };
  for (let i = 0; i < itens.length; i += CHUNK) { const r = await rp('/due-sync/apply', { method: 'POST', body: { itens: itens.slice(i, i + CHUNK), lido, confirm: true } }); out.ok += r.ok; out.itens.push(...r.itens); step?.(out.itens.length); }
  return out;
}

/** Faixa em Clientes: só aparece quando há diferença. */
export function DueNotice() {
  const on = useFeature('vencimentos-painel');
  const load = useLoad(() => (on ? rp('/due-sync').catch(() => null) : Promise.resolve(null)), [on]);
  const n = load.data?.diferentes?.filter((x) => !x.preso).length || 0;
  return n ? <Callout icon="calendar">{count(n, 'cliente está', 'clientes estão')} com o vencimento diferente do painel. <a href="#/vencimentos"><b>Conferir e sincronizar</b></a></Callout> : null;
}

const GROUPS = [
  ['acerta', 'Prontos para sincronizar', 'A data do painel vai para a ficha do cliente.', true],
  ['diminui', 'A data vai diminuir', 'Confira antes: pode ser cliente que pagou por fora e você ainda não renovou no painel. Se for, renove no painel em vez de sincronizar.', false],
  ['misto', 'TVs com datas diferentes', 'As listas deste cliente vencem em dias diferentes. Sincronizar usa a que vence primeiro.', false],
  ['sem_data', 'Sem vencimento na ficha', 'Podem ser clientes que você não cobra. Marque só os que devem ter vencimento.', false],
];
const change = (r) => (r.dias == null ? '' : r.dias > 0 ? `+${count(r.dias, 'dia', 'dias')}` : `−${count(-r.dias, 'dia', 'dias')}`);

function Row({ r, checked, onCheck, children }) {
  const who = r.name || r.username;
  return <li>
    <label className="vc-who">{onCheck && <input type="checkbox" checked={checked} onChange={onCheck} aria-label={`Marcar ${who}`} />}<span><b>{who}</b><small className="mono">{r.username}</small></span></label>
    <span className="vc-dates"><span><small>Revenda Pro</small>{r.de ? day(r.de) : 'sem data'}</span><Icon name="chevron-right" className="icon--sm" /><span><small>Painel</small><b>{day(r.para)}</b></span>{r.dias != null && <Badge tone={r.dias > 0 ? 'ok' : 'warn'}>{change(r)}</Badge>}</span>
    {children}
    {r.datas && <small className="vc-why">Datas no painel: {r.datas.map(day).join(' e ')}</small>}
  </li>;
}

export default function Vencimentos() {
  const on = useFeature('vencimentos-painel');
  const { form, run, toast } = useUi();
  const load = useLoad(() => rp('/due-sync'), [], { live: false });
  const [off, setOff] = useState(() => new Map()); // só o que a pessoa mudou à mão: ficha -> marcado
  const [last, setLast] = useState(null); const [failed, setFailed] = useState([]); const [busy, setBusy] = useState('');
  const d = load.data; const running = d?.andamento; const reload = load.reload;
  useEffect(() => { if (!running) return undefined; const t = setTimeout(reload, 2500); return () => clearTimeout(t); }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = async () => { if (await run(() => rp('/due-sync/check', { method: 'POST', body: {} }))) reload(); };
  useEffect(() => { if (d && !d.conferidos && !d.ultima && !running) start(); }, [!!d]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!on && load.error) return <Page title="Vencimentos"><Empty icon="calendar" title="Ainda não liberado" text="Esta novidade ainda não está liberada para a sua conta." /></Page>;
  const rows = d?.diferentes || []; const held = rows.filter((r) => r.preso); const free = rows.filter((r) => !r.preso);
  const isOn = (r) => off.get(r.clientId) ?? !!GROUPS.find(([t]) => t === r.tipo)?.[3];
  const mark = (list, v) => setOff((m) => { const n = new Map(m); list.forEach((r) => n.set(r.clientId, v)); return n; });
  const chosen = free.filter(isOn); const less = chosen.filter((r) => r.tipo === 'diminui').length;

  const send = async (itens, lido) => {
    setBusy(`0 de ${itens.length}`);
    try { return await applyDates(itens, lido, (n) => setBusy(`${n} de ${itens.length}`)); } catch (e) { toast(e.message, 'bad'); return null; } finally { setBusy(''); reload(); notifyChanged(); }
  };
  const sync = async () => {
    if (!(await form({ title: `Sincronizar ${count(chosen.length, 'cliente', 'clientes')}?`, submit: 'Sincronizar', cancel: 'Não', fields: [],
      text: `O vencimento no Revenda Pro passa a ser o do painel. O painel não muda e nenhum crédito é gasto.${less ? ` Atenção: ${count(less, 'cliente vai ficar', 'clientes vão ficar')} com menos dias do que hoje.` : ''}`, onSubmit: async () => {} }))) return;
    const r = await send(chosen.map((x) => ({ clientId: x.clientId, de: x.de, para: x.para })), false); if (!r) return;
    const good = r.itens.filter((x) => x.ok); setFailed(r.itens.filter((x) => !x.ok)); setLast(good.length ? good : null); setOff(new Map());
    toast(good.length ? `${count(good.length, 'vencimento sincronizado', 'vencimentos sincronizados')}.` : 'Nenhuma data foi mudada.', good.length ? 'ok' : 'bad');
  };
  const undo = async () => { const r = await send(last.map((x) => ({ clientId: x.clientId, de: x.para, para: x.de })), true); if (r) { setLast(null); setFailed(r.itens.filter((x) => !x.ok)); toast(`${count(r.ok, 'data voltou', 'datas voltaram')} ao que era.`); } };
  const ignore = async (r, v) => { if (await run(() => rp('/due-sync/ignore', { method: 'POST', body: { clientId: r.clientId, on: v } }), v ? 'Não aviso mais deste cliente.' : 'Volto a avisar deste cliente.')) reload(); };

  return <Page title="Vencimentos" sub="Compara a data dos seus clientes no Revenda Pro com a do painel IPTV."
    actions={<div className="btn-row"><button type="button" className="btn" onClick={start} disabled={!!running || !!busy}><Icon name="refresh-cw" />{running ? `Conferindo ${running.feitos} de ${running.total}…` : 'Conferir agora'}</button></div>}>
    <LoadError load={load} />
    {d && <>
      <p className="muted vc-sum">{d.conferidos ? `${count(d.conferidos, 'cliente conferido', 'clientes conferidos')} · última conferência ${ago(d.ultima)}` : running ? 'Primeira conferência em andamento.' : 'Nenhum cliente com TV em DNS ligado a um painel.'}{d.fora ? ` · ${d.fora} sem resposta do servidor` : ''}{d.semVenc ? ` · ${d.semVenc} sem vencimento no painel` : ''}</p>
      {last && <Callout icon="circle-check">{count(last.length, 'vencimento sincronizado', 'vencimentos sincronizados')}. <button type="button" className="btn small" onClick={undo} disabled={!!busy}>Desfazer</button></Callout>}
      {failed.length > 0 && <Callout tone="danger" icon="circle-alert"><b>{count(failed.length, 'cliente não mudou', 'clientes não mudaram')}:</b> {failed.slice(0, 5).map((f) => `${f.name || 'Cliente'}: ${f.motivo}`).join(' ')}{failed.length > 5 ? ` E mais ${failed.length - 5}.` : ''}</Callout>}
      {!rows.length && d.conferidos > 0 && !running && <EmptyOk text="Todos os vencimentos conferidos estão iguais aos do painel." />}
      {free.length > 0 && <div className="vc-bar"><button type="button" className="btn primary" disabled={!chosen.length || !!busy || !!running} onClick={sync}><Icon name="refresh-cw" />{busy ? `Sincronizando ${busy}` : `Sincronizar ${count(chosen.length, 'cliente', 'clientes')}`}</button></div>}
      {GROUPS.map(([tipo, title, text]) => { const list = free.filter((r) => r.tipo === tipo); if (!list.length) return null; const all = list.every(isOn); return <section key={tipo} className="card vc-group">
        <header><div><h2>{title} <span className="tab-count">{list.length}</span></h2><p className="muted">{text}</p></div><label><input type="checkbox" checked={all} onChange={() => mark(list, !all)} /> Marcar todos</label></header>
        <ul className="vc-list">{list.map((r) => <Row key={r.clientId} r={r} checked={isOn(r)} onCheck={() => mark([r], !isOn(r))}><button type="button" className="btn small ghost" onClick={() => ignore(r, true)}>Não avisar deste</button></Row>)}</ul></section>; })}
      {held.length > 0 && <section className="card vc-group"><header><div><h2>Esperando pagamento ou renovação <span className="tab-count">{held.length}</span></h2><p className="muted">Não dá para sincronizar agora, para ninguém perder um mês pago nem ser renovado duas vezes.</p></div></header>
        <ul className="vc-list">{held.map((r) => <Row key={r.clientId} r={r}><small className="vc-why">{HELD[r.preso]}</small></Row>)}</ul></section>}
      {d.recusados.length > 0 && <details className="card vc-group"><summary><b>O painel não aceita mais o usuário</b> <span className="tab-count">{d.recusados.length}</span></summary><p className="muted">No Revenda Pro estes clientes estão em dia, mas o servidor recusou o acesso: podem estar vencidos, bloqueados ou apagados no painel.</p>
        <ul className="vc-list">{d.recusados.map((r) => <li key={r.clientId}><span className="vc-who"><span><b>{r.name || r.username}</b><small className="mono">{r.username}</small></span></span><span className="vc-dates"><span><small>Revenda Pro</small>{day(r.de)}</span></span></li>)}</ul></details>}
      {d.ignorados.length > 0 && <details className="card vc-group"><summary><b>Diferentes de propósito</b> <span className="tab-count">{d.ignorados.length}</span></summary>
        <ul className="vc-list">{d.ignorados.map((r) => <Row key={r.clientId} r={r}><button type="button" className="btn small" onClick={() => ignore(r, false)}>Voltar a avisar</button></Row>)}</ul></details>}
    </>}
  </Page>;
}

import { useCallback, useEffect, useState } from 'react';
import { rp } from '../api.js';
import { money } from '../format.js';
import { Icon } from '../icons.jsx';

/** Data no fuso de Brasília: "AAAA-MM-DD" (só data) ou um instante ISO. */
const isoDay = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) ? v : new Date(v).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }));
const today = () => isoDay(new Date().toISOString());
const daysTo = (v) => Math.round((Date.parse(isoDay(v)) - Date.parse(today())) / 86_400_000);
const br = (v) => isoDay(v).split('-').reverse().join('/');
const leftText = (n) => (n < 0 ? `venceu há ${-n} dia${n === -1 ? '' : 's'}` : n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : `faltam ${n} dias`);
const dateTone = (n) => (n < 0 ? 'bad' : n <= 5 ? 'warn' : '');

/** Créditos, vencimento e clientes da conta da revenda num painel IPTV. Só aparece o que aquele painel informa. */
export function PanelStats({ stats, action }) {
  const due = stats.dueDate ? daysTo(stats.dueDate) : null; const lic = stats.licenseUntil ? daysTo(stats.licenseUntil) : null;
  const api = stats.apiUntil ? daysTo(stats.apiUntil) : null; // assinatura da API no Sigma: vencida, o DeltaTV para de renovar
  const tiles = [
    stats.credits != null && { icon: 'wallet', label: 'Créditos', value: Number(stats.credits).toLocaleString('pt-BR'), note: stats.monthly ? 'conta mensal, não gasta crédito' : stats.member ? 'conta com mensalidade' : '', tone: !stats.monthly && !stats.member && stats.credits <= 0 ? 'bad' : '' },
    due != null && { icon: 'calendar', label: 'Vencimento da conta', value: br(stats.dueDate), note: [stats.late ? 'mensalidade atrasada' : leftText(due), stats.dueCents > 0 && money(stats.dueCents)].filter(Boolean).join(' · '), tone: stats.late ? 'bad' : dateTone(due) },
    lic != null && { icon: 'calendar', label: 'Licença do painel', value: br(stats.licenseUntil), note: leftText(lic), tone: dateTone(lic) },
    (api != null || stats.apiOff) && { icon: 'zap', label: 'API de Revenda', value: stats.apiOff ? 'Desligada' : br(stats.apiUntil), note: stats.apiOff ? 'ligue no painel para renovar sozinho' : leftText(api), tone: stats.apiOff ? 'bad' : dateTone(api) },
    stats.clients != null && { icon: 'users', label: 'Clientes', value: Number(stats.clients).toLocaleString('pt-BR'), note: stats.perClient > 0 ? `${money(Math.round(stats.perClient * 100))} por cliente ativo` : '' },
  ].filter(Boolean);
  return (
    <div className="ps">
      {stats.blocked && <p className="ps-bad" role="alert"><Icon name="circle-alert" className="icon--sm" />Sua conta neste painel está bloqueada.</p>}
      <dl className="ps-tiles">{tiles.map((t) => <div key={t.label} className={`ps-tile ${t.tone}`}><dt><Icon name={t.icon} className="icon--sm" />{t.label}</dt><dd><b>{t.value}</b>{t.note && <small>{t.note}</small>}</dd></div>)}</dl>
      {action}
    </div>
  );
}

// Cada consulta entra no painel IPTV: guarda por 5 minutos, para trocar de tela não fazer login de novo.
const KEEP = 300_000; const cache = new Map(); const EVENT = 'panel-stats';
/** Guarda números já lidos por outra tela (teste do acesso, lista de clientes). */
export const rememberStats = (id, stats) => { cache.set(id, { at: Date.now(), stats }); window.dispatchEvent(new CustomEvent(EVENT, { detail: id })); };
export const forgetStats = (id) => cache.delete(id);

/** Os números de um painel, lidos ao abrir a tela. `source`: quem lê, quando não é o servidor (Sigma). */
export default function PanelSummary({ id, source = null }) {
  const [state, setState] = useState(() => ({ stats: cache.get(id)?.stats || null, error: '', busy: false }));
  const read = useCallback(async () => {
    setState((s) => ({ ...s, busy: true, error: '' }));
    try { const stats = source ? await source() : await rp(`/panels/${id}/check`, { method: 'POST', body: {} }); rememberStats(id, stats); setState({ stats, error: '', busy: false }); }
    catch (ex) { setState((s) => ({ ...s, error: ex.message, busy: false })); }
  }, [id, source]);
  useEffect(() => {
    if (!(Date.now() - (cache.get(id)?.at || 0) < KEEP)) read();
    const onStats = (e) => { if (e.detail === id) setState((s) => ({ ...s, stats: cache.get(id).stats, error: '' })); };
    window.addEventListener(EVENT, onStats); return () => window.removeEventListener(EVENT, onStats);
  }, [id, read]);
  const again = <button type="button" className="btn small ghost icon-only" onClick={read} disabled={state.busy} aria-label="Atualizar os números do painel" title="Atualizar"><Icon name="refresh-cw" className="icon--sm" /></button>;
  if (state.error) return <div className="ps ps-off" role="status"><span>Não consegui ler os números deste painel. {state.error}</span>{again}</div>;
  if (!state.stats) return <div className="ps ps-off" aria-busy="true"><span>Consultando o painel…</span></div>;
  return <PanelStats stats={state.stats} action={again} />;
}

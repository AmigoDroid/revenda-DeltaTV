import { useState } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { Callout, CopyButton, Field, notifyChanged, useUi } from '../ui.jsx';
import { PERIODS } from './PanelRenewTest.jsx';

const NAMES = { login: 'Entrar no painel', clients: 'Ler os clientes', packages: 'Ler os pacotes', domains: 'Ler os DNS', plan: 'Simular uma renovação', create: 'Criar um cliente de teste', renew: 'Renovar de verdade' };
const WORD = { ok: 'OK', warn: 'ATENÇÃO', fail: 'FALHOU', skip: 'NÃO TESTADO' };
const LOOK = { ok: ['circle-check', 'Funcionou'], warn: ['circle-alert', 'Atenção'], fail: ['x', 'Falhou'], skip: ['clock', 'Não testado'], run: ['hourglass', 'Testando…'] };
const LATE = 'O painel demorou para responder. Confira nele antes de repetir.';
const stepsOf = (caps) => ['login', ...(caps?.source === 'panel' ? ['clients'] : []), ...(caps?.packages ? ['packages'] : []), ...(caps?.domains ? ['domains'] : []), ...(caps?.source === 'panel' ? ['plan'] : [])];

/** Texto do relatório. `short`: sem os campos das chamadas que deram certo, para caber no chamado. */
export function reportText({ label, results, at, short = false }) {
  const lines = ['RELATÓRIO DE INTEGRAÇÃO DO DELTATV', `Tipo de painel: ${label}`, `Data: ${at.toLocaleString('pt-BR')}`, ''];
  for (const r of results) {
    lines.push(`[${WORD[r.status] || r.status}] ${NAMES[r.step]}${r.ms ? ` (${(r.ms / 1000).toFixed(1).replace('.', ',')} s)` : ''}`, `  ${r.summary}${r.code ? ` [${r.code}]` : ''}`);
    for (const c of r.calls || []) {
      lines.push(`  > ${c.method} ${c.path} = ${c.status || 'sem resposta'}${c.said ? ` "${c.said}"` : ''}${c.refused?.length ? ` recusou: ${c.refused.join(', ')}` : ''}`);
      if (short && r.status === 'ok') continue;
      if (c.sent?.length) lines.push(`    enviou: ${c.sent.join(' ')}`);
      if (c.fields?.length) lines.push(`    recebeu: ${c.fields.join(' ')}`);
    }
    lines.push('');
  }
  lines.push('Sem senha, token, usuário, endereço do painel ou dados de clientes.');
  return lines.join('\n');
}

/**
 * Teste de integração de um painel (novidade). As etapas normais só leem. Criar um teste e renovar mexem no painel: cada uma tem o
 * próprio botão e diz antes o que acontece. `config`: acesso digitado e ainda não salvo; aí dá para testar só a entrada.
 */
export default function PanelIntegration({ panel, config, label }) {
  const { form, toast, run } = useUi();
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState('');
  const [at, setAt] = useState(null);
  const [line, setLine] = useState({ username: '', months: 1 });
  const [sentTo, setSentTo] = useState(false);
  const caps = panel?.caps; const sigma = ['sigma', 'sigma_login', 'painel_api'].includes(panel?.type) && !panel.legacy;

  const call = async (step, extra = {}) => {
    setBusy(step);
    try { return await rp('/panels/integration', { method: 'POST', body: { ...(panel ? { panelId: panel.id } : {}), ...(config ? { config } : {}), step, ...extra } }); }
    catch (ex) { return { step, status: 'fail', summary: ex.status === 0 ? LATE : ex.message, code: ex.code }; }
  };
  const put = (r) => { setSentTo(false); setResults((s) => [...s.filter((x) => x.step !== r.step), r]); };
  const start = async () => {
    setResults([]); setAt(new Date()); setSentTo(false); let username = '';
    const steps = config ? ['login'] : stepsOf(caps); let entered = true;
    for (const step of steps) {
      if (!entered) { put({ step, status: 'skip', summary: 'Depende de entrar no painel.' }); continue; }
      const { sample: found, ...r } = await call(step, step === 'plan' ? { username } : {});
      if (found) username = found; // só para simular: na renovação de verdade quem escolhe o cliente é a revenda
      put(r); if (step === 'login' && r.status === 'fail') entered = false;
    }
    setBusy('');
  };
  const create = async () => {
    if (!(await form({ title: 'Criar um cliente de teste?', submit: 'Sim, criar', cancel: 'Não', fields: [], onSubmit: async () => {},
      text: `O DeltaTV cria no seu painel um cliente chamado “Teste DeltaTV”, num pacote de teste que não gasta crédito.${['sigma', 'painel_api'].includes(panel.type) ? ' Ele é apagado logo depois.' : ' Ele vence sozinho.'}` }))) return;
    put(await call('create', { confirm: true })); setBusy('');
  };
  const renew = async () => {
    const username = line.username.trim(); const period = PERIODS.find(([m]) => m === Number(line.months))[1];
    if (!(await form({ title: `Renovar ${username} de verdade?`, submit: 'Sim, renovar', cancel: 'Não', fields: [], onSubmit: async () => {}, text: `O cliente ganha ${period} no painel IPTV e isso pode gastar crédito. Não dá para desfazer por aqui.` }))) return;
    put(await call('renew', { username, months: Number(line.months), confirm: true })); setBusy(''); notifyChanged();
  };

  const done = at && !busy && results.length > 0;
  const report = (short) => reportText({ label, results, at, short });
  const download = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([report()], { type: 'text/plain;charset=utf-8' }));
    a.download = 'relatorio-integracao.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const send = async () => {
    const text = report(true); const description = text.length > 3900 ? `${text.slice(0, 3850)}\n(cortado: baixe o relatório para ver tudo)` : text;
    if (await run(() => rp('/tickets', { method: 'POST', body: { subject: `Relatório de integração: ${label}`.slice(0, 120), description } }))) { setSentTo(true); toast('Relatório enviado. A resposta aparece em Suporte.'); }
  };
  const bad = results.filter((r) => r.status === 'fail').length; const warn = results.filter((r) => r.status === 'warn').length;
  const shown = busy && !results.some((r) => r.step === busy) ? [...results, { step: busy, status: 'run', summary: '' }] : results.map((r) => (r.step === busy ? { ...r, status: 'run', summary: '' } : r));

  return (
    <div className="it">
      {!at && <p className="muted">O DeltaTV entra no seu painel e confere cada parte. Esta primeira etapa só lê: não cria, não renova e não gasta crédito.</p>}
      {shown.length > 0 && <ul className="it-list" aria-live="polite">{shown.map((r) => (
        <li key={r.step} className={`is-${r.status}`}><Icon name={LOOK[r.status][0]} /><div><b>{NAMES[r.step]}</b><small>{r.status === 'run' ? LOOK.run[1] : r.summary}</small></div>{r.status !== 'run' && <em>{LOOK[r.status][1]}</em>}</li>))}</ul>}
      <div className="btn-row"><button type="button" className={`btn${at ? '' : ' primary'}`} onClick={start} disabled={!!busy}><Icon name={at ? 'refresh-cw' : 'activity'} className="icon--sm" />{busy ? 'Testando…' : at ? 'Testar de novo' : 'Começar o teste'}</button></div>

      {done && !config && results[0]?.status !== 'fail' && caps?.source === 'panel' && (
        <section className="it-more"><b>Testes que mexem no painel (opcional)</b>
          {sigma && <div className="it-act"><span>Cria um cliente de teste, sem gastar crédito.</span><button type="button" className="btn small" onClick={create}>Criar teste</button></div>}
          <div className="it-renew"><Field label="Renovar um cliente de verdade" hint="Pode gastar crédito. Escolha um cliente que já pagou."><input value={line.username} onChange={(e) => setLine({ ...line, username: e.target.value })} placeholder="Usuário da lista" spellCheck={false} autoCapitalize="none" maxLength={128} /></Field>
            <Field label="Período"><select value={line.months} onChange={(e) => setLine({ ...line, months: e.target.value })}>{PERIODS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</select></Field>
            <button type="button" className="btn small" onClick={renew} disabled={!line.username.trim()}>Renovar</button></div>
        </section>)}

      {done && <section className="it-report"><b>{bad ? `Relatório: ${bad} ${bad === 1 ? 'parte falhou' : 'partes falharam'}` : warn ? 'Relatório: funcionou, com avisos' : 'Relatório: tudo que foi testado funcionou'}</b>
        <p className="muted">Não leva senha, token, usuário, endereço do painel nem dados de clientes.</p>
        <details><summary>Ver o relatório</summary><pre>{report()}</pre></details>
        <div className="btn-row"><button type="button" className="btn primary" onClick={send} disabled={sentTo}><Icon name={sentTo ? 'check' : 'send'} className="icon--sm" />{sentTo ? 'Enviado ao suporte' : 'Enviar ao suporte'}</button>
          <CopyButton text={report()} label="Copiar" /><button type="button" className="btn" onClick={download}><Icon name="download" className="icon--sm" />Baixar</button></div>
      </section>}
      {config && done && <Callout icon="info">O painel ainda não foi salvo, por isso só a entrada foi testada.</Callout>}
    </div>
  );
}

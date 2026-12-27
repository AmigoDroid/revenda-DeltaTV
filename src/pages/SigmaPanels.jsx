import { useEffect } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { Badge, useLoad, useUi } from '../ui.jsx';
import PanelIcon from './PanelIcon.jsx';

/*
 * Painéis Sigma na lista de painéis. O login roda no navegador da revenda ou no
 * executor residencial (worker num PC de casa); a VPS nunca entra no Sigma. Ao
 * abrir o painel, sincroniza: pelo worker se ligado, senão no próprio navegador.
 */
const AT = '/panels/integracao-sigma';
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const SIM = [['nao', 'Não — eu renovo ao abrir'], ['sim', 'Sim — renovar os vencidos sozinho']];

/** Formulário de criar/editar um painel Sigma. Na edição, senha em branco mantém a atual. */
export async function sigmaPanelForm(form, panel = null) {
  const ok = await form({
    title: panel ? `Editar ${panel.name}` : 'Novo painel Sigma', submit: panel ? 'Salvar' : 'Criar painel',
    text: 'O login é feito por este navegador, ou pelo executor residencial se você tiver um. A senha fica cifrada e não volta para a tela.',
    fields: [
      { name: 'name', label: 'Nome', value: panel?.name || '', required: true, minLength: 2, maxLength: 80, placeholder: 'Meu Sigma' },
      { name: 'url', label: 'Endereço do Sigma', value: panel?.host ? `https://${panel.host}` : '', required: !panel, maxLength: 300, placeholder: 'https://seupainel.sigmab.pro', spellCheck: false, autoCapitalize: 'none' },
      { name: 'username', label: 'Usuário do Sigma', value: panel?.username || '', required: !panel, maxLength: 128, spellCheck: false, autoCapitalize: 'none', autoComplete: 'off' },
      { name: 'password', label: panel ? 'Senha (em branco mantém a atual)' : 'Senha do Sigma', type: 'password', maxLength: 200, required: !panel, autoComplete: 'off' },
      { name: 'autoRenovar', label: 'Renovar os vencidos ao abrir o painel', value: panel?.autoRenovar ? 'sim' : 'nao', options: SIM },
    ],
    onSubmit: (v) => {
      const body = { name: v.name.trim(), autoRenovar: v.autoRenovar === 'sim' };
      if (v.url.trim()) body.url = v.url.trim();
      if (v.username.trim()) body.username = v.username.trim();
      if (v.password) body.password = v.password;
      return rp(panel ? `${AT}/paineis/${panel.id}` : `${AT}/paineis`, { method: panel ? 'PATCH' : 'POST', body: panel ? body : { status: 'ativo', ...body } });
    },
  });
  if (ok) window.dispatchEvent(new Event('panel-config'));
  return ok;
}

export default function SigmaPanels() {
  const { form, run, toast } = useUi();
  const load = useLoad(async () => rp(AT));
  useEffect(() => { const h = () => load.reload(); window.addEventListener('panel-config', h); return () => window.removeEventListener('panel-config', h); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const panels = load.data?.panels || [];
  const worker = load.data?.worker || null;
  if (!panels.length) return null; // a criação é pelo botão Adicionar painel → Sigma

  const abrir = async (p) => {
    const r = await run(() => rp(`${AT}/paineis/${p.id}/abrir`, { method: 'POST' }));
    if (!r) return;
    if (r.modo === 'worker') {
      toast('Sincronizando pelo executor…');
      let t = r.tarefa; const end = Date.now() + 90_000;
      while (['aguardando', 'em_execucao'].includes(t.estado) && Date.now() < end) { await sleep(1500); t = await rp(`${AT}/tarefas/${t.id}`).catch(() => t); }
      const s = t.report?.sync;
      toast(t.estado === 'concluido'
        ? (s?.renovados?.length ? `${s.renovados.length} cliente(s) renovado(s)${s.incertos?.length ? `, ${s.incertos.length} a conferir` : ''}` : 'Sincronizado — nada vencido')
        : `Não concluiu: ${t.motivo || t.estado}`, t.estado === 'concluido' ? 'ok' : 'bad');
      load.reload();
    } else {
      toast('Executor desligado: abra no navegador para sincronizar aqui.');
      window.location.hash = '#/sigma-navegador';
    }
  };
  const toggle = async (p) => { if (await run(() => rp(`${AT}/paineis/${p.id}`, { method: 'PATCH', body: { autoRenovar: !p.autoRenovar } }))) load.reload(); };
  const remove = async (p) => { if (await form({ title: `Remover ${p.name}?`, submit: 'Sim, remover', cancel: 'Não', danger: true, fields: [], text: 'O DeltaTV esquece o acesso deste Sigma. Nada muda no painel nem nas TVs.', onSubmit: () => rp(`${AT}/paineis/${p.id}`, { method: 'DELETE' }) })) load.reload(); };

  return (
    <section className="pn-card" aria-label="Painéis Sigma">
      <header className="pn-head">
        <PanelIcon type="navegador" size={48} />
        <div className="pn-who">
          <h2>Sigma</h2>
          <div className="cl-tags">
            {worker ? <Badge tone={worker.state === 'online' ? 'ok' : 'warn'}>{worker.state === 'online' ? `Executor${worker.computer ? ` ${worker.computer}` : ''} online` : 'Executor desligado — renova no navegador'}</Badge>
              : <Badge>Sem executor — renova no navegador</Badge>}
          </div>
          <small>O login roda no seu navegador ou no PC executor. A VPS não entra no Sigma.</small>
        </div>
      </header>
      <div className="pn-body">
        {panels.map((p) => (
          <div key={p.id} className={`pn-dns${p.status !== 'ativo' ? ' is-off' : ''}`}>
            <div className="pn-dns-who"><b><Icon name="monitor" className="icon--sm" />{p.name}{p.status !== 'ativo' && <Badge tone="bad">Inativo</Badge>}</b><span className="mono">{[p.host, p.username].filter(Boolean).join(' · ')}</span></div>
            <div className="pn-cell"><small>Auto-renovar vencidos</small><button type="button" className="pn-link" onClick={() => toggle(p)}>{p.autoRenovar ? <Badge tone="ok">Ligado</Badge> : <Badge>Desligado</Badge>}</button></div>
            <div className="pn-dns-act">
              <button type="button" className="btn small primary" onClick={() => abrir(p)}><Icon name="refresh-cw" className="icon--sm" />Abrir e sincronizar</button>
              <button type="button" className="btn small" onClick={() => sigmaPanelForm(form, p)}><Icon name="pencil" className="icon--sm" />Editar</button>
              <button type="button" className="btn small ghost icon-only" aria-label={`Remover ${p.name}`} title="Remover" onClick={() => remove(p)}><Icon name="trash-2" className="icon--sm" /></button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

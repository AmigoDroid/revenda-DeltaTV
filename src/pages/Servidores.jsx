import { Icon } from '../icons.jsx';
import { api, errMsg, notifyChanged } from '../lib/api.js';
import { Badge, CopyButton, DataTable, Empty, LoadError, PageHead, RowActions, useLoad, useUi } from '../ui.jsx';

const codeField = (v = '') => ({ name: 'code', label: 'Código de ativação (opcional)', value: v, minLength: 4, maxLength: 12, placeholder: 'Deixe vazio para gerar automático',
  hint: 'De 4 a 12 letras ou números, sem espaços. Vazio = o sistema gera 4 ou 6 números. Não pode repetir, nem de códigos já excluídos.' });
const fields = (p = {}) => [
  { name: 'name', label: 'Nome', value: p.name, required: true, minLength: 2, maxLength: 120, placeholder: 'Ex.: Servidor principal' },
  { name: 'baseUrl', label: 'Endereço (DNS)', type: 'url', value: p.baseUrl, required: true, minLength: 8, maxLength: 500, placeholder: 'http://servidor.exemplo.com:8080', inputMode: 'url' },
  { name: 'priority', label: 'Prioridade (0 = mais alta)', type: 'number', value: p.priority ?? 0, min: 0, max: 1000, step: 1, required: true },
  { name: 'status', label: 'Situação', type: 'select', value: p.status || 'active', options: [['active', 'Ativo'], ['disabled', 'Desativado']] },
];
const toBody = (r) => ({ name: r.name.trim(), baseUrl: r.baseUrl.trim(), priority: Math.max(0, Math.min(1000, Math.floor(Number(r.priority) || 0))), status: r.status });

/** Servidores (DNS) da revenda: criar, ver, editar, ativar/desativar e excluir. */
export default function Servidores() {
  const d = useLoad(() => api('/partner/providers'));
  const rows = d.data?.data || [];
  const { dialog, act, toast } = useUi();
  const done = () => { notifyChanged(); };

  // Verifica o código digitado antes de salvar: formato e se já existe (unicidade global).
  const checkCode = async (code) => {
    if (!code) return null;
    try { const c = await api('/partner/codes/check', { query: { code } }); return c.valid && c.available ? null : c.message; }
    catch (ex) { return errMsg(ex); }
  };
  const create = async () => {
    let vals = {};
    for (;;) {
      const r = await dialog({ title: 'Novo servidor', confirmLabel: 'Cadastrar', fields: [...fields(vals), codeField(vals.code)] });
      if (!r) return;
      const code = (r.code || '').trim().toUpperCase();
      const problem = await checkCode(code);
      if (problem) { toast(problem, 'error'); vals = { ...r, priority: r.priority }; continue; }
      const p = await act(() => api('/partner/providers', { method: 'POST', body: toBody(r) }));
      if (!p || p === true) return;
      // Cria o código já apontando para este servidor (vazio = gerado pelo sistema).
      const k = await act(() => api('/partner/codes', { method: 'POST', body: { providerId: p.id, ...(code ? { code } : {}) } }));
      done();
      if (k && k !== true) await dialog({ title: 'Servidor cadastrado', hideCancel: true, confirmLabel: 'Fechar',
        body: <><p className="modal-text">O código de ativação deste servidor é:</p><p className="mono link-box">{k.code}</p><CopyButton text={k.code} label="Copiar código" done="Código copiado." small={false} /></> });
      else toast('Servidor cadastrado, mas o código não foi criado. Crie em "Códigos".', 'error');
      return;
    }
  };
  const edit = async (p) => {
    const r = await dialog({ title: 'Editar servidor', confirmLabel: 'Salvar', fields: fields(p) });
    if (r && await act(() => api(`/partner/providers/${p.id}`, { method: 'PATCH', body: toBody(r) }), 'Servidor atualizado.')) done();
  };
  const toggle = async (p) => {
    const off = p.status !== 'disabled';
    if (await act(() => api(`/partner/providers/${p.id}`, { method: 'PATCH', body: { status: off ? 'disabled' : 'active' } }), off ? 'Servidor desativado.' : 'Servidor ativado.')) done();
  };
  const remove = async (p) => {
    const pv = await act(() => api(`/partner/providers/${p.id}/deletion-preview`));
    if (!pv || pv === true) return;
    const alt = pv.alternatives || [];
    const uso = [pv.liveActivations && `${pv.liveActivations} TV(s) em uso`, pv.codes && `${pv.codes} código(s)`, pv.pools && `${pv.pools} grupo(s) de servidores`].filter(Boolean).join(', ');
    const r = await dialog({
      title: 'Excluir servidor', danger: true, confirmLabel: 'Excluir',
      body: <><p className="modal-text">{uso ? `Em uso por: ${uso}.` : 'Nenhuma TV ou código usa este servidor.'}</p>{pv.warning && <p className="modal-text modal-warn">{pv.warning}</p>}</>,
      fields: [
        ...(alt.length ? [{ name: 'replacementProviderId', label: 'Mover o que usa este servidor para', type: 'select', required: !!pv.replacementRecommended, value: '', options: [['', 'Não mover (sem substituto)'], ...alt.map((a) => [a.id, a.name])] }] : []),
        { name: 'confirmation', label: `Para confirmar, digite: ${p.name}`, required: true },
        { name: 'reason', label: 'Motivo (opcional)', maxLength: 400 },
      ],
    });
    if (!r) return;
    const body = { confirmation: r.confirmation.trim(), reason: r.reason || undefined, replacementProviderId: r.replacementProviderId || null, ...(!r.replacementProviderId && pv.liveActivations ? { force: true } : {}) };
    if (await act(() => api(`/partner/providers/${p.id}`, { method: 'DELETE', body }), 'Servidor excluído.')) done();
  };

  return (
    <section className="page">
      <PageHead title="Servidores (DNS)"><button className="btn primary" type="button" onClick={create}><Icon name="plus" />Novo servidor</button></PageHead>
      <LoadError error={d.error} onRetry={d.reload} />
      <DataTable loading={d.loading} cols={5} head={<><th>Nome</th><th>Endereço</th><th>Prioridade</th><th>Status</th><th className="actions" /></>}
        empty={d.data && !rows.length && <Empty icon="server" title="Nenhum servidor cadastrado" text='Use "Novo servidor" para cadastrar o DNS do seu provedor de conteúdo.' />}>
        {rows.map((p) => (
          <tr key={p.id}>
            <td><b>{p.name}</b></td><td className="mono wrap">{p.baseUrl || '—'}</td><td>{p.priority ?? '—'}</td>
            <td><Badge status={p.status === 'disabled' ? 'blocked' : 'active'} label={p.status === 'disabled' ? 'Desativado' : 'Ativo'} /></td>
            <td className="actions"><RowActions items={[{ label: 'Editar', onClick: () => edit(p) }, { label: p.status === 'disabled' ? 'Ativar' : 'Desativar', onClick: () => toggle(p) }, { label: 'Excluir', danger: true, onClick: () => remove(p) }]} /></td>
          </tr>
        ))}
      </DataTable>
    </section>
  );
}

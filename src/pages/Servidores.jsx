import { Icon } from '../icons.jsx';
import { api, errMsg, notifyChanged } from '../lib/api.js';
import { Badge, CopyButton, DataTable, Empty, LoadError, PageHead, RowActions, useLoad, useUi } from '../ui.jsx';

const needsStock = (me) => me?.kind === 'reseller' || me?.kind === 'both';
const liveCode = (c) => c.status !== 'revoked' && !c.revokedAt;

/** Carrega servidores, códigos e (para revenda com estoque) as durações de licença disponíveis. */
export async function loadServersAndCodes() {
  const [prov, codes, me] = await Promise.all([api('/partner/providers'), api('/partner/codes'), api('/partner/me')]);
  const balances = needsStock(me) ? (await api('/partner/stock', { query: { pageSize: 1 } }).catch(() => ({ balances: [] }))).balances || [] : [];
  return { providers: prov.data || [], codes: codes.data || [], needsStock: needsStock(me), balances };
}

const codeField = (v = '') => ({ name: 'code', label: 'Código de ativação (opcional)', value: v, minLength: 4, maxLength: 12, placeholder: 'Deixe vazio para gerar automático',
  hint: 'De 4 a 12 letras ou números, sem espaços. Vazio = o sistema gera 4 ou 6 números. Não pode repetir, nem de códigos já excluídos.' });
const licenseField = (balances, v = '') => ({ name: 'licenseMonths', label: 'Licença que cada ativação consome', type: 'select', required: true, value: v,
  options: [['', 'Escolha…'], ...balances.map((b) => [String(b.months), `${b.months} ${b.months === 1 ? 'mês' : 'meses'} (${b.quantity} no estoque)`])] });

/**
 * Servidores (DNS) da revenda. Aqui NÃO existe failover: cada DNS tem o seu próprio código e cada código tem um único DNS.
 * Se o DNS cair, use "Trocar DNS": o endereço muda, o código continua o mesmo e os clientes passam a receber o novo.
 */
export default function Servidores() {
  const d = useLoad(loadServersAndCodes);
  const rows = d.data?.providers || [], codes = d.data?.codes || [];
  const codeOf = (p) => codes.find((c) => c.providerId === p.id && liveCode(c));
  const { dialog, act, toast } = useUi();
  const done = () => { notifyChanged(); d.reload(); };

  const checkCode = async (code) => {
    if (!code) return null;
    try { const c = await api('/partner/codes/check', { query: { code } }); return c.valid && c.available ? null : c.message; }
    catch (ex) { return errMsg(ex); }
  };
  const showCode = (k, title) => dialog({ title, hideCancel: true, confirmLabel: 'Fechar',
    body: <><p className="modal-text">O código de ativação deste DNS é:</p><p className="mono link-box">{k.code}</p><CopyButton text={k.code} label="Copiar código" done="Código copiado." small={false} /></> });

  const create = async () => {
    if (d.data?.needsStock && !d.data.balances.length) { toast('Você não tem licenças no estoque. Lance licenças antes de cadastrar um DNS com código.', 'error'); return; }
    let vals = {};
    for (;;) {
      const r = await dialog({ title: 'Novo DNS', confirmLabel: 'Cadastrar',
        body: 'Cada DNS tem o seu próprio código. Se ele cair, você troca o endereço sem mudar o código.',
        fields: [
          { name: 'name', label: 'Nome', value: vals.name, required: true, minLength: 2, maxLength: 120, placeholder: 'Ex.: DNS principal' },
          { name: 'baseUrl', label: 'Endereço (DNS)', type: 'url', value: vals.baseUrl, required: true, minLength: 8, maxLength: 500, placeholder: 'http://servidor.exemplo.com:8080', inputMode: 'url' },
          codeField(vals.code),
          ...(d.data?.needsStock ? [licenseField(d.data.balances, vals.licenseMonths)] : []),
        ] });
      if (!r) return;
      const code = (r.code || '').trim().toUpperCase();
      const problem = await checkCode(code);
      if (problem) { toast(problem, 'error'); vals = r; continue; }
      const p = await act(() => api('/partner/providers', { method: 'POST', body: { name: r.name.trim(), baseUrl: r.baseUrl.trim(), priority: 0, status: 'active' } }));
      if (!p || p === true) return;
      const k = await act(() => api('/partner/codes', { method: 'POST', body: { providerId: p.id, ...(code ? { code } : {}), ...(r.licenseMonths ? { licenseMonths: Number(r.licenseMonths) } : {}) } }));
      done();
      if (k && k !== true) await showCode(k, 'DNS cadastrado');
      else toast('DNS cadastrado, mas o código não foi criado. Use "Gerar código" na linha dele.', 'error');
      return;
    }
  };
  const makeCode = async (p) => {
    const r = await dialog({ title: `Gerar código para ${p.name}`, confirmLabel: 'Gerar', fields: [codeField(), ...(d.data?.needsStock ? [licenseField(d.data.balances)] : [])] });
    if (!r) return;
    const code = (r.code || '').trim().toUpperCase();
    const problem = await checkCode(code);
    if (problem) { toast(problem, 'error'); return; }
    const k = await act(() => api('/partner/codes', { method: 'POST', body: { providerId: p.id, ...(code ? { code } : {}), ...(r.licenseMonths ? { licenseMonths: Number(r.licenseMonths) } : {}) } }));
    done();
    if (k && k !== true) await showCode(k, 'Código criado');
  };
  // Troca o endereço do MESMO DNS: o código e as TVs ativadas continuam, só o destino muda.
  const swap = async (p) => {
    const c = codeOf(p);
    const r = await dialog({ title: `Trocar DNS de ${p.name}`, confirmLabel: 'Trocar DNS',
      body: <><p className="modal-text">Use quando o DNS cair. Informe o novo endereço: {c ? <>o código <b className="mono">{c.code}</b> continua o mesmo e </> : null}os clientes passam a receber o novo DNS.</p><p className="modal-text muted">Endereço atual: <span className="mono wrap">{p.baseUrl}</span></p></>,
      fields: [{ name: 'baseUrl', label: 'Novo endereço (DNS)', type: 'url', required: true, minLength: 8, maxLength: 500, placeholder: 'http://novo-servidor.exemplo.com:8080', inputMode: 'url' }] });
    if (!r) return;
    const baseUrl = r.baseUrl.trim();
    if (baseUrl === p.baseUrl) { toast('Esse já é o endereço atual deste DNS.', 'error'); return; }
    if (await act(() => api(`/partner/providers/${p.id}`, { method: 'PATCH', body: { baseUrl } }), 'DNS trocado. Os clientes já recebem o novo endereço.')) done();
  };
  const rename = async (p) => {
    const r = await dialog({ title: 'Renomear DNS', confirmLabel: 'Salvar', fields: [{ name: 'name', label: 'Nome', value: p.name, required: true, minLength: 2, maxLength: 120 }] });
    if (r && await act(() => api(`/partner/providers/${p.id}`, { method: 'PATCH', body: { name: r.name.trim() } }), 'Nome atualizado.')) done();
  };
  const toggle = async (p) => {
    const off = p.status !== 'disabled';
    if (off) {
      const r = await dialog({ title: 'Desativar DNS', danger: true, confirmLabel: 'Desativar', body: 'Enquanto estiver desativado, os clientes deste código não recebem conteúdo. Se o DNS caiu, prefira "Trocar DNS".' , fields: [] });
      if (!r) return;
    }
    if (await act(() => api(`/partner/providers/${p.id}`, { method: 'PATCH', body: { status: off ? 'disabled' : 'active' } }), off ? 'DNS desativado.' : 'DNS ativado.')) done();
  };
  const remove = async (p) => {
    const pv = await act(() => api(`/partner/providers/${p.id}/deletion-preview`));
    if (!pv || pv === true) return;
    if (pv.liveActivations > 0) {
      await dialog({ title: 'Este DNS está em uso', hideCancel: true, confirmLabel: 'Entendi', body: `${pv.liveActivations} TV(s) usam o código deste DNS. Para não deixar os clientes sem conteúdo, use "Trocar DNS" e informe o novo endereço.` });
      return;
    }
    const r = await dialog({ title: 'Excluir DNS', danger: true, confirmLabel: 'Excluir', body: pv.warning || 'Nenhuma TV usa este DNS.',
      fields: [{ name: 'confirmation', label: `Para confirmar, digite: ${p.name}`, required: true }, { name: 'reason', label: 'Motivo (opcional)', maxLength: 400 }] });
    if (r && await act(() => api(`/partner/providers/${p.id}`, { method: 'DELETE', body: { confirmation: r.confirmation.trim(), reason: r.reason || undefined, replacementProviderId: null } }), 'DNS excluído.')) done();
  };

  return (
    <section className="page">
      <PageHead title="Servidores (DNS)"><button className="btn primary" type="button" onClick={create}><Icon name="plus" />Novo DNS</button></PageHead>
      <p className="muted">Cada DNS tem o seu próprio código e cada código tem um único DNS. Se o DNS cair, use <b>Trocar DNS</b>: o código continua o mesmo e os clientes passam a receber o novo endereço.</p>
      <LoadError error={d.error} onRetry={d.reload} />
      <DataTable loading={d.loading} cols={4} head={<><th>Nome</th><th>Endereço (DNS)</th><th>Código</th><th>Status</th><th className="actions" /></>}
        empty={d.data && !rows.length && <Empty icon="server" title="Nenhum DNS cadastrado" text='Use "Novo DNS": ele já nasce com o seu próprio código de ativação.' />}>
        {rows.map((p) => {
          const c = codeOf(p);
          return (
            <tr key={p.id}>
              <td><b>{p.name}</b></td><td className="mono wrap">{p.baseUrl || '—'}</td>
              <td>{c ? <span className="row-actions"><b className="mono">{c.code}</b><CopyButton text={c.code} label="Copiar" done="Código copiado." className="ghost" /></span> : <span className="muted">Sem código</span>}</td>
              <td><Badge status={p.status === 'disabled' ? 'blocked' : 'active'} label={p.status === 'disabled' ? 'Desativado' : 'Ativo'} /></td>
              <td className="actions"><span className="row-actions">
                <button type="button" className="btn small" onClick={() => swap(p)}><Icon name="refresh-cw" className="icon--sm" />Trocar DNS</button>
                <RowActions items={[!c && { label: 'Gerar código', onClick: () => makeCode(p) }, { label: 'Renomear', onClick: () => rename(p) }, { label: p.status === 'disabled' ? 'Ativar' : 'Desativar', onClick: () => toggle(p) }, { label: 'Excluir', danger: true, onClick: () => remove(p) }]} />
              </span></td>
            </tr>
          );
        })}
      </DataTable>
    </section>
  );
}

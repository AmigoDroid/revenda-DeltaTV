import { Icon } from '../icons.jsx';
import { api, errMsg, notifyChanged } from '../lib/api.js';
import { fmtDay } from '../lib/format.js';
import { loadServersAndCodes } from './Servidores.jsx';
import { Badge, CopyButton, DataTable, Empty, LoadError, PageHead, RowActions, useLoad, useUi } from '../ui.jsx';

/** Códigos de ativação da revenda (criar, ver, editar, revogar, excluir). */
export default function Codigos() {
  const d = useLoad(loadServersAndCodes);
  const rows = d.data?.codes || [], providers = d.data?.providers || [];
  const isLive = (c) => c.status !== 'revoked' && !c.revokedAt;
  // Cada DNS tem um único código: só aparecem aqui os DNS que ainda não têm código vivo.
  const freeProviders = providers.filter((p) => !rows.some((c) => c.providerId === p.id && isLive(c)));
  const { dialog, confirm, act, toast } = useUi();
  const done = () => notifyChanged();

  const fields = (c = {}) => [
    ...(c.id
      ? [{ name: 'codeShown', label: 'Código', value: c.code, readOnly: true },
         { name: 'dnsShown', label: 'DNS', value: c.provider?.name || '—', readOnly: true, hint: 'O DNS de um código não muda. Se ele cair, use "Trocar DNS" em Servidores (DNS): o código continua o mesmo.' }]
      : [{ name: 'providerId', label: 'DNS deste código', type: 'select', required: true, value: '', options: [['', 'Escolha o DNS…'], ...freeProviders.map((p) => [p.id, p.name])], hint: 'Cada DNS tem um único código.' },
         { name: 'code', label: 'Código (opcional)', minLength: 4, maxLength: 12, value: c.code || '', placeholder: 'Vazio = gerar automático', hint: 'De 4 a 12 letras ou números. Vazio = o sistema gera 4 ou 6 números. Não pode repetir.' }]),
    { name: 'label', label: 'Apelido', value: c.label, maxLength: 120, placeholder: 'Ex.: Clientes de Bacabal' },
    { name: 'maxActivations', label: 'Limite de ativações (vazio = sem limite)', type: 'number', min: 1, step: 1, value: c.maxActivations ?? '' },
    { name: 'expiresAt', label: 'Validade do código', type: 'date', value: c.expiresAt?.slice(0, 10) },
    d.data?.needsStock
      ? { name: 'licenseMonths', label: 'Licença que cada ativação consome', type: 'select', required: true, value: c.licenseMonths ? String(c.licenseMonths) : '', hint: 'Só vale para novas ativações.',
          options: [['', 'Escolha…'], ...(d.data.balances || []).map((b) => [String(b.months), `${b.months} ${b.months === 1 ? 'mês' : 'meses'} (${b.quantity} no estoque)`])] }
      : { name: 'licenseMonths', label: 'Meses de licença por ativação', type: 'number', min: 1, max: 120, step: 1, value: c.licenseMonths ?? '', hint: 'Só vale para novas ativações.' },
  ];
  const toBody = (r, isNew) => ({
    ...(isNew && r.code?.trim() ? { code: r.code.trim().toUpperCase() } : {}),
    label: r.label?.trim() || undefined, ...(isNew ? { providerId: r.providerId } : {}),
    maxActivations: r.maxActivations ? Number(r.maxActivations) : null,
    expiresAt: r.expiresAt ? new Date(`${r.expiresAt}T23:59:59`).toISOString() : null,
    licenseMonths: r.licenseMonths ? Number(r.licenseMonths) : null,
  });
  const create = async () => {
    if (!freeProviders.length) { toast('Todos os seus DNS já têm código. Cadastre um novo DNS em Servidores (DNS): cada DNS tem o seu próprio código.', 'error'); return; }
    let vals = {};
    for (;;) {
      const r = await dialog({ title: 'Novo código', confirmLabel: 'Criar', fields: fields(vals) });
      if (!r) return;
      const code = (r.code || '').trim().toUpperCase();
      if (code) {
        let msg = null;
        try { const c = await api('/partner/codes/check', { query: { code } }); if (!c.valid || !c.available) msg = c.message; } catch (ex) { msg = errMsg(ex); }
        if (msg) { toast(msg, 'error'); vals = r; continue; }
      }
      if (await act(() => api('/partner/codes', { method: 'POST', body: toBody(r, true) }), 'Código criado.')) done();
      return;
    }
  };
  const edit = async (c) => {
    const r = await dialog({ title: 'Editar código', confirmLabel: 'Salvar', fields: fields(c) });
    if (r && await act(() => api(`/partner/codes/${c.id}`, { method: 'PATCH', body: toBody(r, false) }), 'Código atualizado.')) done();
  };
  const revoke = async (c) => {
    if (await confirm(`${c.code} deixa de aceitar novas ativações. As TVs já ativadas continuam como estão.`, { title: 'Revogar código', danger: true, confirmLabel: 'Revogar' })
      && await act(() => api(`/partner/codes/${c.id}/revoke`, { method: 'POST' }), 'Código revogado.')) done();
  };
  const remove = async (c) => {
    const pv = await act(() => api(`/partner/codes/${c.id}/deletion-preview`));
    if (!pv || pv === true) return;
    const r = await dialog({
      title: 'Excluir código', danger: true, confirmLabel: 'Excluir',
      body: pv.liveActivations ? `${pv.liveActivations} TV(s) usam este código.` : 'Nenhuma TV ativa usa este código.',
      fields: [{ name: 'confirmation', label: `Para confirmar, digite: ${c.code}`, required: true }, { name: 'reason', label: 'Motivo (opcional)', maxLength: 400 }],
    });
    if (r && await act(() => api(`/partner/codes/${c.id}`, { method: 'DELETE', body: { confirmation: r.confirmation.trim(), reason: r.reason || undefined, ...(pv.liveActivations ? { force: true } : {}) } }), 'Código excluído.')) done();
  };

  return (
    <section className="page">
      <PageHead title="Códigos de ativação"><button className="btn primary" type="button" onClick={create}><Icon name="plus" />Novo código</button></PageHead>
      <LoadError error={d.error} onRetry={d.reload} />
      <DataTable loading={d.loading} cols={6} head={<><th>Código</th><th>DNS</th><th>Ativações</th><th>Validade</th><th>Status</th><th className="actions" /></>}
        empty={d.data && !rows.length && <Empty icon="ticket" title="Nenhum código criado" text="O cliente digita o código no app para ativar a TV na sua revenda." />}>
        {rows.map((c) => {
          const revoked = c.status === 'revoked' || !!c.revokedAt;
          return (
            <tr key={c.id}>
              <td><div className="cell-person"><b className="mono">{c.code}</b>{c.label && <small>{c.label}</small>}</div></td>
              <td>{c.provider?.name || <span className="muted">—</span>}</td>
              <td>{c.activationCount ?? 0}{c.maxActivations ? ` / ${c.maxActivations}` : ''}</td>
              <td>{c.expiresAt ? fmtDay(c.expiresAt) : <span className="muted">Sem validade</span>}</td>
              <td><Badge status={revoked ? 'blocked' : 'active'} label={revoked ? 'Revogado' : 'Ativo'} /></td>
              <td className="actions"><span className="row-actions"><CopyButton text={c.code} label="Copiar" done="Código copiado." className="ghost" />
                <RowActions items={[{ label: 'Editar', onClick: () => edit(c) }, !revoked && { label: 'Revogar', onClick: () => revoke(c) }, { label: 'Excluir', danger: true, onClick: () => remove(c) }]} /></span></td>
            </tr>
          );
        })}
      </DataTable>
    </section>
  );
}

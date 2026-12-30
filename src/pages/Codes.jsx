import { useRef } from 'react';
import { rp } from '../api.js';
import { day } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, CopyButton, Page, RowActions, Table, useLoad, useUi } from '../ui.jsx';
import { STATE, stateOf } from './DnsHealth.jsx';
import { MoreCodes, ownCodes } from './MoreCodes.jsx';
import { removeDns } from './removeDns.js';
import TrialGenerator from './TrialGenerator.jsx';
import TrialHistory from './TrialHistory.jsx';

/** No Revenda Pro cada DNS tem um código: tudo numa tabela só. */
export default function Codes() {
  const panelsRef = useRef(null);
  const { form, run, toast, openDrawer } = useUi();
  const list = useLoad(async () => {
    const [providers, codes, trial] = await Promise.all([rp('/providers'), rp('/codes'), rp('/trial-generators').catch(() => null)]);
    const live = codes.data.filter((c) => c.status !== 'revoked' && !c.revokedAt);
    const gens = new Map((trial?.generators || []).filter((g) => g.trialConfigured !== false).map((g) => [g.providerId, g]));
    panelsRef.current = trial ? { panels: trial.panels } : null;
    const rows = providers.data.map((p) => ({ id: p.id, provider: p, ...ownCodes(live, p.id), trial: gens.get(p.id) || null }));
    // Códigos que ficaram sem DNS (servidor excluído sem substituto) continuam visíveis para exclusão.
    const orphans = live.filter((c) => !providers.data.some((p) => p.id === c.providerId)).map((c) => ({ id: c.id, provider: null, code: c }));
    return [...rows, ...orphans];
  });

  // Situação de cada DNS, a mesma da aba Saúde. Sem ela, a tabela continua igual.
  const health = useLoad(() => rp('/dns-health').catch(() => null));
  const stateBadge = (id) => {
    const h = health.data?.providers?.find((x) => x.id === id);
    if (!h) return null;
    const [label, tone] = STATE[stateOf(h)] || STATE.unknown;
    return <a href="#/codigos/saude" title="Ver na Saúde da DNS"><Badge tone={tone}>{label}</Badge></a>;
  };

  const editServer = async (p) => {
    if (await form({
      title: p ? 'Editar DNS' : 'Novo DNS',
      fields: [
        { name: 'name', label: 'Nome', value: p?.name || '', required: true, minLength: 2, maxLength: 120 },
        { name: 'baseUrl', label: 'Endereço (DNS)', value: p?.baseUrl || '', required: true, maxLength: 500, placeholder: 'http://servidor.com:8080' },
        ...(p ? [{ name: 'status', label: 'Situação', value: p.status, options: [['active', 'Ativo'], ['disabled', 'Desativado']] }] : []),
      ],
      onSubmit: (v) => rp(p ? `/providers/${p.id}` : '/providers', { method: p ? 'PATCH' : 'POST', body: { name: v.name.trim(), baseUrl: v.baseUrl.trim(), ...(p ? { status: v.status } : {}) } }),
    })) list.reload();
  };
  const removeServer = async (p) => { if (await removeDns({ form, run, toast }, p)) list.reload(); };

  const trialSetup = (r) => openDrawer({
    kicker: 'Gerador de teste', title: r.provider.name, meta: r.provider.baseUrl,
    body: ({ close }) => <TrialGenerator provider={r.provider} current={r.trial} panels={panelsRef.current?.panels} close={close} onSaved={list.reload} />,
  });

  const codeFields = (c) => [
    { name: 'label', label: 'Apelido (opcional)', value: c?.label || '', maxLength: 120 },
    { name: 'maxActivations', label: 'Limite de ativações (vazio = sem limite)', type: 'number', min: 1, step: 1, value: c?.maxActivations ?? '' },
    { name: 'expiresAt', label: 'Validade (vazio = sem validade)', type: 'date', value: c?.expiresAt?.slice(0, 10) || '' },
  ];
  const codeBody = (v) => ({
    label: v.label.trim(), maxActivations: v.maxActivations ? Number(v.maxActivations) : null,
    expiresAt: v.expiresAt ? new Date(`${v.expiresAt}T23:59:59`).toISOString() : null,
  });
  const createCode = async (p) => {
    if (await form({
      title: `Código de ${p.name}`, submit: 'Criar código',
      fields: [{ name: 'code', label: 'Código (vazio = gerar automático)', minLength: 4, maxLength: 12, hint: 'De 4 a 12 letras ou números.' }, ...codeFields()],
      onSubmit: (v) => rp('/codes', { method: 'POST', body: { providerId: p.id, ...(v.code.trim() ? { code: v.code.trim().toUpperCase() } : {}), ...codeBody(v) } }),
    })) list.reload();
  };
  const editCode = async (c) => {
    if (await form({ title: `Editar código ${c.code}`, fields: codeFields(c), onSubmit: (v) => rp(`/codes/${c.id}`, { method: 'PATCH', body: codeBody(v) }) })) list.reload();
  };
  const removeCode = async (c) => {
    const info = await run(() => rp(`/codes/${c.id}/deletion-preview`));
    if (!info) return;
    if (await form({
      title: 'Apagar código?', submit: 'Sim, apagar', cancel: 'Não', danger: true,
      text: `Vai apagar o código ${c.code}. ${info.liveActivations ? `${info.liveActivations} TV(s) usam este código; novas ativações com ele serão impedidas.` : 'Nenhuma TV ativa usa este código.'}`,
      onSubmit: () => rp(`/codes/${c.id}`, { method: 'DELETE', body: { confirmation: c.code, ...(info.liveActivations ? { force: true } : {}) } }),
    })) list.reload();
  };

  return (
    <Page title="DNS e códigos" sub="Cadastre o DNS do seu servidor e crie o código dele. O cliente digita o código, o usuário e a senha no aplicativo."
      actions={<>
        <button type="button" className="btn" onClick={() => openDrawer({ kicker: 'Testes', title: 'Histórico de testes', body: () => <TrialHistory /> })}><Icon name="history" />Histórico de testes</button>
        <button type="button" className="btn primary" onClick={() => editServer()}><Icon name="plus" />Novo DNS</button>
      </>}>
      <Table load={list} rows={list.data || []} emptyIcon="server" emptyTitle="Nenhum DNS cadastrado" emptyText="Comece pelo botão Novo DNS." columns={[
        ['Servidor', (r) => r.provider ? <div className="cell-person"><b>{r.provider.name}</b>{r.provider.status === 'disabled' ? <Badge tone="bad">Desativado</Badge> : stateBadge(r.provider.id)}</div> : <span className="muted">Sem DNS</span>],
        ['Endereço', (r) => <span className="mono">{r.provider?.baseUrl || '—'}</span>],
        ['Código', (r) => r.code
          ? <><span className="btn-row"><b className="code">{r.code.code}</b><CopyButton text={r.code.code} label="" aria={`Copiar código ${r.code.code}`} className="small ghost" /></span><MoreCodes codes={r.more} /></>
          : <button type="button" className="btn small primary" onClick={() => createCode(r.provider)}>Criar código</button>],
        ['Ativações', (r) => r.code ? `${r.code.activationCount ?? 0}${r.code.maxActivations ? ` / ${r.code.maxActivations}` : ''}` : '—'],
        ['Validade', (r) => r.code?.expiresAt ? day(r.code.expiresAt) : '—'],
        ['Teste grátis', (r) => !r.provider ? '—' : r.trial
          ? <button type="button" className="btn small ghost" onClick={() => trialSetup(r)}>{r.trial.lastError ? <Badge tone="bad">Com erro</Badge> : r.trial.enabled ? <Badge tone="ok">{r.trial.hours} h · ligado</Badge> : <Badge>Desligado</Badge>}</button>
          : <button type="button" className="btn small" onClick={() => trialSetup(r)}><Icon name="zap" />Configurar</button>],
        ['Ações', (r) => <RowActions items={[
          r.provider && { label: 'Editar DNS', onClick: () => editServer(r.provider) },
          r.code && { label: 'Editar código', onClick: () => editCode(r.code) },
          r.provider && { label: 'Gerador de teste', onClick: () => trialSetup(r) },
          r.code && { label: 'Excluir código', danger: true, onClick: () => removeCode(r.code) },
          ...(r.more || []).flatMap((c) => [{ label: `Editar código ${c.code}`, onClick: () => editCode(c) }, { label: `Excluir código ${c.code}`, danger: true, onClick: () => removeCode(c) }]),
          r.provider && { label: 'Excluir DNS', danger: true, onClick: () => removeServer(r.provider) },
        ]} />],
      ]} />
    </Page>
  );
}

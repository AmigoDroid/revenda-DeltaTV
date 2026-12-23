import { useRef } from 'react';
import { rp } from '../api.js';
import { day } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, CopyButton, Page, RowActions, Table, useLoad, useUi } from '../ui.jsx';
import TrialGenerator from './TrialGenerator.jsx';
import PanelRenew from './PanelRenew.jsx';
import PanelClients from './PanelClients.jsx';
import TrialHistory from './TrialHistory.jsx';

/** No Revenda Pro cada DNS tem um código: tudo numa tabela só. */
export default function Codes() {
  const panelsRef = useRef(null);
  const { form, run, openDrawer } = useUi();
  const list = useLoad(async () => {
    const [providers, codes, trial] = await Promise.all([rp('/providers'), rp('/codes'), rp('/trial-generators').catch(() => null)]);
    const live = codes.data.filter((c) => c.status !== 'revoked' && !c.revokedAt);
    const gens = new Map((trial?.generators || []).map((g) => [g.providerId, g]));
    panelsRef.current = trial ? { panels: trial.panels, renewTypes: trial.renewTypes } : null;
    const rows = providers.data.map((p) => ({ id: p.id, provider: p, code: live.find((c) => c.providerId === p.id), trial: gens.get(p.id)?.trialConfigured === false ? null : gens.get(p.id) || null, renew: gens.get(p.id)?.renew || null }));
    // Códigos que ficaram sem DNS (servidor excluído sem substituto) continuam visíveis para exclusão.
    const orphans = live.filter((c) => !providers.data.some((p) => p.id === c.providerId)).map((c) => ({ id: c.id, provider: null, code: c }));
    return [...rows, ...orphans];
  });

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
  const removeServer = async (p) => {
    const info = await run(() => rp(`/providers/${p.id}/deletion-preview`));
    if (!info) return;
    const others = info.alternatives || [];
    if (await form({
      title: 'Apagar DNS?', submit: 'Sim, apagar', cancel: 'Não', danger: true,
      text: `Vai apagar o DNS "${p.name}". ${info.liveActivations} TV(s) e ${info.codes} código(s) usam ele. ${info.warning || ''}`,
      fields: [
        ...(others.length ? [{ name: 'replacement', label: 'Mover TVs e código para', value: others[0].id, options: [...others.map((o) => [o.id, o.name]), ['', 'Não mover (as TVs podem perder acesso)']] }] : []),
      ],
      onSubmit: (v) => rp(`/providers/${p.id}`, { method: 'DELETE', body: { confirmation: p.name, replacementProviderId: v.replacement || null, force: !v.replacement } }),
    })) list.reload();
  };

  const trialSetup = (r) => openDrawer({
    kicker: 'Gerador de teste', title: r.provider.name, meta: r.provider.baseUrl,
    body: ({ close }) => <TrialGenerator provider={r.provider} current={r.trial} panels={panelsRef.current?.panels} close={close} onSaved={list.reload} />,
  });

  const renewSetup = (r) => openDrawer({
    kicker: 'Renovação no painel IPTV', title: r.provider.name, meta: r.provider.baseUrl,
    body: ({ close }) => <PanelRenew provider={r.provider} current={r.renew} types={panelsRef.current?.renewTypes} close={close} onSaved={list.reload} />,
  });

  const panelClients = (r) => openDrawer({ kicker: 'Clientes do painel IPTV', title: r.provider.name, meta: 'Lista lida agora do painel.', body: () => <PanelClients provider={r.provider} /> });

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
        ['Servidor', (r) => r.provider ? <div className="cell-person"><b>{r.provider.name}</b>{r.provider.status === 'disabled' && <Badge tone="bad">Desativado</Badge>}</div> : <span className="muted">Sem DNS</span>],
        ['Endereço', (r) => <span className="mono">{r.provider?.baseUrl || '—'}</span>],
        ['Código', (r) => r.code
          ? <span className="btn-row"><b className="code">{r.code.code}</b><CopyButton text={r.code.code} label="" aria={`Copiar código ${r.code.code}`} className="small ghost" /></span>
          : <button type="button" className="btn small primary" onClick={() => createCode(r.provider)}>Criar código</button>],
        ['Ativações', (r) => r.code ? `${r.code.activationCount ?? 0}${r.code.maxActivations ? ` / ${r.code.maxActivations}` : ''}` : '—'],
        ['Validade', (r) => r.code?.expiresAt ? day(r.code.expiresAt) : '—'],
        ['Teste grátis', (r) => !r.provider ? '—' : r.trial
          ? <button type="button" className="btn small ghost" onClick={() => trialSetup(r)}>{r.trial.lastError ? <Badge tone="bad">Com erro</Badge> : r.trial.enabled ? <Badge tone="ok">{r.trial.hours} h · ligado</Badge> : <Badge>Desligado</Badge>}</button>
          : <button type="button" className="btn small" onClick={() => trialSetup(r)}><Icon name="zap" />Configurar</button>],
        ['Renovar no painel', (r) => !r.provider ? '—' : r.renew?.configured
          ? <span className="pc-cell"><button type="button" className="btn small ghost" onClick={() => renewSetup(r)}><Badge tone="ok">Automático</Badge></button>{r.renew.type === 'neey' && <button type="button" className="btn small" onClick={() => panelClients(r)}><Icon name="users" />Clientes</button>}</span>
          : <button type="button" className="btn small" onClick={() => renewSetup(r)}><Icon name="history" />Configurar</button>],
        ['Ações', (r) => <RowActions items={[
          r.provider && { label: 'Editar DNS', onClick: () => editServer(r.provider) },
          r.code && { label: 'Editar código', onClick: () => editCode(r.code) },
          r.provider && { label: 'Gerador de teste', onClick: () => trialSetup(r) },
          r.provider && { label: 'Renovação no painel IPTV', onClick: () => renewSetup(r) },
          r.provider && r.renew?.type === 'neey' && { label: 'Clientes do painel IPTV', onClick: () => panelClients(r) },
          r.code && { label: 'Excluir código', danger: true, onClick: () => removeCode(r.code) },
          r.provider && { label: 'Excluir DNS', danger: true, onClick: () => removeServer(r.provider) },
        ]} />],
      ]} />
    </Page>
  );
}

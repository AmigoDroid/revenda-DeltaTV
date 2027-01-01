import { useEffect } from 'react';
import { rp } from '../api.js';
import { day, money } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, CopyButton, LoadError, Page, RowActions, useLoad, useUi } from '../ui.jsx';
import PanelIcon, { iconOf } from './PanelIcon.jsx';
import { MoreCodes, ownCodes } from './MoreCodes.jsx';
import { removeDns } from './removeDns.js';
import TrialGenerator from './TrialGenerator.jsx';
import PanelDns from './PanelDns.jsx';
import PanelSummary from './PanelStats.jsx';
import { day as dueDay, ExtraBadge, ExtraPay, ExtraStrip, isLocked } from './PanelExtra.jsx';
import PanelForm, { removePanel } from './PanelForm.jsx';
import SigmaPanels, { sigmaPanelForm } from './SigmaPanels.jsx';
import TrialHistory from './TrialHistory.jsx';
import PanelIntegration from './PanelIntegration.jsx';
import { useFeature } from '../features.jsx';

/** Painéis IPTV da revenda, cada um com os DNS dele. Cada DNS tem um código, que o cliente digita no aplicativo. */
export default function Panels({ sub }) {
  const { form, run, toast, openDrawer } = useUi();
  const canTest = useFeature('teste-integracao');
  const canResidential = useFeature('integracao-sigma');
  const list = useLoad(async () => {
    const [providers, codes, iptv, trial, sigma] = await Promise.all([rp('/providers'), rp('/codes'), rp('/panels'), rp('/trial-generators').catch(() => null), canResidential ? rp('/panels/integracao-sigma').catch(() => null) : null]);
    const live = codes.data.filter((c) => c.status !== 'revoked' && !c.revokedAt);
    const gens = new Map((trial?.generators || []).filter((g) => g.trialConfigured !== false).map((g) => [g.providerId, g]));
    const dns = providers.data.map((p) => ({ id: p.id, provider: p, ...ownCodes(live, p.id), trial: gens.get(p.id) || null }));
    const byId = new Map(dns.map((d) => [d.id, d]));
    const used = new Set([...iptv.panels, ...(sigma?.panels || [])].flatMap((p) => (p.dns || []).map((d) => d.id)));
    return { providers: providers.data, types: iptv.types, extra: iptv.extra, trialPanels: trial?.panels, panels: iptv.panels.map((p) => ({ ...p, rows: p.dns.map((d) => byId.get(d.id)).filter(Boolean) })),
      sigma: sigma && { ...sigma, panels: sigma.panels.map((p) => ({ ...p, sigma: true, label: 'Sigma', dns: p.dns || [], rows: (p.dns || []).map((d) => byId.get(d.id)).filter(Boolean) })) },
      loose: dns.filter((d) => !used.has(d.id)),
      // Códigos que ficaram sem DNS (servidor excluído sem substituto) continuam visíveis para exclusão.
      orphans: live.filter((c) => !byId.has(c.providerId)) };
  }, [canResidential]);
  const panels = list.data?.panels || [];
  const every = [...panels, ...(list.data?.sigma?.panels || [])]; // os Sigma guardam a ligação com o DNS em outro lugar
  const place = async (dnsId, from, to) => {
    if (from?.sigma && from.id !== to?.id) await rp(`/panels/integracao-sigma/paineis/${from.id}/dns`, { method: 'PUT', body: { providerId: dnsId, on: false } });
    if ((from && !from.sigma && to?.sigma) || (to && !to.sigma) || (from && !from.sigma && !to)) await rp(`/providers/${dnsId}/panel`, { method: 'PUT', body: { panelId: to && !to.sigma ? to.id : null } });
    if (to?.sigma) await rp(`/panels/integracao-sigma/paineis/${to.id}/dns`, { method: 'PUT', body: { providerId: dnsId, on: true } });
  };
  const changed = () => { list.reload(); window.dispatchEvent(new Event('panel-config')); };

  const editServer = async (p, panel = null, preset = null) => {
    let made;
    if (await form({
      title: p ? 'Editar DNS' : panel ? `Novo DNS em ${panel.name}` : 'Novo DNS',
      fields: [
        { name: 'name', label: 'Nome', value: p?.name || preset?.name || '', required: true, minLength: 2, maxLength: 120 },
        { name: 'baseUrl', label: 'Endereço (DNS)', value: p?.baseUrl || preset?.baseUrl || '', required: true, maxLength: 500, placeholder: 'http://servidor.com:8080' },
        ...(!p && !panel && every.length ? [{ name: 'panelId', label: 'Painel', value: every[0].id, options: [...every.map((x) => [x.id, x.name]), ['', 'Sem painel']] }] : []),
        ...(p ? [{ name: 'status', label: 'Situação', value: p.status, options: [['active', 'Ativo'], ['disabled', 'Desativado']] }] : []),
      ],
      onSubmit: async (v) => {
        const body = { name: v.name.trim(), baseUrl: v.baseUrl.trim(), ...(p ? { status: v.status } : {}) };
        // `made` guarda o DNS já criado: se só a ligação com o painel falhar, tentar de novo não cria outro.
        made = p ? await rp(`/providers/${p.id}`, { method: 'PATCH', body }) : made || await rp('/providers', { method: 'POST', body });
        const to = panel || every.find((x) => x.id === v.panelId);
        if (!p && to) await place(made.id, null, to);
      },
    })) { changed(); return true; }
    if (made) changed();
    return !!made;
  };
  const moveServer = async (r, current) => {
    const others = every.filter((x) => x.id !== current?.id);
    if (await form({
      title: `Painel do DNS ${r.provider.name}`, submit: 'Salvar',
      text: 'O painel é quem renova os clientes deste DNS quando o Pix é pago. As TVs não mudam.',
      fields: [{ name: 'panelId', label: 'Painel', value: others[0]?.id || '', options: [...others.map((x) => [x.id, x.name]), ...(current ? [['', 'Tirar do painel']] : [])] }],
      onSubmit: (v) => place(r.id, current, every.find((x) => x.id === v.panelId)),
    })) { toast('DNS atualizado.'); changed(); }
  };
  const panelForm = (panel = null, startDns = []) => openDrawer({
    kicker: panel ? 'Editar painel' : 'Novo painel', title: panel?.name || 'Adicionar painel', meta: panel ? panel.label : '',
    body: ({ close }) => <PanelForm key={panel?.id || 'novo'} panel={panel} extra={list.data.extra} types={list.data.types} dns={list.data.providers} panels={panels} startDns={startDns} close={close} onSaved={list.reload} onAddDns={(x, preset) => editServer(null, x, preset)} onSigma={canResidential ? () => sigmaPanelForm(form).then((ok) => ok && list.reload()) : undefined} />,
  });
  // Cada revenda tem 1 painel incluído. Do segundo em diante, avisa o custo antes de abrir o cadastro.
  const addPanel = async (startDns = []) => {
    const x = list.data?.extra;
    if (x && !x.canAdd) { await form({ title: panels.some((p) => p.billing?.state === 'pending') ? 'Falta pagar o painel anterior' : 'Você já tem o seu painel', text: x.reason, submit: 'Entendi', cancel: 'Fechar', fields: [], onSubmit: async () => {} }); return; }
    if (x?.paid && !(await form({
      title: 'Adicionar painel extra', submit: 'Continuar', cancel: 'Agora não', fields: [],
      text: `A sua conta tem 1 painel incluído. Cada painel a mais custa ${money(x.priceCents)} por mês, com vencimento todo dia ${x.dueDay}. O primeiro pagamento é ${money(x.first.amountCents)}, proporcional, e vale até ${dueDay(x.first.until)}. Você paga depois de cadastrar o painel.`,
      onSubmit: async () => {},
    }))) return;
    panelForm(null, startDns);
  };
  const payPanel = (panel) => openDrawer({ kicker: 'Painel extra', title: panel.name, meta: panel.label, body: () => <ExtraPay panel={panel} extra={list.data.extra} onPaid={changed} /> });
  const findDns = (panel) => openDrawer({ kicker: 'DNS do painel', title: panel.name, meta: panel.label, body: () => <PanelDns panel={panel} onAdd={(preset) => editServer(null, panel, preset)} onChanged={changed} /> });
  const testPanel = (panel) => openDrawer({ kicker: 'Teste de integração', title: panel.name, meta: panel.label, body: () => <PanelIntegration panel={panel} label={panel.label} /> });
  const dropPanel = async (panel) => { if (await removePanel(form, panel)) { toast('Painel removido.'); list.reload(); } };
  // Atalho vindo de outras telas: #/paineis/novo-painel
  useEffect(() => { if (sub === 'novo-painel' && list.data) { window.history.replaceState(null, '', '#/paineis'); window.dispatchEvent(new Event('hashchange')); /* sem isto o atalho só abre uma vez */ addPanel(); } }, [sub, !!list.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const removeServer = async (p) => { if (await removeDns({ form, run, toast }, p)) changed(); };

  const trialSetup = (r) => openDrawer({
    kicker: 'Gerador de teste', title: r.provider.name, meta: r.provider.baseUrl,
    body: ({ close }) => <TrialGenerator provider={r.provider} current={r.trial} panels={list.data?.trialPanels} close={close} onSaved={list.reload} />,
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

  const dnsRow = (r, panel = null) => (
    <div key={r.id} className={`pn-dns${r.provider.status === 'disabled' ? ' is-off' : ''}`}>
      <div className="pn-dns-who">
        <b><Icon name="server" className="icon--sm" />{r.provider.name}{r.provider.status === 'disabled' && <Badge tone="bad">Desativado</Badge>}</b>
        <span className="mono">{r.provider.baseUrl}</span>
      </div>
      <div className="pn-cell"><small>Código</small>{r.code
        ? <><span className="pn-code"><b className="code">{r.code.code}</b><CopyButton text={r.code.code} label="" aria={`Copiar código ${r.code.code}`} className="small ghost" /></span><MoreCodes codes={r.more} /></>
        : <button type="button" className="btn small primary" onClick={() => createCode(r.provider)}>Criar código</button>}</div>
      <div className="pn-cell"><small>TVs ativadas</small><span>{r.code ? `${r.code.activationCount ?? 0}${r.code.maxActivations ? ` de ${r.code.maxActivations}` : ''}` : '—'}{r.code?.expiresAt && <em> · código até {day(r.code.expiresAt)}</em>}</span></div>
      <div className="pn-cell"><small>Teste grátis</small><button type="button" className="pn-link" onClick={() => trialSetup(r)}>{!r.trial ? 'Configurar' : r.trial.lastError ? <Badge tone="bad">Com erro</Badge> : r.trial.enabled ? <Badge tone="ok">{r.trial.hours} h · ligado</Badge> : <Badge>Desligado</Badge>}</button></div>
      <div className="pn-dns-act">
        {!panel && (every.length
          ? <button type="button" className="btn small primary" onClick={() => moveServer(r)}>Colocar num painel</button>
          : <button type="button" className="btn small primary" onClick={() => addPanel([r.id])}>Adicionar o painel dele</button>)}
        <RowActions items={[
          { label: 'Editar DNS', onClick: () => editServer(r.provider) },
          r.code && { label: 'Editar código', onClick: () => editCode(r.code) },
          { label: 'Gerador de teste', onClick: () => trialSetup(r) },
          panel && { label: 'Mudar de painel', onClick: () => moveServer(r, panel) },
          r.code && { label: 'Excluir código', danger: true, onClick: () => removeCode(r.code) },
          ...(r.more || []).flatMap((c) => [{ label: `Editar código ${c.code}`, onClick: () => editCode(c) }, { label: `Excluir código ${c.code}`, danger: true, onClick: () => removeCode(c) }]),
          { label: 'Excluir DNS', danger: true, onClick: () => removeServer(r.provider) },
        ]} />
      </div>
    </div>
  );

  return (
    <Page title="Painéis" sub="Cadastre seus painéis IPTV e, dentro de cada um, os DNS dele."
      actions={<>
        <button type="button" className="btn" onClick={() => openDrawer({ kicker: 'Testes', title: 'Histórico de testes', body: () => <TrialHistory /> })}><Icon name="history" />Histórico de testes</button>
        <button type="button" className="btn" disabled={!list.data} onClick={() => editServer()}><Icon name="server" />Novo DNS</button>
        <button type="button" className="btn primary" disabled={!list.data} onClick={() => addPanel()}><Icon name="plus" />Adicionar painel</button>
      </>}>
      {list.error && <LoadError load={list} />}
      {!list.data && !list.error && <div className="cl-list" aria-busy="true">{[1, 2].map((i) => <div key={i} className="cl-card cl-skel"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>)}</div>}
      {list.data && <div className="pn-list">
        {!panels.length && !list.data.sigma?.panels.length && (
          <section className="pn-empty">
            <span><Icon name="layers" className="icon--xl" /></span>
            <h2>Adicione seu primeiro painel</h2>
            <p>Com o painel cadastrado, o DeltaTV renova o cliente nele quando o Pix é pago. Em vários tipos você também cria, edita e apaga clientes por aqui.</p>
            <button type="button" className="btn primary" onClick={() => addPanel()}><Icon name="plus" />Adicionar painel</button>
          </section>
        )}
        {panels.map((p) => (
          <section key={p.id} className="pn-card" aria-label={`Painel ${p.name}`}>
            <header className="pn-head">
              <PanelIcon {...iconOf(p)} size={48} />
              <div className="pn-who">
                <h2>{p.name}</h2>
                <div className="cl-tags"><Badge tone="info">{p.label}</Badge>{p.unreadable ? <Badge tone="bad">Digite o acesso de novo</Badge> : isLocked(p) ? null : p.rows.length ? <Badge tone="ok">Renova sozinho</Badge> : <Badge tone="warn">Sem DNS</Badge>}<ExtraBadge billing={p.billing} single={panels.length === 1} /></div>
                <small className="mono">{[p.host, p.userId].filter(Boolean).join(' · ')}</small>
              </div>
              <div className="cl-quick">
                {!isLocked(p) && <a className="btn small primary" href={`#/clientes-painel/${p.id}`}><Icon name="users" className="icon--sm" />Clientes</a>}
                <button type="button" className="btn small" onClick={() => panelForm(p)}><Icon name="pencil" className="icon--sm" />Editar e testar</button>
                {canTest && p.caps?.check && !p.unreadable && !isLocked(p) && <button type="button" className="btn small" onClick={() => testPanel(p)}><Icon name="activity" className="icon--sm" />Testar integração</button>}
                <button type="button" className="btn small ghost icon-only" aria-label={`Remover o painel ${p.name}`} title="Remover painel" onClick={() => dropPanel(p)}><Icon name="trash-2" className="icon--sm" /></button>
              </div>
            </header>
            <ExtraStrip panel={p} extra={list.data.extra} onPay={() => payPanel(p)} />
            {p.caps?.check && !p.unreadable && !isLocked(p) && <PanelSummary id={p.id} />}
            <div className="pn-body">
              {p.rows.map((r) => dnsRow(r, p))}
              <div className="pn-adds">
                <button type="button" className="pn-add" onClick={() => editServer(null, p)}><Icon name="plus" className="icon--sm" />Adicionar DNS neste painel</button>
                {p.caps?.domains && !isLocked(p) && <button type="button" className="pn-add" onClick={() => findDns(p)}><Icon name="search" className="icon--sm" />Buscar DNS no painel</button>}
              </div>
            </div>
          </section>
        ))}
        {list.data.sigma && <SigmaPanels data={list.data.sigma} dnsRow={dnsRow} reload={list.reload} onAddDns={(p) => editServer(null, p)} onFindDns={findDns} />}
        {list.data.loose.length > 0 && (
          <section className="pn-card pn-loose" aria-label="DNS sem painel">
            <header className="pn-head"><span className="cl-avatar pn-ico" style={{ '--h': 220 }} aria-hidden="true"><Icon name="server" /></span>
              <div className="pn-who"><h2>DNS sem painel</h2><small>Funcionam nas TVs, mas os clientes deles não são renovados sozinhos no painel IPTV.</small></div></header>
            <div className="pn-body">{list.data.loose.map((r) => dnsRow(r))}</div>
          </section>
        )}
        {list.data.orphans.length > 0 && <Callout icon="info">Códigos que ficaram sem DNS: {list.data.orphans.map((c) => <button key={c.id} type="button" className="pn-orphan" onClick={() => removeCode(c)}><b className="code">{c.code}</b> excluir</button>)}</Callout>}
      </div>}
    </Page>
  );
}

import { rp } from '../api.js';
import { useUi } from '../ui.jsx';
import { useActivate } from './activate.jsx';
import { nextMonth, useClientActions } from './Clients.jsx';
import { useDeviceActions } from './Devices.jsx';
import TvCharge from './TvCharge.jsx';

/**
 * Menus e botões de um cliente e das TVs dele, iguais em "Clientes e TVs" e nos clientes de cada painel IPTV.
 * `c` é a linha que o servidor devolve em /clients. `done` roda depois de cada mudança; `onRemoved(c)`, depois de excluir.
 */
export function useTvMenu(done, { onRemoved } = {}) {
  const { form, toast, openDrawer } = useUi();
  const { edit, rename, renew } = useClientActions(done);
  const deviceActions = useDeviceActions(done);
  const activate = useActivate();
  const chargeOnTv = (c) => openDrawer({ kicker: 'Cobrar na TV', title: c.name || c.mac, meta: c.mac,
    body: ({ close }) => <TvCharge client={c} close={close} /> });

  // Excluir: apaga a TV (lista + vínculo) e o cadastro do cliente de uma vez.
  const removeBoth = async (c) => {
    // cliente com várias TVs: apaga o cadastro e a lista/aparelho de cada uma
    const tvs = (c.devices?.length ? c.devices : [{ mac: c.mac, device: c.device }]).filter((t) => t.device);
    const reason = 'Excluído pelo painel da revenda';
    const many = c.devices?.length > 1;
    if (await form({
      title: 'Apagar?', submit: 'Sim, apagar', cancel: 'Não', danger: true,
      text: many
        ? `Vai apagar ${c.name} e as ${c.devices.length} TVs dele: o cliente${tvs.length ? ', as listas e os aparelhos' : ''}. Não dá para desfazer. Para tirar só uma TV, use o menu da TV.`
        : `Vai apagar ${c.name || 'o cadastro'} (${c.mac}): o cliente${tvs.length ? ', a lista da TV e o aparelho' : ''}. Não dá para desfazer.`,
      onSubmit: async () => {
        for (const t of tvs) {
          if (t.device.status !== 'revoked') { try { await rp(`/devices/${t.device.id}/remove-list`, { method: 'POST', body: { reason } }); } catch { /* lista já removida */ } }
          await rp(`/devices/${t.device.id}`, { method: 'DELETE', body: { confirmMac: t.mac, reason } });
        }
        if (c.clientId) await rp(`/clients/${c.clientId}`, { method: 'DELETE' });
      },
    })) { onRemoved?.(c); done(); }
  };

  // "Virou cliente": tira a etiqueta de teste, define vencimento e valor; se o painel deu usuário novo, abre "Trocar acesso".
  const convert = async (c) => {
    let newAccess = false;
    if (await form({
      title: `${c.name} virou cliente`, submit: 'Confirmar',
      text: 'O cliente sai da lista de testes e passa a ser cobrado normalmente.',
      fields: [
        { name: 'dueDate', label: 'Vencimento', type: 'date', value: nextMonth(null), required: true },
        { name: 'price', label: 'Valor mensal (R$)', type: 'number', min: 0, step: '0.01', value: c.priceCents != null ? (c.priceCents / 100).toFixed(2) : '' },
        { name: 'access', label: 'Acesso da TV', value: 'same', options: [['same', 'Continua o mesmo usuário (renovei no painel IPTV)'], ['new', 'Vou colocar usuário e senha novos']] },
      ],
      onSubmit: async (v) => {
        newAccess = v.access === 'new';
        await rp(`/clients/${c.clientId}/convert-trial`, { method: 'POST', body: { dueDate: v.dueDate, priceCents: v.price === '' ? null : Math.round(Number(v.price) * 100) } });
      },
    })) {
      toast(`${c.name} agora é cliente.`);
      done();
      if (newAccess) activate(c.mac, { ...c, isTrial: false });
    }
  };

  // Lista da TV: migrar para outro DNS (a TV aplica na hora). Usuário e senha: "Trocar acesso".
  const migrateDns = async (c) => {
    let info;
    try { info = await rp(`/devices/${c.device.id}/access`); } catch (e) { toast(e.message, 'bad'); return; }
    const others = info.providers.filter((p) => !p.current && p.active);
    if (!others.length) { toast('Você só tem um DNS ativo. Cadastre outro em DNS e códigos.', 'bad'); return; }
    const STATE_LABEL = { healthy: 'online', slow: 'lento', down: 'fora do ar', unknown: 'sem medição' };
    let addToCode = false, force = false, result = null;
    if (await form({
      title: 'Migrar a TV de DNS', submit: 'Migrar agora',
      text: `${c.name || c.mac} está em “${info.providers.find((p) => p.current)?.name || '—'}”. A conta (usuário e senha) continua a mesma: o DNS de destino precisa ser do mesmo painel. Antes de mover, a conta é testada no destino.`,
      fields: [{ name: 'toId', label: 'Mover para', value: others[0].id, options: others.map((p) => [p.id, `${p.name} — ${STATE_LABEL[p.state] || p.state}${p.latencyMs ? ` (${p.latencyMs} ms)` : ''}`]) }],
      onSubmit: async (v) => {
        try { result = await rp(`/devices/${c.device.id}/migrate-dns`, { method: 'POST', body: { toId: v.toId, ...(addToCode ? { addToCode: true } : {}), ...(force ? { force: true } : {}) } }); }
        catch (e) {
          if (e.code === 'CODE_BLOCKS_DNS' && e.details?.canAddToCode && !addToCode) {
            addToCode = true;
            throw new Error(`${e.message} Clique em Migrar de novo para liberar “${e.details.dns}” para esta TV (o DNS entra no código ${e.details.code}, ou a TV ganha um código só desse DNS se o seu plano não permitir dois DNS por código).`);
          }
          if (/^DNS_(CREDENTIALS_REJECTED|UNREACHABLE)$/.test(e.code || '') && !force) { force = true; throw new Error(`${e.message} Para mover mesmo assim, clique em Migrar de novo.`); }
          throw e;
        }
      },
    })) { toast(result?.message || 'TV migrada.'); done(); }
  };

  const items = (c) => {
    const tv = c.device ? { id: c.device.id, mac: c.mac, status: c.device.status, clientName: c.name, platform: c.device.platform } : null;
    // o menu Ações fica mais limpo: atualizar catálogo, limpar cache e mensagem viraram botões com ícone no cartão
    const hide = new Set(['Editar nome', 'Desvincular', 'Excluir aparelho', 'Atualizar catálogo da TV', 'Limpar cache da TV', 'Enviar mensagem à TV', 'Resetar app da TV', 'Apagar lista da TV']);
    // Virou cliente, WhatsApp, +1 mês e Cobrar na TV já são botões no cartão: não repetem no menu
    return [
      tv && c.device.status === 'active' && { label: 'Migrar de DNS', onClick: () => migrateDns(c) },
      (c.clientId || tv) && { label: 'Editar nome', onClick: () => rename(c) },
      c.clientId ? { label: 'Editar cliente', onClick: () => edit(c) } : { label: 'Cadastrar cliente', onClick: () => edit(c) },
      !tv && { label: 'Ativar TV', onClick: () => activate(c.mac, c) },
      ...(tv ? deviceActions(tv).filter((i) => i && !hide.has(i.label)).map((i) => (i.label === 'Trocar acesso' || i.label === 'Ativar' ? { ...i, onClick: () => activate(c.mac, c) } : i)) : []),
      (c.clientId || tv) && { label: 'Excluir', danger: true, onClick: () => removeBoth(c) },
    ].filter(Boolean);
  };
  // Controle da TV em botões (com ícone) no cartão: as mesmas ações de antes, fora do menu.
  const tvButtons = (c) => {
    if (!c.device || c.device.status === 'revoked') return [];
    const tv = { id: c.device.id, mac: c.mac, status: c.device.status, clientName: c.name, platform: c.device.platform };
    const dev = Object.fromEntries(deviceActions(tv).filter(Boolean).map((i) => [i.label, i]));
    return [
      dev['Atualizar catálogo da TV'] && { label: 'Atualizar catálogo', icon: 'refresh-cw', title: 'A TV baixa de novo canais, filmes e séries', onClick: dev['Atualizar catálogo da TV'].onClick },
      dev['Enviar mensagem à TV'] && { label: 'Enviar mensagem', icon: 'megaphone', title: 'Aparece um aviso na tela da TV', onClick: dev['Enviar mensagem à TV'].onClick },
      dev['Limpar cache da TV'] && { label: 'Limpar cache', icon: 'layers', title: 'A TV apaga imagens e dados guardados e carrega de novo', onClick: dev['Limpar cache da TV'].onClick },
      dev['Resetar app da TV'] && { label: 'Resetar app', icon: 'zap', danger: true, title: 'Apaga os dados do app na TV (listas, sessões, favoritos e cache). Não apaga a lista do servidor.', onClick: dev['Resetar app da TV'].onClick },
      dev['Apagar lista da TV'] && { label: 'Apagar lista', icon: 'trash-2', danger: true, title: 'Apaga a lista desta revenda da TV (a TV é avisada na hora)', onClick: dev['Apagar lista da TV'].onClick },
    ].filter(Boolean);
  };
  // Cliente com várias TVs: cada aparelho tem os seus botões (catálogo, mensagem, cache…) e um menu próprio.
  const unlink = async (c, t) => {
    if (await form({ title: 'Tirar esta TV do cliente?', text: `A TV ${t.mac} continua ativada, mas deixa de fazer parte de ${c.name} e volta como "TV sem cadastro".`, submit: 'Tirar do cliente', danger: true })) {
      try { await rp(`/clients/${t.clientId}/unlink`, { method: 'POST' }); toast('TV tirada do cliente.'); done(); } catch (e) { toast(e.message, 'bad'); }
    }
  };
  const deviceRow = (c, t) => {
    const one = { ...c, mac: t.mac, device: t.device, tv: t.tv };
    const tvRow = t.device ? { id: t.device.id, mac: t.mac, status: t.device.status, clientName: c.name, platform: t.device.platform } : null;
    return {
      buttons: tvButtons(one),
      items: [
        { label: t.device ? 'Trocar acesso' : 'Ativar TV', onClick: () => activate(t.mac, one) },
        t.device?.status === 'active' && t.device.provider && { label: 'Migrar de DNS', onClick: () => migrateDns(one) },
        ...(tvRow ? deviceActions(tvRow).filter((i) => i && ['Bloquear', 'Desbloquear'].includes(i.label)) : []),
        { label: 'Tirar do cliente', danger: true, onClick: () => unlink(c, t) },
      ].filter(Boolean),
    };
  };

  return { edit, rename, renew, convert, migrateDns, chargeOnTv, removeBoth, items, tvButtons, deviceRow };
}

import { rp } from '../api.js';

const tvsText = (n) => `${n} TV${n === 1 ? '' : 's'}`;
const STAY = 'stay';

/** Janela de excluir um DNS. Sem TV: apaga direto, com o código dele. Com TVs: pede para onde elas vão. Devolve true se apagou.
 *  `stateText(id)` (opcional): situação de cada DNS, para não mandar as TVs a um que também está fora do ar. */
export async function removeDns({ form, run, toast }, p, stateText = null) {
  const info = await run(() => rp(`/providers/${p.id}/deletion-preview`));
  if (!info) return false;
  const tvs = info.liveActivations + (info.codeActivations || 0);
  const others = info.alternatives || [];
  const remove = (to) => rp(`/providers/${p.id}`, { method: 'DELETE', body: { confirmation: p.name, replacementProviderId: to, ...(tvs && !to ? { force: true } : {}) } });
  let to = null;
  const ok = await form(!tvs ? {
    title: 'Apagar DNS?', submit: 'Sim, apagar', cancel: 'Não', danger: true,
    text: `Vai apagar o DNS “${p.name}”. Nenhuma TV usa ele.${info.codes ? ' O código dele também será apagado e deixa de funcionar no aplicativo.' : ''}`,
    onSubmit: () => remove(null),
  } : others.length ? {
    title: 'Apagar DNS e migrar as TVs', submit: 'Apagar DNS', cancel: 'Cancelar', danger: true,
    text: `${tvsText(tvs)} ${tvs === 1 ? 'usa' : 'usam'} o DNS “${p.name}”. Escolha para onde ${tvs === 1 ? 'ela vai' : 'elas vão'} antes de apagar.`,
    fields: [{ name: 'to', label: 'Migrar as TVs para', required: true, options: [['', 'Escolha o DNS…'], ...others.map((o) => [o.id, stateText?.(o.id) ? `${o.name} (${stateText(o.id)})` : o.name]), [STAY, 'Não migrar (as TVs podem ficar sem canais)']],
      hint: 'O usuário e a senha dos clientes não mudam: precisam existir também no DNS escolhido.' }],
    onSubmit: (v) => { to = others.find((o) => o.id === v.to) || null; return remove(to?.id || null); },
  } : {
    title: 'Apagar DNS com TVs?', submit: 'Apagar mesmo assim', cancel: 'Cancelar', danger: true,
    text: `${tvsText(tvs)} ${tvs === 1 ? 'usa' : 'usam'} o DNS “${p.name}”, e você não tem outro DNS ativo para receber ${tvs === 1 ? 'ela' : 'elas'}. Cadastre ou ative outro antes. Se apagar agora, ${tvs === 1 ? 'ela pode' : 'elas podem'} ficar sem canais.`,
    onSubmit: () => remove(null),
  });
  if (ok) toast(to ? `DNS apagado. ${tvsText(tvs)} ${tvs === 1 ? 'migrada' : 'migradas'} para ${to.name}.` : 'DNS apagado.');
  return !!ok;
}

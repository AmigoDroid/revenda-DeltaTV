import { useLayoutEffect, useSyncExternalStore } from 'react';
import { Callout, useUi } from './ui.jsx';

/** Novidades ligadas para esta conta. Quem é beta recebe antes; o superadmin libera para todos no painel do admin (Revenda Pro > Novidades). */
let on = []; const watching = new Set();
const watch = (fn) => { watching.add(fn); return () => watching.delete(fn); };
const set = (list) => { if (list.join() === on.join()) return; on = list; watching.forEach((fn) => fn()); };
/** Fica no topo do painel. A lista vale também nas janelas laterais, que são desenhadas fora dele. */
export function useFeatures(list) { const key = (list || []).join(); useLayoutEffect(() => set(key ? key.split(',') : []), [key]); useLayoutEffect(() => () => set([]), []); }
/** `if (useFeature('chave'))` mostra a novidade só para quem já tem. A rota nova no servidor usa requireFeature com a mesma chave. */
export const useFeature = (key) => useSyncExternalStore(watch, () => on).includes(key);

/** Selo de quem é beta: abre a lista do que está em teste. */
export function BetaChip({ testing = [] }) {
  const { openDrawer } = useUi();
  const open = () => openDrawer({ kicker: 'Usuário beta', title: 'Novidades em teste', body: ({ close }) => (
    <div className="beta-list">
      <p className="muted">Você recebe as novidades antes dos outros revendas. Se algo não funcionar bem, conte para o suporte.</p>
      {testing.length ? testing.map((t) => <div key={t.key} className="beta-item"><b>{t.title}</b><p>{t.description}</p></div>) : <Callout>Nenhuma novidade em teste agora.</Callout>}
      <a className="btn primary" href="#/suporte" onClick={close}>Falar com o suporte</a>
    </div>
  ) });
  return <button type="button" className="beta-chip" onClick={open} title="Ver as novidades em teste">Beta</button>;
}
/** Exemplo: confere que o beta está funcionando. */
export const BetaExample = () => (useFeature('exemplo-beta')
  ? <div className="page beta-example"><Callout icon="info"><b>Exemplo de novidade em teste.</b> Só as contas beta veem esta faixa.</Callout></div> : null);

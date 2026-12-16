/**
 * Painel de Revenda (serviço por assinatura). Contas com `user.panelService` usam /revenda/* no backend;
 * as contas antigas (estoque de licenças) continuam em /partner/*. As telas seguem chamando /partner/... e
 * a tradução é feita aqui, num lugar só.
 */
export function panelPath(path) {
  const pix = path.replace(/^\/partner\/pix\/charges\//, '/partner/credits/charges/').replace(/^\/partner\/pix\/credits$/, '/partner/credits');
  return pix.replace(/^\/partner(?=\/)/, '/revenda');
}

/** Deixa o /revenda/me no formato que as telas já usam. */
export const panelMe = (r) => ({
  ...r,
  panel: true,
  panelState: r.state,
  distributionRole: r.role,
  effectiveStatus: r.state === 'disabled' ? 'expired' : r.status,
  trialEndsAt: r.plan === 'trial' ? r.endsAt : null,
  deviceCount: r.devices,
  deviceLimit: null,
});

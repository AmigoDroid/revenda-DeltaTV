import { fmtDate, fmtMoney } from '../lib/format.js';
import { PageHead } from '../ui.jsx';

export const panelSummary = (me) => [
  ['Nome', me.name], ['E-mail', me.email], ['Tipo', me.distributionRole === 'master' ? 'Revenda Master' : 'Revenda'],
  ['Plano', me.plan === 'trial' ? `Teste grátis (até ${me.clientLimit} clientes)` : `${fmtMoney(me.priceCents)} por mês`],
  ['Vigência até', fmtDate(me.endsAt)], ['Créditos', me.credits], ['Clientes', me.clients], ['Dispositivos', me.devices],
  ['Suporte', me.supportContact || '—'],
];

export default function PainelDesativado({ me }) {
  const master = me.distributionRole === 'master';
  return (
    <section className="page">
      <PageHead title="Painel desativado" />
      <div className="card card--pad" style={{ display: 'grid', gap: 12, justifyItems: 'start' }}>
        <p>O plano venceu e o painel foi desativado. Seus clientes estão sem acesso e <b>voltam na hora</b> quando o painel for renovado.</p>
        {master
          ? <p><a className="btn primary" href="#/comprar">Renovar meu painel</a></p>
          : <p>Peça a renovação a {me.parent?.name ? <b>{me.parent.name}</b> : 'quem criou a sua revenda'}{me.parent?.phone ? ` (${me.parent.phone})` : ''}.</p>}
        {me.supportContact && <p className="muted">Fale com o suporte: {me.supportContact}</p>}
      </div>
    </section>
  );
}

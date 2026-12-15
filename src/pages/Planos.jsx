import { Icon } from '../icons.jsx';
import { api, apiOr } from '../lib/api.js';
import { fmtMoney, monthsLabel } from '../lib/format.js';
import { Empty, LoadError, PageHead, useLoad } from '../ui.jsx';

/** Planos: preço de cada licença por duração. Rota esperada: GET /partner/plans (veja docs/API.md). */
export default function Planos() {
  const d = useLoad(async () => {
    const [plans, stock] = await Promise.all([apiOr('/partner/plans', {}, { data: [], missing: true }), api('/partner/stock', { query: { page: 1, pageSize: 1 } }).catch(() => null)]);
    return { plans, stock };
  });
  const plans = d.data?.plans?.data || [], have = Object.fromEntries((d.data?.stock?.balances || []).map((b) => [b.months, b.quantity]));
  return (
    <section className="page">
      <PageHead title="Planos"><a className="btn primary" href="#/comprar"><Icon name="shopping-cart" />Comprar licenças</a></PageHead>
      <p className="page-sub" style={{ marginTop: -8 }}>Valor de cada licença por duração. Você ativa a TV do cliente com uma licença do seu estoque.</p>
      <LoadError error={d.error} onRetry={d.reload} />
      {d.data && !plans.length && <div className="card"><Empty icon="tag" title="Nenhum plano configurado" text={d.data.plans.missing ? 'O backend ainda não tem a rota /partner/plans.' : 'Os planos aparecem aqui quando forem cadastrados.'} /></div>}
      <div className="plans">
        {plans.map((p) => (
          <article key={p.months} className={`plan ${p.featured ? 'is-featured' : ''}`}>
            {p.featured && <span className="plan-tag">Mais vendido</span>}
            <h3>{p.label || monthsLabel(p.months)}</h3>
            <div className="plan-price">{fmtMoney(p.priceCents)}<small> / licença</small></div>
            <ul>
              <li><Icon name="check" />Validade de {monthsLabel(p.months)}</li>
              <li><Icon name="check" />Equivale a {fmtMoney(Math.round(p.priceCents / p.months))} por mês</li>
              <li><Icon name="check" />Ativação imediata pelo MAC</li>
              <li><Icon name="layers" />Seu estoque: <b>{have[p.months] ?? 0}</b></li>
            </ul>
            <a className={`btn ${p.featured ? 'primary' : ''}`} href={`#/comprar?months=${p.months}`}>Comprar</a>
          </article>
        ))}
      </div>
    </section>
  );
}

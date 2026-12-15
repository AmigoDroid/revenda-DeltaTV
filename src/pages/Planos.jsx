import { Icon } from '../icons.jsx';
import { api } from '../lib/api.js';
import { fmtMoney, monthsLabel } from '../lib/format.js';
import { Empty, LoadError, PageHead, useLoad } from '../ui.jsx';

/** Planos: preço por licença que a plataforma definiu para você (GET /partner/pix/config). */
export default function Planos() {
  const d = useLoad(async () => {
    const [config, stock] = await Promise.all([api('/partner/pix/config'), api('/partner/stock', { query: { page: 1, pageSize: 1 } }).catch(() => null)]);
    return { config, stock };
  });
  const plans = d.data?.config?.prices || [], have = Object.fromEntries((d.data?.stock?.balances || []).map((b) => [b.months, b.quantity]));
  const none = !d.data?.config?.canBuyStock ? 'Sua revenda compra licenças do seu Master, em "Comprar licenças".'
    : !d.data?.config?.enabled ? 'A compra por Pix está desligada no momento.' : 'Os planos aparecem aqui quando a plataforma cadastrar os preços.';
  return (
    <section className="page">
      <PageHead title="Planos"><a className="btn primary" href="#/comprar"><Icon name="shopping-cart" />Comprar licenças</a></PageHead>
      <p className="page-sub" style={{ marginTop: -8 }}>Valor de cada licença por duração. Você ativa a TV do cliente com uma licença do seu estoque.</p>
      <LoadError error={d.error} onRetry={d.reload} />
      {d.data && !plans.length && <div className="card"><Empty icon="tag" title="Nenhum plano à venda por Pix" text={none} /></div>}
      <div className="plans">
        {plans.map((p) => (
          <article key={p.months} className="plan">
            <h3>{monthsLabel(p.months)}</h3>
            <div className="plan-price">{fmtMoney(p.priceCents)}<small> / licença</small></div>
            <ul>
              <li><Icon name="check" />Validade de {monthsLabel(p.months)}</li>
              <li><Icon name="check" />Equivale a {fmtMoney(Math.round(p.priceCents / p.months))} por mês</li>
              <li><Icon name="check" />Ativação imediata pelo MAC</li>
              <li><Icon name="layers" />Seu estoque: <b>{have[p.months] ?? 0}</b></li>
            </ul>
            <a className="btn" href={`#/comprar?months=${p.months}`}>Comprar</a>
          </article>
        ))}
      </div>
    </section>
  );
}

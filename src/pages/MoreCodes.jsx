/** Cada DNS tem um código, mas ao migrar TVs de um DNS apagado ele recebe também o código delas. O mais antigo fica como principal. */
export const ownCodes = (codes, providerId) => {
  const [code, ...more] = codes.filter((c) => c.providerId === providerId).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  return { code, more };
};
/** Os outros códigos que também levam a este DNS. */
export const MoreCodes = ({ codes }) => (codes?.length ? <small className="more-codes">Também: {codes.map((c) => `${c.code} (${c.activationCount || 0} TV${c.activationCount === 1 ? '' : 's'})`).join(', ')}</small> : null);

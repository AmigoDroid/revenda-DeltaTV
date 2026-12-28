/** Medidas e escolhas que todos os modelos usam. */
/** Área útil: nos stories, o alto e o pé ficam livres para os botões do aplicativo. */
export function area(W, H) { const tall = H / W > 1.6, wide = W / H > 1.3; return { tall, wide, quad: !tall && !wide && H / W < 1.1, p: wide ? 84 : 68, topo: tall ? 210 : 68, fundo: H - (tall ? 230 : wide ? 76 : 68) }; }
/** Em pé, o cartaz sem texto enche o quadro sem cortar tanto quanto a imagem deitada. */
export const arte = (S) => (!S.wide && !S.quad && S.img.cartazLimpo) || S.img.fundo || S.img.cartaz;
export const pick = (S, tall, feed, quad, wide) => (S.tall ? tall : S.wide ? wide : S.quad ? quad : feed);

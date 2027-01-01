import { dateTime } from './format.js';

/** Versão do painel que está aberto agora: { number, commit, at }. Preenchido pelo vite.config.js ao montar o painel. */
export const VERSION = __PANEL_VERSION__;

/** Ao passar o mouse. Montado sem o Git por perto, fica só o número. */
export const versionTitle = `Versão ${VERSION.number}${VERSION.at ? `, de ${dateTime(VERSION.at)} (código ${VERSION.commit})` : ''}`;

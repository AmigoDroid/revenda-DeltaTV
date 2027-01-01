import { Icon } from '../icons.jsx';
import { Badge } from '../ui.jsx';
import PanelIcon, { iconOf } from './PanelIcon.jsx';

// O que a revenda precisa ter em mãos para cada tipo. A ordem é a da tela.
const GROUPS = [
  ['Com usuário e senha', 'O jeito mais fácil', { neey: 'O endereço já vem pronto', deadpool: 'O endereço já vem pronto', login: 'Endereço, usuário e senha do seu painel' }],
  ['Com chave de API', 'O painel precisa liberar uma chave', { xui: 'Endereço da API e API Key', xtream: 'Só o endereço, com o IP do DeltaTV liberado', sigma: 'Endereço e token da API de Revenda',
    activation: 'Endereço da API e API Key de revenda', client_api: 'URL, token e chave secreta (renew_client)' }],
  ['Com link', 'Para painéis que só têm um link de renovação', { chatbot: 'Link só de renovar, não o de teste', custom: 'Você monta com a documentação do painel' }],
];
const known = new Set(GROUPS.flatMap(([, , items]) => Object.keys(items)));
export const shortLabel = (t) => String(t?.label || '').replace(/\s*\([^)]*\)\s*$/, '');
/** Painéis que o DeltaTV atende pela API dele: cada um vira uma opção própria, com o nome que a revenda conhece. */
const byApi = (types) => (types?.painel_api?.ready ? types.painel_api.panels : []);
const level = (caps) => (!caps ? null : caps.source === 'panel' ? (caps.edit?.includes('packageName') || caps.edit?.includes('connections') || !caps.block ? ['ok', 'Completo'] : ['info', 'Quase completo']) : caps.create ? ['info', 'Cria e renova'] : ['muted', 'Só renova']);

/** Passo 1: qual é o painel. Cada opção diz o que ela pede e até onde o DeltaTV vai com ela. */
export default function PanelTypes({ types, value, panelName = '', onPick, onBrowser }) {
  const HIDDEN = new Set(['sigma_login', 'painel_api']); // tipo antigo (entra pela VPS) e o "por API", que aparece com o nome de cada painel
  const api = byApi(types); const direct = api.some((p) => p.id === 'sigma'); // com o Sigma pelo servidor, o do navegador vira a segunda opção
  const extra = Object.keys(types || {}).filter((k) => !known.has(k) && !HIDDEN.has(k));
  const groups = [...GROUPS, ...(extra.length ? [['Outros', '', Object.fromEntries(extra.map((k) => [k, '']))]] : [])];
  return (
    <div className="pf-types">
      {groups.map(([title, note, items]) => {
        const list = Object.entries(items).filter(([k]) => types?.[k]);
        const browserHere = !!onBrowser && title === 'Com usuário e senha'; // Sigma no navegador entra junto dos que usam usuário e senha
        const apiHere = title === 'Com usuário e senha' ? api : [];
        return (list.length > 0 || apiHere.length > 0 || browserHere) && (
          <section key={title}>
            <h3>{title}{note && <small>{note}</small>}</h3>
            <div className="pf-list">
              {list.map(([k, need]) => {
                const t = types[k]; const lv = level(t.caps);
                return (
                  <button key={k} type="button" className={`pf-type${value === k ? ' is-on' : ''}`} aria-pressed={value === k} onClick={() => onPick(k)}>
                    <PanelIcon type={k} />
                    <span className="pf-type-text"><b>{k === 'sigma' && (onBrowser || direct) ? 'Sigma por token' : shortLabel(t)}</b><small>{need}</small></span>
                    {lv && <Badge tone={lv[0]}>{lv[1]}</Badge>}
                    <Icon name="chevron-right" className="icon--sm" />
                  </button>
                );
              })}
              {apiHere.map((p) => {
                const lv = level(types.painel_api.caps); const on = value === 'painel_api' && panelName === p.id;
                return (
                  <button key={`api-${p.id}`} type="button" className={`pf-type${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => onPick('painel_api', p.id)}>
                    <PanelIcon {...iconOf({ type: 'painel_api', panelName: p.id })} />
                    <span className="pf-type-text"><b>{p.label}<Badge tone="info">Recomendado</Badge></b><small>Endereço, usuário e senha do seu painel</small></span>
                    {lv && <Badge tone={lv[0]}>{lv[1]}</Badge>}
                    <Icon name="chevron-right" className="icon--sm" />
                  </button>
                );
              })}
              {browserHere && (
                <button type="button" className="pf-type" onClick={onBrowser}>
                  <PanelIcon type="sigma" />
                  <span className="pf-type-text"><b>{direct ? 'Sigma pelo navegador' : 'Sigma'}</b>{!direct && <small>Endereço, usuário e senha do seu Sigma</small>}</span>
                  {!direct && <Badge tone="ok">Completo</Badge>}
                  <Icon name="chevron-right" className="icon--sm" />
                </button>
              )}
            </div>
          </section>
        );
      })}
      <details className="pf-help">
        <summary><Icon name="info" className="icon--sm" />Não sei qual é o meu painel</summary>
        <p>Se você entra nele com usuário e senha, comece por <b>Streaming Pro</b>: o DeltaTV testa na hora e avisa se não for.</p>
        <p>Se não der, procure no seu painel por <b>API</b>, <b>Integrações</b>, <b>Chatbot</b> ou <b>Webhook</b>. Ou pergunte a quem te vendeu: “tem API ou link para renovar cliente?”.</p>
        <p><b>Completo:</b> lista, cria, edita e renova clientes. <b>Cria e renova:</b> não lista os clientes do painel. <b>Só renova:</b> renova quando o cliente paga.</p>
      </details>
    </div>
  );
}

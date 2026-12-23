import { PageNav, Tabs } from '../ui.jsx';
import Panels from './Panels.jsx';
import DnsHealth from './DnsHealth.jsx';

/** DNS num menu só: cadastro dos servidores e códigos + saúde (quedas, lentidão, TVs em cada um, migrar TVs). */
export default function Dns(props) {
  const tab = props.sub === 'saude' ? 'saude' : 'servidores';
  const go = (k) => { window.location.hash = k === 'saude' ? '#/codigos/saude' : '#/codigos'; };
  const nav = <div className="dns-tabs"><Tabs value={tab} onChange={go} tabs={[['servidores', 'Painéis e DNS'], ['saude', 'Saúde da DNS']]} /></div>;
  return <PageNav.Provider value={nav}>{tab === 'saude' ? <DnsHealth {...props} /> : <Panels {...props} />}</PageNav.Provider>;
}

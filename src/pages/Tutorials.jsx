import { rp } from '../api.js';
import { Empty, ListItem, LoadError, Page, useLoad } from '../ui.jsx';

export default function Tutorials() {
  const load = useLoad(() => rp('/help'));
  const rows = load.data?.data || load.data?.articles || [];
  return (
    <Page title="Tutoriais">
      <LoadError load={load} />
      <div className="list">{rows.map((a) => <ListItem key={a.id} left={<><b>{a.title}</b>{(a.summary || a.content || a.body) && <><br /><small className="muted" style={{ whiteSpace: 'pre-line' }}>{a.summary || a.content || a.body}</small></>}</>} />)}</div>
      {load.data && !rows.length && <Empty icon="list-video" title="Nenhum tutorial publicado" />}
    </Page>
  );
}

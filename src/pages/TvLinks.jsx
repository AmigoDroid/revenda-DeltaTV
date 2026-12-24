import { useState } from 'react';
import { rp } from '../api.js';
import { ago, dateTime, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, CopyButton, LoadError, Pager, useLoad, useUi } from '../ui.jsx';

const STATUS = { waiting: ['Ainda não usou', 'warn'], used: ['Ativou a TV', 'ok'], over: ['Acabou', 'muted'] };

/** Links "Ativar canais na TV" que o bot mandou: quem usou, quem ainda não, copiar e apagar. */
export default function TvLinks() {
  const { form, run } = useUi();
  const [page, setPage] = useState(1);
  const load = useLoad(() => rp('/whatsapp/links', { query: { page, pageSize: 8 } }), [page]);
  const rows = load.data?.data || []; const meta = load.data?.meta;
  const after = () => { if (rows.length <= 1 && page > 1) setPage(page - 1); else load.reload(); };

  const remove = async (l) => {
    if (await form({ title: 'Apagar este link?', submit: 'Apagar', cancel: 'Não', danger: true,
      text: l.status === 'waiting' ? `${l.name || l.phone} não vai mais conseguir ativar a TV por ele.` : l.status === 'used' ? 'A TV continua com os canais. O cliente só não troca mais de TV por este link.' : 'Ele já não funciona mais. Nada muda para o cliente.',
      onSubmit: () => rp(`/whatsapp/links/${l.id}`, { method: 'DELETE' }) })) after();
  };
  const clean = async () => { if (await run(() => rp('/whatsapp/links/over', { method: 'DELETE' }), 'Links que acabaram foram apagados.')) { setPage(1); load.reload(); } };

  return (
    <section className="card wa-links">
      <div className="card-head"><h2 className="card-title"><Icon name="link" />Links para ativar a TV</h2>
        {meta?.over > 0 && <button type="button" className="btn small ghost" onClick={clean}><Icon name="trash-2" className="icon--sm" />Apagar os que acabaram ({meta.over})</button>}</div>
      <div className="wa-links-body">
        <p className="muted wa-note">O bot cria um link para cada teste e manda quando o cliente escolhe <b>2, Ativar canais na TV</b>. Link vencido some sozinho depois de 7 dias.{meta?.waiting > 0 && <> <b>{meta.waiting} cliente{meta.waiting === 1 ? '' : 's'} ainda não {meta.waiting === 1 ? 'usou' : 'usaram'}.</b></>}</p>
        <LoadError load={load} />
        {load.data && !rows.length && <p className="muted">Nenhum link por aqui ainda.</p>}
        {rows.length > 0 && <ul className="wa-list">{rows.map((l) => {
          const [label, tone] = STATUS[l.status]; const wa = whatsapp(l.phone);
          return (
            <li key={l.id}>
              <div><b>{l.name || l.phone}</b>
                <small className="muted">Criado {ago(l.createdAt)} · usuário {l.username} · {l.dns}</small>
                {l.mac && <small className="muted">TV {l.mac} · {dateTime(l.usedAt)}</small>}</div>
              <div className="btn-row"><Badge tone={tone}>{label}</Badge>
                {l.url && <CopyButton text={l.url} label="Copiar link" done="Link copiado." className="small" />}
                {wa && l.status !== 'used' && <a className="btn small" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="message-circle" className="icon--sm" />Chamar</a>}
                <button type="button" className="btn small ghost icon-only" onClick={() => remove(l)} aria-label={`Apagar o link de ${l.name || l.phone}`} title="Apagar"><Icon name="trash-2" className="icon--sm" /></button></div>
            </li>
          );
        })}</ul>}
        <Pager meta={meta} onPage={setPage} />
      </div>
    </section>
  );
}

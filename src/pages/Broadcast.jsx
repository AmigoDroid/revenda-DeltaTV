import { useMemo, useState } from 'react';
import { rp } from '../api.js';
import { dateTime } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Card, Field, Page, RowActions, Table, useLoad, useUi } from '../ui.jsx';

const TTL = [[10, 'Só TVs ligadas agora (10 min)'], [60, 'Até 1 hora'], [360, 'Até 6 horas'], [1440, 'Até 24 horas']];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Comunicado para todas as TVs da conta (ex.: aviso de manutenção). Alcança só as TVs desta revenda, nunca as das revendas abaixo. */
export default function Broadcast() {
  const { toast, form, run } = useUi();
  const preview = useLoad(() => rp('/broadcast/preview'));
  const history = useLoad(() => rp('/broadcast'));
  const [text, setText] = useState('');
  const [ttl, setTtl] = useState(60);
  const [busy, setBusy] = useState(false);
  const requestId = useMemo(() => crypto.randomUUID(), [history.data]); // novo id a cada envio concluído
  const rows = history.data?.data || [];
  const total = preview.data?.total ?? 0;
  const valid = text.trim().length >= 3 && text.trim().length <= 180;

  const send = async () => {
    if (!valid || busy) return;
    const ok = await form({
      title: 'Enviar comunicado', submit: `Enviar para ${total} TV(s)`, danger: true,
      text: `A mensagem aparece na tela de ${total} TV(s) da sua conta: “${text.trim()}”. TVs desligadas recebem quando ligarem, dentro do prazo escolhido.`,
      fields: [], onSubmit: async () => { setBusy(true); try { return await rp('/broadcast', { method: 'POST', body: { text: text.trim(), ttlMinutes: ttl, requestId } }); } finally { setBusy(false); } },
    });
    if (ok) { toast('Comunicado enviado.'); setText(''); history.reload(); }
  };
  const cancel = (h) => run(async () => { await rp(`/broadcast/${h.id}/cancel`, { method: 'POST' }); history.reload(); }, 'Envio cancelado para as TVs que ainda não receberam.');
  // Excluir é direto, sem digitar nada; limpar tudo só pergunta sim ou não.
  const remove = (h) => run(async () => { await rp(`/broadcast/${h.id}`, { method: 'DELETE' }); history.reload(); }, 'Mensagem excluída.');
  const clear = async () => {
    if (await form({
      title: 'Limpar mensagens?', submit: 'Sim, limpar', cancel: 'Não', danger: true,
      text: 'Apaga todas as mensagens desta lista. As TVs que ainda não receberam deixam de receber.',
      onSubmit: () => rp('/broadcast', { method: 'DELETE' }),
    })) { toast('Mensagens apagadas.'); history.reload(); }
  };

  return (
    <Page title="Comunicado" sub="Envie um aviso para todas as suas TVs ao mesmo tempo, por exemplo uma manutenção. Atinge apenas as TVs da sua conta, sem afetar as revendas abaixo de você.">
      <Card icon="megaphone" title="Nova mensagem" extra={<Badge tone={total ? 'info' : 'muted'}>{preview.data ? plural(total, 'TV vai receber', 'TVs vão receber') : '…'}</Badge>}>
        <div className="card-body bc-new">
          <div className="bc-form">
            <Field label="Mensagem" hint={`${text.trim().length} de 180 letras (mínimo 3)`}>
              <textarea rows={4} maxLength={180} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex.: Manutenção programada hoje às 22h. O serviço pode ficar instável por alguns minutos." />
            </Field>
            <div className="bc-send">
              <Field label="Prazo para entregar">
                <select value={ttl} onChange={(e) => setTtl(Number(e.target.value))}>{TTL.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </Field>
              <button type="button" className="btn primary" disabled={!valid || busy || !total} onClick={send}><Icon name="send" className="icon--sm" />Enviar comunicado</button>
            </div>
            {preview.data && !total && <Callout tone="info">Você ainda não tem TVs com lista ativa para receber a mensagem.</Callout>}
          </div>
          <figure className="bc-tv" aria-hidden="true">
            <div className="bc-screen"><div className="bc-notice"><b>Mensagem</b><p className={text.trim() ? '' : 'is-empty'}>{text.trim() || 'O texto que você escrever aparece aqui.'}</p><i>Entendi</i></div></div>
            <figcaption>Como aparece na TV</figcaption>
          </figure>
        </div>
      </Card>
      <Card icon="history" title="Envios recentes" extra={rows.length > 0 && <button type="button" className="btn small ghost danger" onClick={clear}><Icon name="trash-2" className="icon--sm" />Limpar mensagens</button>}>
        <Table load={history} rows={rows} emptyIcon="megaphone" emptyTitle="Nenhuma mensagem enviada" columns={[
          ['Mensagem', (h) => <span className="cell-stack bc-text"><span>{h.text}</span><small>{dateTime(h.createdAt)}</small></span>],
          ['Para', (h) => (h.single ? h.client || h.mac || '1 TV' : plural(h.total, 'TV', 'TVs'))],
          ['Situação', (h) => <span className="bc-state">
            {h.shown > 0 && <Badge tone="ok">{h.shown === h.total ? (h.total === 1 ? 'Exibida' : 'Todas exibiram') : plural(h.shown, 'exibida', 'exibidas')}</Badge>}
            {h.waiting > 0 && <Badge tone="warn">{plural(h.waiting, 'aguardando', 'aguardando')}</Badge>}
            {h.shown + h.waiting < h.total && <Badge>{plural(h.total - h.shown - h.waiting, 'não exibida', 'não exibidas')}</Badge>}
          </span>],
          ['Ações', (h) => <RowActions inline={!h.waiting || h.single} items={[h.waiting > 0 && !h.single && { label: 'Cancelar pendentes', onClick: () => cancel(h) }, { label: 'Excluir', danger: true, onClick: () => remove(h) }]} />],
        ]} />
      </Card>
    </Page>
  );
}

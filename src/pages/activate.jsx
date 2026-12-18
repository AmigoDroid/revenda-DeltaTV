import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { rp } from '../api.js';
import { Callout, Field, LoadError, notifyChanged, useLoad, useUi } from '../ui.jsx';
import QrScan from './QrScan.jsx';

/**
 * Ativar dispositivo (gaveta lateral): o cliente entra com o código do seu DNS + usuário e senha dele.
 * `mac` preenchido (botão da linha do aparelho) trava o campo do MAC. Não gasta crédito.
 */
function ActivateForm({ close, mac: fixedMac = '', client = null }) {
  const { toast } = useUi();
  const load = useLoad(async () => {
    const [providers, codes] = await Promise.all([rp('/providers'), rp('/codes')]);
    const names = new Map(providers.data.map((p) => [p.id, p.name]));
    return codes.data.filter((c) => c.status !== 'revoked' && !c.revokedAt && names.has(c.providerId))
      .map((c) => [c.code, `${names.get(c.providerId)} (código ${c.code})`]);
  });
  const [f, setF] = useState({
    mac: fixedMac, code: '', username: '', password: '',
    name: client?.clientId ? client.name || '' : '', phone: client?.phone || '', dueDate: client?.dueDate?.slice(0, 10) || '',
    price: client?.priceCents != null ? (client.priceCents / 100).toFixed(2) : '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const bind = (k) => ({ value: f[k], onChange: (e) => setF((s) => ({ ...s, [k]: e.target.value })) });
  const codes = load.data || [];

  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const body = { mac: f.mac.trim(), configuration: { mode: 'partner', confirm: true, code: f.code || codes[0][0], username: f.username.trim(), password: f.password } };
      // Cadastra o cliente no mesmo passo (se o nome foi preenchido).
      if (f.name.trim()) body.client = { name: f.name.trim(), phone: f.phone.trim() || null, dueDate: f.dueDate || null, priceCents: f.price === '' ? null : Math.round(Number(f.price) * 100) };
      const r = await rp('/mac/configure', { method: 'POST', body });
      if (r?.clientError) toast(`TV ativada, mas o cliente não foi salvo: ${r.clientError}`, 'bad'); else toast(body.client ? 'TV ativada e cliente cadastrado.' : 'Aparelho ativado.');
      close(); notifyChanged();
    } catch (ex) { setError(ex.message); setBusy(false); }
  };

  if (load.error) return <LoadError load={load} />;
  if (load.data && !codes.length) return (
    <div className="stack">
      <Callout>Primeiro cadastre um DNS e crie o código dele.</Callout>
      <a className="btn primary" href="#/codigos" onClick={close}><Icon name="server" />Ir para DNS e códigos</a>
    </div>
  );
  return (
    <form onSubmit={submit} autoComplete="off">
      <Field label="MAC da TV" icon="tv"><input required placeholder="AA:BB:CC:DD:EE:FF" readOnly={!!fixedMac} spellCheck={false} {...bind('mac')} /></Field>
      {!fixedMac && <button type="button" className="btn qr-btn" onClick={() => setScanning(true)}><Icon name="tv" className="icon--sm" />Ler QR Code da TV</button>}
      {scanning && <QrScan onClose={() => setScanning(false)} onMac={(mac) => { setF((s) => ({ ...s, mac })); setScanning(false); toast(`MAC lido: ${mac}`); }} />}
      <Field label="Servidor" icon="key-round"><select {...bind('code')}>{codes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
      <Field label="Nome do cliente" hint="Preencha para já cadastrar o cliente junto com a TV." icon="user"><input autoComplete="off" maxLength={120} {...bind('name')} /></Field>
      {f.name.trim() && <>
        <Field label="WhatsApp do cliente" icon="phone"><input type="tel" autoComplete="off" maxLength={30} {...bind('phone')} /></Field>
        <Field label="Vencimento"><input type="date" {...bind('dueDate')} /></Field>
        <Field label="Valor mensal (R$)"><input type="number" min="0" step="0.01" {...bind('price')} /></Field>
      </>}
      <Field label="Usuário do cliente (login do servidor)" icon="user"><input required autoComplete="off" spellCheck={false} {...bind('username')} /></Field>
      <Field label="Senha do cliente" icon="lock"><input type="password" required autoComplete="new-password" {...bind('password')} /></Field>
      {error && <p className="error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      <div className="drawer-foot" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary" type="submit" disabled={busy || !codes.length}><Icon name="upload" />Ativar</button>
      </div>
    </form>
  );
}

export function useActivate() {
  const { openDrawer } = useUi();
  return (mac = '', client = null) => openDrawer({
    kicker: 'Ativar dispositivo', title: mac ? 'Trocar o acesso' : 'Ativar na TV',
    meta: mac || 'O aplicativo precisa estar instalado e aberto. O MAC aparece na tela da TV.',
    body: ({ close }) => <ActivateForm close={close} mac={mac} client={client} />,
  });
}

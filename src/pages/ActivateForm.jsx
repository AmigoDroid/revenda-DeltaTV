import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { api, errMsg, isPanel, notifyChanged } from '../lib/api.js';
import { Tabs, useUi } from '../ui.jsx';

/**
 * Ativar dispositivo = subir uma lista no aparelho, de dois jeitos:
 *  - Lista M3U: link da lista do cliente (POST /partner/mac/upload-list);
 *  - Código de parceiro: código + usuário + senha do painel (POST /partner/mac/configure, modo "partner").
 * Não consome licença nem crédito: crédito só serve para criar/renovar revendas.
 * `mac` preenchido (botão "Enviar lista" na linha do dispositivo) trava o campo do MAC.
 */
export default function ActivateForm({ close, mac: fixedMac = '' }) {
  const { toast } = useUi();
  // Painel de Revenda: os clientes entram por código de parceiro (sem lista M3U avulsa).
  const codeOnly = isPanel();
  const [tab, setTab] = useState(codeOnly ? 'partner' : 'm3u');
  const [mac, setMac] = useState(fixedMac);
  const [f, setF] = useState({ name: '', url: '', code: '', username: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const m = mac.trim();
      if (tab === 'm3u') {
        await api('/partner/mac/upload-list', { method: 'POST', body: { mac: m, name: f.name.trim(), url: f.url.trim() } });
        toast('Lista enviada para o dispositivo.');
      } else {
        await api('/partner/mac/configure', { method: 'POST', body: { mac: m, configuration: { mode: 'partner', confirm: true, code: f.code.trim(), username: f.username.trim(), password: f.password } } });
        toast('Dispositivo ativado com o código de parceiro.');
      }
      close(); notifyChanged();
    } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} autoComplete="off">
      <label><span>MAC da TV</span><span className="control"><Icon name="tv" />
        <input value={mac} onChange={(e) => setMac(e.target.value)} placeholder="AA:BB:CC:DD:EE:FF" readOnly={!!fixedMac} required spellCheck={false} /></span></label>
      {!codeOnly && <>
        <Tabs tabs={[['m3u', 'Lista M3U'], ['partner', 'Código de parceiro']]} value={tab} onChange={(k) => { setTab(k); setErr(''); }} />
        <div style={{ height: 14 }} />
      </>}
      {tab === 'm3u' ? (
        <>
          <label><span>Nome da lista</span><span className="control"><Icon name="list-video" /><input value={f.name} onChange={set('name')} placeholder="Ex.: Lista do João" maxLength={160} required /></span></label>
          <label><span>Link da lista M3U</span><span className="control"><Icon name="link" /><input type="url" value={f.url} onChange={set('url')} placeholder="http://servidor/get.php?username=…&password=…" required spellCheck={false} /></span></label>
        </>
      ) : (
        <>
          <label><span>Código de parceiro</span><span className="control"><Icon name="key-round" /><input value={f.code} onChange={set('code')} placeholder="Código do painel" minLength={4} maxLength={12} required spellCheck={false} /></span></label>
          <label><span>Usuário</span><span className="control"><Icon name="user" /><input value={f.username} onChange={set('username')} autoComplete="off" required spellCheck={false} /></span></label>
          <label><span>Senha</span><span className="control"><Icon name="lock" /><input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" required /></span></label>
        </>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      <div className="drawer-foot" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary" type="submit" disabled={busy}><Icon name="upload" />{tab === 'm3u' ? 'Enviar lista' : 'Ativar'}</button>
      </div>
    </form>
  );
}

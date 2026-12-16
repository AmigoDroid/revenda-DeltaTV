import { useEffect, useState } from 'react';
import { Icon } from './icons.jsx';
import { errMsg, publicApi } from './lib/api.js';
import { clearInviteToken, isPanelInvite } from './lib/invite.js';

function Brand() { return <div className="brand"><img src="/brand.svg" alt="" width="46" height="46" /><span>DeltaTV</span></div>; }
const goLogin = () => { clearInviteToken(); location.hash = '#/painel'; };

/** Cadastro público de revenda por link de convite. Verifica o convite antes de mostrar o formulário. */
export default function Cadastro({ token }) {
  const [state, setState] = useState(token ? 'checking' : 'invalid'); // checking | invalid | retry | ready | done
  const [master, setMaster] = useState('');
  const [msg, setMsg] = useState(token ? '' : 'Abra o link completo que você recebeu no convite.');
  const [f, setF] = useState({ contactName: '', email: '', phone: '', password: '', confirm: '', website: '' });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }));

  useEffect(() => {
    if (!token) return undefined;
    let live = true;
    setState('checking');
    publicApi(isPanelInvite(token) ? '/auth/revenda-invite/verify' : '/auth/network-invite/verify', { method: 'POST', body: { token } })
      .then((r) => { if (live) { setMaster(r?.masterName || ''); setState('ready'); } })
      .catch((ex) => {
        if (!live) return;
        // 4xx = convite inválido/vencido/esgotado; rede ou 5xx = pode tentar de novo.
        const bad = ex?.status >= 400 && ex?.status < 500 && ex.status !== 429;
        setMsg(bad ? (ex.message || 'Convite inválido ou vencido.') : errMsg(ex));
        setState(bad ? 'invalid' : 'retry');
      });
    return () => { live = false; };
  }, [token]);

  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (f.password.length < 12) { setErr('A senha precisa ter pelo menos 12 caracteres.'); return; }
    if (f.password !== f.confirm) { setErr('As senhas não conferem.'); return; }
    setBusy(true);
    try {
      const panel = isPanelInvite(token);
      await publicApi(panel ? '/auth/revenda-invite/register' : '/auth/register-reseller', { method: 'POST', body: {
        contactName: f.contactName.trim(), email: f.email.trim(), phone: f.phone.trim(), password: f.password,
        ...(panel ? { token } : { inviteToken: token }), ...(f.website ? { website: f.website } : {}),
      } });
      clearInviteToken(); setState('done');
    } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };

  let body;
  if (state === 'checking') body = <><header className="login-head"><h1>Verificando convite</h1><p>Aguarde um instante…</p></header></>;
  else if (state === 'invalid' || state === 'retry') body = (
    <>
      <header className="login-head"><h1>{state === 'invalid' ? 'Convite indisponível' : 'Não deu para verificar'}</h1><p>{msg}</p></header>
      {state === 'invalid' && <p className="muted">Peça um novo link a quem convidou você.</p>}
      {state === 'retry' && <button className="btn primary" type="button" onClick={() => window.location.reload()}>Tentar de novo</button>}
      <a href="#/painel" className="link-forgot" onClick={goLogin}>Já tenho conta · Entrar</a>
    </>
  );
  else if (state === 'done') body = (
    <>
      <header className="login-head"><h1>Cadastro enviado</h1><p>Se o convite estava válido, o acesso é imediato: entre com o e-mail e a senha que você acabou de criar.{isPanelInvite(token) ? ' Sua revenda começa em teste grátis.' : ''}</p></header>
      <p className="muted">Se este e-mail já tinha conta, use o login normal ou “Esqueceu sua senha?”.</p>
      <button className="btn primary" type="button" onClick={goLogin}>Ir para o login</button>
    </>
  );
  else body = (
    <form className="login-form" onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
      <header className="login-head"><h1>Conclua seu cadastro</h1><p>{master ? `Você foi convidado por ${master}.` : 'Você foi convidado para a rede de revendas.'}</p></header>
      <label><span>Seu nome</span><span className="control"><Icon name="user" /><input required minLength={2} maxLength={160} autoComplete="name" value={f.contactName} onChange={set('contactName')} /></span></label>
      <label><span>E-mail</span><span className="control"><Icon name="mail" /><input type="email" required autoComplete="email" autoCapitalize="none" spellCheck={false} value={f.email} onChange={set('email')} /></span></label>
      <label><span>WhatsApp / telefone</span><span className="control"><Icon name="smartphone" /><input type="tel" required minLength={8} maxLength={40} autoComplete="tel" inputMode="tel" value={f.phone} onChange={set('phone')} /></span></label>
      <label><span>Senha (mínimo 12 caracteres)</span><span className="control control--action"><Icon name="lock" />
        <input type={show ? 'text' : 'password'} required minLength={12} maxLength={128} autoComplete="new-password" value={f.password} onChange={set('password')} />
        <button type="button" className="control-btn" aria-label="Mostrar senha" aria-pressed={show} onClick={() => setShow(!show)}><Icon name={show ? 'eye-off' : 'eye'} /></button></span></label>
      <label><span>Repita a senha</span><span className="control"><Icon name="lock" /><input type={show ? 'text' : 'password'} required minLength={12} maxLength={128} autoComplete="new-password" value={f.confirm} onChange={set('confirm')} /></span></label>
      {/* isca anti-robô: invisível para pessoas */}
      <input tabIndex={-1} aria-hidden="true" autoComplete="off" name="website" value={f.website} onChange={set('website')} style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Criar minha conta'}</button>
      <a href="#/painel" className="link-forgot" onClick={goLogin}>Já tenho conta · Entrar</a>
    </form>
  );

  return (
    <main className="login">
      <div className="login-shell">
        <div className="login-side"><div className="card login-card"><Brand />{body}</div></div>
        <section className="login-stage" aria-hidden="true">
          <div className="stage-brand"><span className="stage-logo"><i /><img src="/brand.svg" alt="" width="72" height="72" /></span><b>DeltaTV</b></div>
          <h2 className="stage-title">Bem-vindo à <span>rede de revendas</span></h2>
          <p className="stage-lead">Crie seu acesso e comece a ativar TVs e atender clientes.</p>
        </section>
      </div>
    </main>
  );
}

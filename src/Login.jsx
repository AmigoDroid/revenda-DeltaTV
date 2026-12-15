import { useState } from 'react';
import { Icon } from './icons.jsx';
import { errMsg, login, publicApi } from './lib/api.js';

const FEATS = [['zap', 'Ativação em segundos', 'Informe o MAC e escolha a duração'], ['users', 'Clientes e vencimentos', 'Cobre no WhatsApp quem está vencendo'], ['layers', 'Estoque de licenças', 'Saldo e movimentações à vista'], ['activity', 'Tudo à vista', 'Online agora, dispositivos e avisos']];
const DEMO = [['A4:5E:60:1B:C2:7D', 'Roku, ativada agora', true], ['B8:27:EB:90:3F:11', 'Samsung TV, online agora'], ['DC:A6:32:5A:08:E4', 'Android TV, visto há 1 h']];

function Brand() { return <div className="brand"><img src="/brand.svg" alt="" width="46" height="46" /><span>DeltaTV</span></div>; }

/** Links que chegam por e-mail ou convite: cadastro de revenda (#cadastro?convite=) e nova senha (/redefinir-senha#token=). */
export function readPublicLink() {
  const invite = location.hash.match(/^#cadastro\?convite=([A-Za-z0-9_-]+)/);
  if (invite) return { kind: 'signup', token: invite[1] };
  const reset = location.pathname === '/redefinir-senha' && location.hash.match(/^#token=([A-Za-z0-9_-]+)/);
  return reset ? { kind: 'reset', token: reset[1] } : null;
}

export function PublicForm({ link, onClose }) {
  const signup = link.kind === 'signup';
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (name, label, props) => <label><span>{label}</span><span className="control"><input required value={f[name] || ''} onChange={(e) => setF({ ...f, [name]: e.target.value })} {...props} /></span></label>;
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      if (signup) {
        const r = await publicApi('/auth/register-reseller', { method: 'POST', body: { contactName: f.name, email: f.email, phone: f.phone, password: f.password, inviteToken: link.token } });
        setOk(r?.message || 'Cadastro enviado. Entre com seu e-mail e senha.');
      } else {
        await publicApi('/auth/password-reset/complete', { method: 'POST', body: { token: link.token, newPassword: f.password } });
        setOk('Senha alterada. Entre com a nova senha.');
      }
    } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };
  return (
    <main className="login">
      <div className="login-shell"><div className="login-side">
        <form className="card login-card" onSubmit={submit}>
          <Brand />
          <header className="login-head"><h1>{signup ? 'Criar sua revenda' : 'Nova senha'}</h1></header>
          {ok ? <p className="ok-msg" role="status">{ok}</p> : <>
            {signup && <>{field('name', 'Seu nome', { minLength: 2, maxLength: 160 })}{field('email', 'E-mail', { type: 'email', maxLength: 200 })}{field('phone', 'WhatsApp', { minLength: 8, maxLength: 40 })}</>}
            {field('password', 'Senha (mínimo 12 caracteres)', { type: 'password', minLength: 12, maxLength: 128, autoComplete: 'new-password' })}
            {err && <p className="error" role="alert">{err}</p>}
            <button className="btn primary" type="submit" disabled={busy}>{signup ? 'Cadastrar' : 'Salvar senha'}</button>
          </>}
          <a href="#" className="link-forgot" onClick={(e) => { e.preventDefault(); onClose(); }}>Ir para a entrada</a>
        </form>
      </div></div>
    </main>
  );
}

export default function Login({ message, onDone }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState(message || '');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await login(email.trim(), password); setPassword(''); await onDone(); } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };
  const forgot = async (e) => {
    e.preventDefault(); setErr('');
    try { await publicApi('/auth/password-reset/request', { method: 'POST', body: { email: email.trim(), audience: 'reseller' } }); setMode('login'); setOk('Se o e-mail existir, enviamos o link de recuperação.'); }
    catch (ex) { setErr(errMsg(ex)); }
  };
  return (
    <main className="login">
      <div className="login-shell">
        <div className="login-side">
          {mode === 'login' ? (
            <form className="card login-card" onSubmit={submit}>
              <Brand />
              <header className="login-head"><h1>Entrar</h1><p>Portal do revendedor. Use seu e-mail e senha.</p></header>
              <label><span>E-mail</span><span className="control"><Icon name="user" /><input type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} /></span></label>
              <label><span>Senha</span><span className="control control--action"><Icon name="lock" />
                <input type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="control-btn" aria-label="Mostrar senha" aria-pressed={show} onClick={() => setShow(!show)}><Icon name={show ? 'eye-off' : 'eye'} /></button></span></label>
              {err && <p className="error" role="alert">{err}</p>}
              {ok && <p className="ok-msg" role="status">{ok}</p>}
              <a href="#" className="link-forgot" onClick={(e) => { e.preventDefault(); setErr(''); setMode('forgot'); }}>Esqueceu sua senha?</a>
              <button className="btn primary" type="submit" disabled={busy}>Entrar</button>
            </form>
          ) : (
            <form className="card login-card" onSubmit={forgot}>
              <Brand />
              <header className="login-head"><h1>Recuperar senha</h1><p>Enviaremos um link para o seu e-mail.</p></header>
              <label><span>E-mail</span><span className="control"><Icon name="mail" /><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></span></label>
              {err && <p className="error" role="alert">{err}</p>}
              <button className="btn primary" type="submit">Enviar link</button>
              <a href="#" className="link-forgot" onClick={(e) => { e.preventDefault(); setMode('login'); }}>Voltar para a entrada</a>
            </form>
          )}
        </div>
        <section className="login-stage" aria-hidden="true">
          <div className="stage-brand"><span className="stage-logo"><i /><img src="/brand.svg" alt="" width="72" height="72" /></span><b>DeltaTV</b></div>
          <h2 className="stage-title">Bem-vindo ao <span>Portal do revendedor</span></h2>
          <p className="stage-lead">Suas TVs e clientes em um só lugar.</p>
          <div className="stage-feats">
            {FEATS.map(([i, t, s]) => <div className="stage-feat" key={t}><span className="stage-feat-ic"><Icon name={i} /></span><span><b>{t}</b><small>{s}</small></span></div>)}
            <div className="stage-dots"><i /><i /><i /><i /></div>
          </div>
          <p className="stage-label">Ativação pelo MAC da TV</p>
          <div className="stage-demo">{DEMO.map(([c, s, go]) => <div key={c} className={`stage-row ${go ? 'is-go' : ''}`}><span className="stage-code">{c}</span><small className="stage-sub">{s}</small><span className="stage-b is-ok">Ativa</span></div>)}</div>
        </section>
      </div>
    </main>
  );
}

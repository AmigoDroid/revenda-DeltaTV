import { useState } from 'react';
import { login, publicApi } from '../api.js';
import { Field, useLoad } from '../ui.jsx';

const Screen = ({ title, text, children }) => (
  <main className="center">
    <div className="card narrow">
      <div className="brand"><img src="/favicon.svg" alt="" width="36" height="36" /><strong>Revenda Pro</strong></div>
      <h1>{title}</h1>
      {text && <p className="muted">{text}</p>}
      {children}
    </div>
  </main>
);

function useForm(initial) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const bind = (name) => ({ value: values[name], onChange: (e) => setValues((v) => ({ ...v, [name]: e.target.value })) });
  const submit = (fn) => async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { await fn(values); } catch (ex) { setError(ex.message); } finally { setBusy(false); }
  };
  return { bind, submit, error, busy };
}

const FormError = ({ text }) => text && <p className="error" role="alert">{text}</p>;

export function Login() {
  const form = useForm({ email: '', password: '' });
  const [mode, setMode] = useState('login');
  const [sent, setSent] = useState(false);
  if (mode === 'forgot') return (
    <Screen title="Recuperar senha" text="Enviaremos um link para o seu e-mail.">
      {sent ? <p>Se o e-mail existir, o link chega em instantes.</p> : (
        <form onSubmit={form.submit(async ({ email }) => { await publicApi('/auth/password-reset/request', { email: email.trim(), audience: 'reseller' }); setSent(true); })}>
          <Field label="E-mail"><input type="email" required autoComplete="email" {...form.bind('email')} /></Field>
          <FormError text={form.error} />
          <button className="btn primary block" disabled={form.busy}>Enviar link</button>
        </form>
      )}
      <button type="button" className="link" onClick={() => { setMode('login'); setSent(false); }}>Voltar para a entrada</button>
    </Screen>
  );
  return (
    <Screen title="Entrar">
      <form onSubmit={form.submit(({ email, password }) => login(email.trim(), password))}>
        <Field label="E-mail"><input type="email" required autoComplete="username" {...form.bind('email')} /></Field>
        <Field label="Senha"><input type="password" required autoComplete="current-password" {...form.bind('password')} /></Field>
        <FormError text={form.error} />
        <button className="btn primary block" disabled={form.busy}>{form.busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
      <button type="button" className="link" onClick={() => setMode('forgot')}>Esqueceu sua senha?</button>
    </Screen>
  );
}

const goLogin = () => { window.location.hash = '#/painel'; };

/** Cadastro por link de convite: a conta nasce na rede de quem convidou, em teste grátis. */
export function Signup({ token }) {
  const invite = useLoad(() => publicApi('/auth/revenda-pro/invite/verify', { token }), [token]);
  const form = useForm({ contactName: '', email: '', phone: '', password: '', confirm: '', website: '' });
  const [done, setDone] = useState(false);
  if (invite.loading) return <Screen title="Verificando convite" text="Aguarde um instante…" />;
  if (invite.error) return (
    <Screen title="Convite indisponível" text={invite.error}>
      <p className="muted">Peça um novo link a quem convidou você.</p>
      <div className="actions"><button type="button" className="btn" onClick={invite.reload}>Tentar de novo</button><button type="button" className="btn" onClick={goLogin}>Já tenho conta</button></div>
    </Screen>
  );
  if (done) return (
    <Screen title="Cadastro enviado" text={`Entre com o e-mail e a senha que você acabou de criar. Sua revenda começa com ${invite.data?.trialDays} dia(s) de teste grátis e até ${invite.data?.trialLimit} ativações.`}>
      <p className="muted">Se este e-mail já tinha conta, use a senha antiga ou “Esqueceu sua senha?”.</p>
      <button type="button" className="btn primary block" onClick={goLogin}>Ir para o login</button>
    </Screen>
  );
  const send = async ({ confirm, website, ...values }) => {
    if (values.password !== confirm) throw new Error('As senhas não conferem.');
    await publicApi('/auth/revenda-pro/invite/register', {
      token, contactName: values.contactName.trim(), email: values.email.trim(), phone: values.phone.trim(), password: values.password,
      ...(website ? { website } : {}),
    });
    setDone(true);
  };
  return (
    <Screen title="Criar sua revenda" text={invite.data?.masterName ? `Você foi convidado por ${invite.data.masterName}. Teste grátis de ${invite.data.trialDays} dia(s) com até ${invite.data.trialLimit} ativações.` : undefined}>
      <form onSubmit={form.submit(send)}>
        <Field label="Seu nome"><input required minLength={2} maxLength={160} autoComplete="name" {...form.bind('contactName')} /></Field>
        <Field label="E-mail"><input type="email" required autoComplete="email" {...form.bind('email')} /></Field>
        <Field label="WhatsApp"><input type="tel" required minLength={8} maxLength={40} autoComplete="tel" {...form.bind('phone')} /></Field>
        <Field label="Senha (mínimo 12 caracteres)"><input type="password" required minLength={12} maxLength={128} autoComplete="new-password" {...form.bind('password')} /></Field>
        <Field label="Repita a senha"><input type="password" required minLength={12} maxLength={128} autoComplete="new-password" {...form.bind('confirm')} /></Field>
        {/* isca anti-robô: invisível para pessoas */}
        <input className="trap" tabIndex={-1} aria-hidden="true" autoComplete="off" name="website" {...form.bind('website')} />
        <FormError text={form.error} />
        <button className="btn primary block" disabled={form.busy}>{form.busy ? 'Enviando…' : 'Criar minha conta'}</button>
      </form>
      <button type="button" className="link" onClick={goLogin}>Já tenho conta</button>
    </Screen>
  );
}

export function ResetPassword() {
  // Lê o token uma vez e o tira da barra de endereço (não fica no histórico).
  const [token] = useState(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get('token') || '';
    if (value) window.history.replaceState(null, '', window.location.pathname);
    return value;
  });
  const form = useForm({ password: '', confirm: '' });
  const [done, setDone] = useState(false);
  const home = () => window.location.assign('/');
  if (!token) return <Screen title="Link inválido" text="Peça um novo link em “Esqueceu sua senha?”."><button type="button" className="btn primary block" onClick={home}>Ir para o login</button></Screen>;
  if (done) return <Screen title="Senha alterada"><button type="button" className="btn primary block" onClick={home}>Ir para o login</button></Screen>;
  return (
    <Screen title="Criar nova senha">
      <form onSubmit={form.submit(async ({ password, confirm }) => {
        if (password !== confirm) throw new Error('As senhas não conferem.');
        await publicApi('/auth/password-reset/complete', { token, newPassword: password });
        setDone(true);
      })}>
        <Field label="Nova senha (mínimo 12 caracteres)"><input type="password" required minLength={12} maxLength={128} autoComplete="new-password" {...form.bind('password')} /></Field>
        <Field label="Repita a senha"><input type="password" required minLength={12} maxLength={128} autoComplete="new-password" {...form.bind('confirm')} /></Field>
        <FormError text={form.error} />
        <button className="btn primary block" disabled={form.busy}>Salvar senha</button>
      </form>
    </Screen>
  );
}

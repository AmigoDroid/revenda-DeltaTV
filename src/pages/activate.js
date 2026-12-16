import { rp } from '../api.js';

/** "Ativar aparelho": o cliente entra com o código do seu DNS + usuário e senha dele. Usado no Painel e em Dispositivos. */
export async function activate(form, toast, mac = '') {
  const [providers, codes] = await Promise.all([rp('/providers'), rp('/codes')]);
  const names = new Map(providers.data.map((p) => [p.id, p.name]));
  const usable = codes.data.filter((c) => c.status !== 'revoked' && !c.revokedAt && names.has(c.providerId));
  if (!usable.length) {
    toast('Primeiro cadastre um DNS e crie o código dele.', 'bad');
    window.location.hash = '#/codigos';
    return false;
  }
  const done = await form({
    title: 'Ativar aparelho', submit: 'Ativar',
    text: 'O aplicativo precisa estar instalado e aberto na TV. O MAC aparece na tela dela.',
    fields: [
      { name: 'mac', label: 'MAC da TV', value: mac, required: true, readOnly: !!mac, placeholder: 'AA:BB:CC:DD:EE:FF' },
      { name: 'code', label: 'Servidor', options: usable.map((c) => [c.code, `${names.get(c.providerId)} (código ${c.code})`]), value: usable[0].code },
      { name: 'username', label: 'Usuário do cliente', required: true, autoComplete: 'off' },
      { name: 'password', label: 'Senha do cliente', type: 'password', required: true, autoComplete: 'new-password' },
    ],
    onSubmit: (v) => rp('/mac/configure', { method: 'POST', body: { mac: v.mac.trim(), configuration: { mode: 'partner', confirm: true, code: v.code, username: v.username.trim(), password: v.password } } }),
  });
  if (done) toast('Aparelho ativado.');
  return !!done;
}

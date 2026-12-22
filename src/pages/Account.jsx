import { Icon } from '../icons.jsx';
import { date, money, STATE, levelName } from '../format.js';
import { api, rp } from '../api.js';
import { Card, Page, useLoad, useUi } from '../ui.jsx';
import { useRef, useState } from 'react';
import { Avatar, prepareAvatar, saveAvatar, useAvatar } from '../avatar.jsx';
import { COLORS, logoSrc, setBrand, useBrand } from '../brand.jsx';

/** Foto de perfil: aparece no canto de cima do painel (e no menu da conta). */
function PhotoCard({ name }) {
  const { toast } = useUi();
  const photo = useAvatar();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try { await saveAvatar(await prepareAvatar(file)); toast('Foto de perfil salva.'); }
    catch (err) { toast(err.message || 'Não foi possível salvar a foto.', 'bad'); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await saveAvatar(null); toast('Foto removida.'); }
    catch (err) { toast(err.message || 'Não foi possível remover a foto.', 'bad'); }
    finally { setBusy(false); }
  };
  return (
    <Card icon="user" title="Foto de perfil">
      <div className="card-body photo-card">
        <Avatar name={name} size={88} className="photo-big" />
        <div className="photo-side">
          <p className="muted">Aparece no topo do painel. Use uma foto ou a logo da sua revenda (JPG, PNG ou WebP). O painel recorta em quadrado automaticamente.</p>
          <div className="btn-row">
            <button type="button" className="btn small primary" disabled={busy} onClick={() => input.current?.click()}><Icon name="upload" className="icon--sm" />{busy ? 'Salvando…' : photo ? 'Trocar foto' : 'Escolher foto'}</button>
            {photo && <button type="button" className="btn small" disabled={busy} onClick={remove}><Icon name="x" className="icon--sm" />Remover</button>}
          </div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick} />
        </div>
      </div>
    </Card>
  );
}


/** Personalizar o painel com a marca da revenda: logo (menu e tela inicial), nome no topo e cor de destaque.
 *  Vale também para as revendas abaixo, até elas personalizarem a própria. */
function BrandCard() {
  const { toast } = useUi();
  const brand = useBrand();
  const load = useLoad(() => rp('/brand'));
  const own = load.data?.own;
  const [name, setName] = useState(null);
  const [color, setColor] = useState(null);
  const [logo, setLogo] = useState(undefined); // undefined = não mexeu; null = remover; string = nova
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const nameNow = name ?? own?.name ?? '';
  const colorNow = color ?? own?.color ?? 'roxo';
  const logoNow = logo === undefined ? logoSrc(own) : logo;
  const changed = name !== null || color !== null || logo !== undefined;
  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    try { setLogo(await prepareAvatar(file)); } catch (err) { toast(err.message, 'bad'); }
  };
  const save = async (body) => {
    setBusy(true);
    try {
      const r = await rp('/brand', { method: 'PUT', body });
      setBrand(r.effective); setName(null); setColor(null); setLogo(undefined); load.reload();
      toast('Painel personalizado.');
    } catch (err) { toast(err.message || 'Não foi possível salvar.', 'bad'); }
    finally { setBusy(false); }
  };
  const submit = () => save({ ...(name !== null ? { name: name.trim() || null } : {}), ...(color !== null ? { color: color === 'roxo' ? null : color } : {}), ...(logo !== undefined ? { logo } : {}) });
  const reset = () => save({ name: null, color: null, logo: null });
  const fromUpline = brand?.from === 'upline' && !own?.name && !own?.color && !own?.logoUrl;
  return (
    <Card icon="palette" title="Personalizar o painel">
      <div className="card-body brand-card">
        <p className="muted">Deixe o painel com a cara da sua revenda: a sua logo aparece no menu e na tela inicial, o nome fica no topo e a cor muda os botões e destaques. As revendas abaixo de você também veem a sua marca, até personalizarem a delas.</p>
        {fromUpline && <p className="callout">Hoje o seu painel usa a marca de <b>{brand.fromName}</b>. Personalize abaixo para usar a sua.</p>}
        <div className="brand-grid">
          <div className="brand-preview" aria-label="Prévia">
            <img src={logoNow || '/brand.svg?v=2'} alt="" />
            <b>{nameNow || 'DeltaTV'}</b><small>Revenda Pro</small>
            <span className="brand-chip" style={{ background: COLORS[colorNow]?.light[0] }}>Botão</span>
          </div>
          <div className="brand-form">
            <div className="btn-row">
              <button type="button" className="btn small" disabled={busy} onClick={() => input.current?.click()}><Icon name="upload" className="icon--sm" />{logoNow ? 'Trocar logo' : 'Enviar logo'}</button>
              {logoNow && <button type="button" className="btn small ghost" disabled={busy} onClick={() => setLogo(null)}><Icon name="x" className="icon--sm" />Tirar logo</button>}
              <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick} />
            </div>
            <small className="muted">JPG, PNG ou WebP. O painel recorta em quadrado.</small>
            <label className="control"><span>Nome no topo do menu</span>
              <input value={nameNow} maxLength={40} placeholder="DeltaTV" onChange={(e) => setName(e.target.value)} /></label>
            <span className="brand-label">Cor de destaque</span>
            <div className="brand-colors" role="radiogroup" aria-label="Cor de destaque">
              {Object.entries(COLORS).map(([key, c]) => (
                <button key={key} type="button" role="radio" aria-checked={colorNow === key} title={c.label} aria-label={c.label}
                  className={`brand-swatch${colorNow === key ? ' is-on' : ''}`} style={{ background: c.light[0] }} onClick={() => setColor(key)} />
              ))}
            </div>
          </div>
        </div>
        <div className="btn-row">
          <button type="button" className="btn primary" disabled={busy || !changed} onClick={submit}>{busy ? 'Salvando…' : 'Salvar'}</button>
          {(own?.name || own?.color || own?.logoUrl) && <button type="button" className="btn ghost" disabled={busy} onClick={reset}>Voltar ao padrão</button>}
        </div>
      </div>
    </Card>
  );
}

export default function Account({ me, reload }) {
  const { form, toast } = useUi();
  const changePassword = async () => {
    if (await form({
      title: 'Trocar senha', text: 'Depois de salvar, entre de novo com a senha nova.',
      fields: [
        { name: 'currentPassword', label: 'Senha atual', type: 'password', required: true, autoComplete: 'current-password' },
        { name: 'newPassword', label: 'Nova senha (mínimo 8)', type: 'password', required: true, minLength: 8, maxLength: 128, autoComplete: 'new-password' },
      ],
      onSubmit: (v) => api('/auth/change-password', { method: 'POST', body: v }),
    })) toast('Senha alterada.');
  };
  const editProfile = async () => {
    if (await form({
      title: 'Editar meus dados', submit: 'Salvar',
      text: 'O nome aparece no topo do painel e para quem está acima de você. Para trocar o e-mail de acesso, confirme a sua senha atual.',
      fields: [
        { name: 'name', label: 'Nome', value: me.name || '', required: true, minLength: 2, maxLength: 160, autoComplete: 'name' },
        { name: 'phone', label: 'Telefone / WhatsApp', type: 'tel', value: me.phone || '', maxLength: 40, autoComplete: 'tel' },
        { name: 'email', label: 'E-mail de acesso (login)', type: 'email', value: me.loginEmail || me.email || '', required: true, maxLength: 200, autoComplete: 'email' },
        { name: 'currentPassword', label: 'Senha atual (só se trocar o e-mail)', type: 'password', maxLength: 128, autoComplete: 'current-password' },
      ],
      onSubmit: (v) => {
        const email = v.email.trim();
        const changedEmail = email.toLowerCase() !== (me.loginEmail || me.email || '').toLowerCase();
        if (changedEmail && !v.currentPassword) throw new Error('Digite a sua senha atual para trocar o e-mail.');
        return rp('/me', { method: 'PATCH', body: { name: v.name.trim(), phone: v.phone.trim(), ...(changedEmail ? { email, currentPassword: v.currentPassword } : {}) } });
      },
    })) { toast('Dados salvos.'); reload?.(); }
  };
  const contacts = useLoad(() => (me.canCreateResellers ? rp('/support/contacts') : Promise.resolve(null)));
  const editContacts = async () => {
    const c = contacts.data || {};
    if (await form({
      title: 'Contatos de suporte', submit: 'Salvar',
      text: 'As revendas abaixo de você veem os botões "Chamar no WhatsApp" e "Chamar no Telegram" no Suporte. O número e o usuário não aparecem para elas: o botão só abre a conversa. Deixe vazio para desligar o canal.',
      fields: [
        { name: 'whatsapp', label: 'WhatsApp (com DDD)', type: 'tel', value: c.whatsapp ? `+${c.whatsapp}` : '', maxLength: 40 },
        { name: 'telegram', label: 'Usuário do Telegram (ex.: @minhaloja)', value: c.telegram ? `@${c.telegram}` : '', maxLength: 80 },
      ],
      onSubmit: (v) => rp('/support/contacts', { method: 'PUT', body: { whatsapp: v.whatsapp.trim(), telegram: v.telegram.trim() } }),
    })) { contacts.reload(); toast('Contatos salvos.'); }
  };
  const kv = [['Nome', me.name], ['E-mail', me.loginEmail || me.email], ['Telefone', me.phone], ['Tipo', levelName(me.level)],
    ['Situação', STATE[me.state]?.[0]], ['Vigência até', me.houseAccount ? 'Sem vencimento' : date(me.endsAt)], ['Mensalidade do painel', me.houseAccount ? 'Isenta (conta própria)' : `${money(me.monthlyFeeCents)} por mês`]];
  return (
    <Page title="Configurações">
      <PhotoCard name={me.name} />
      <BrandCard />
      <Card icon="user" title="Minha conta" extra={<div className="btn-row"><button type="button" className="btn small primary" onClick={editProfile}><Icon name="pencil" className="icon--sm" />Editar meus dados</button><button type="button" className="btn small" onClick={changePassword}><Icon name="lock" className="icon--sm" />Trocar senha</button></div>}>
        <dl className="kv">{kv.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v ?? '—'}</dd></div>)}</dl>
      </Card>
      {me.canCreateResellers && (
        <Card icon="message-circle" title="Contatos de suporte da minha rede" extra={<button type="button" className="btn small" onClick={editContacts}>Editar</button>}>
          <div className="card-body">
            <p className="muted">Como as revendas abaixo de você falam com você. O chat do painel está sempre disponível; WhatsApp e Telegram aparecem só se você configurar aqui.</p>
            <dl className="kv">
              <div style={{ display: 'contents' }}><dt>WhatsApp</dt><dd>{contacts.data?.whatsapp ? 'Configurado' : 'Não configurado'}</dd></div>
              <div style={{ display: 'contents' }}><dt>Telegram</dt><dd>{contacts.data?.telegram ? 'Configurado' : 'Não configurado'}</dd></div>
            </dl>
          </div>
        </Card>
      )}
      <Card icon="info" title="Como funciona">
        <div className="card-body">
          <ul className="note-list">
            <li><b>Revenda em teste:</b> poucos clientes e não cria outras revendas.</li>
            <li><b>Revenda ativa:</b> clientes e aparelhos sem limite, sem gastar crédito.</li>
            <li><b>Crédito:</b> serve só para criar ou renovar revendas. 1 crédito = 1 revenda por 1 mês.</li>
            <li><b>Plano vencido:</b> {me.graceDays > 0 ? `o painel ainda funciona por ${me.graceDays} dia(s). Depois` : 'quando o prazo acaba'} o painel é desativado e os clientes perdem o acesso. Renovou, todos voltam na hora.</li>
          </ul>
        </div>
      </Card>
      <Card icon="message-circle" title="Suporte">
        <div className="card-body">
          <p>{me.supportContact || 'Fale com quem criou a sua revenda.'}</p>
          {me.parent && <p className="muted">Sua revenda foi criada por {me.parent.name}{me.parent.phone ? ` (${me.parent.phone})` : ''}.</p>}
        </div>
      </Card>
    </Page>
  );
}

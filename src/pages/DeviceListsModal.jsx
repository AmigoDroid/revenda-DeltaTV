import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Field, Modal, useAction, useUi } from "../ui.jsx";
import DeviceLists, { hasLicenseList, removeMessage, saveMessage } from "./DeviceLists.jsx";

/**
 * Listas da TV a partir de um item de "Meus dispositivos" (parceiro e revenda): ver, EXCLUIR e ADICIONAR listas.
 * O item (activation.id) identifica a TV; o servidor só devolve/altera as listas que pertencem a quem está logado
 * (partnerId vem do token, nunca daqui) e registra cada alteração em auditoria com o nome de quem fez.
 */
export default function DeviceListsModal({ activation, onClose, onChanged, focus = "add" }) {
  const { confirm } = useUi();
  const run = useAction();
  const [state, setState] = useState(null);
  const base = `/partner/devices/${activation.id}`;
  const addRef = useRef(null);

  const load = async () => {
    const d = await run(() => api(`${base}/lists`));
    if (d && d !== true) setState(d);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [activation.id]);
  // "Adicionar lista" abre já no formulário (rola até ele e foca o primeiro campo).
  useEffect(() => {
    if (state && focus === "add" && addRef.current) {
      addRef.current.scrollIntoView({ block: "start" });
      addRef.current.querySelector("input,select")?.focus();
    }
  }, [state, focus]);

  const remove = async (list) => {
    const c = await confirm({ title: "Excluir lista", danger: true, reason: "required", confirmLabel: "Excluir", message: `${removeMessage(list, state.mac)} A lista também deixa de aparecer no aplicativo da TV.` });
    if (!c) return;
    const r = await run(() => api(`${base}/remove-list`, { method: "POST", body: { reason: c.reason, activationId: list.activationId } }), "Lista excluída.");
    if (r && r !== true && r.removed === false) await run(async () => { throw new Error(r.message || "Nada a excluir."); });
    if (r) { await load(); onChanged?.(); }
  };

  const add = async (configuration) => {
    const c = await confirm({
      title: "Adicionar lista", confirmLabel: configuration.mode === "partner" ? "Adicionar parceiro" : "Salvar lista",
      message: `${saveMessage(configuration, state.mac)} Esta alteração será registrada em seu nome.`,
    });
    if (!c) return false;
    const r = await run(() => api(`${base}/add-list`, { method: "POST", body: { configuration } }), "Lista adicionada.");
    if (r) { await load(); onChanged?.(); }
    return true;
  };

  return (
    <Modal title={`Listas da TV ${state?.mac || ""}`} onClose={onClose} wide>
      {!state ? <p className="muted">Carregando…</p> : (
        <>
          <p className="muted">Aqui aparecem só as listas que pertencem a você neste aparelho. Excluir também remove a lista do aplicativo da TV.</p>
          <DeviceLists device={state} onRemove={remove} />
          <div ref={addRef}><AddListForm device={state} allowPlaylist={state.allowPlaylistMode} onSubmit={add} /></div>
        </>
      )}
    </Modal>
  );
}

function AddListForm({ device, allowPlaylist, onSubmit }) {
  const [mode, setMode] = useState("partner");
  const [f, setF] = useState({ code: "", username: "", password: "", name: "", url: "", licenseCode: "" });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const needsLicense = !hasLicenseList(device);
  const submit = async (e) => {
    e.preventDefault();
    const body = mode === "partner"
      ? { mode, confirm: true, code: f.code, username: f.username, password: f.password }
      : { mode, confirm: true, name: f.name, url: f.url, ...(f.licenseCode ? { licenseCode: f.licenseCode } : {}) };
    const attempted = await onSubmit(body);
    if (attempted) setF((x) => ({ ...x, password: "" })); // nunca deixa a senha do provedor em tela/estado
  };
  return (
    <form onSubmit={submit}>
      <h4 style={{ marginTop: 16 }}>Adicionar nova lista nesta TV</h4>
      {allowPlaylist && (
        <Field label="Tipo de lista">
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="partner">Parceria (código + usuário e senha do provedor)</option>
            <option value="playlist">Lista própria (nome + URL M3U)</option>
          </select>
        </Field>
      )}
      {mode === "partner" ? (
        <>
          {!allowPlaylist && <p className="muted">Use o código da sua parceria e o usuário/senha do cliente no provedor.</p>}
          <Field label="Código"><input value={f.code} onChange={set("code")} required minLength={4} maxLength={12} autoComplete="off" /></Field>
          <Field label="Usuário do provedor"><input value={f.username} onChange={set("username")} required autoComplete="off" /></Field>
          <Field label="Senha do provedor"><input type="password" value={f.password} onChange={set("password")} required autoComplete="new-password" /></Field>
        </>
      ) : (
        <>
          <Field label="Nome da lista"><input value={f.name} onChange={set("name")} required maxLength={160} /></Field>
          <Field label="URL da lista (M3U)"><input type="url" value={f.url} onChange={set("url")} required autoComplete="off" /></Field>
          {needsLicense && <Field label="Código da licença" hint="Obrigatório para ativar uma TV que ainda não tem licença."><input value={f.licenseCode} onChange={set("licenseCode")} minLength={8} autoComplete="off" /></Field>}
        </>
      )}
      <div className="actions left"><button className="btn primary">{mode === "partner" ? "Adicionar lista" : "Salvar lista própria"}</button></div>
    </form>
  );
}

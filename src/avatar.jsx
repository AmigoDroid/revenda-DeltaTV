/** Foto de perfil da conta: fica no backend em /auth/profile (a mesma "Minha conta" de todos os painéis).
 *  O painel recorta a foto em quadrado, reduz para 256 px e envia em JPEG (o backend aceita até 96 KB). */
import { useEffect, useState } from 'react';
import { api } from './api.js';

let photo;            // undefined = ainda não carregou; null = sem foto
let loading = null;
const EVENT = 'avatar-changed';

function load() {
  loading ??= api('/auth/profile')
    .then((r) => { photo = r?.profile?.avatarData || null; window.dispatchEvent(new Event(EVENT)); })
    .catch(() => { photo = photo ?? null; })
    .finally(() => { loading = null; });
  return loading;
}

/** Foto atual (data URI) ou null. Atualiza sozinha quando a pessoa troca a foto. */
export function useAvatar() {
  const [value, setValue] = useState(photo ?? null);
  useEffect(() => {
    const update = () => setValue(photo ?? null);
    window.addEventListener(EVENT, update);
    if (photo === undefined) load(); else update();
    return () => window.removeEventListener(EVENT, update);
  }, []);
  return value;
}

/** Salva (data URI) ou remove (null) a foto. */
export async function saveAvatar(dataUri) {
  const r = await api('/auth/profile/avatar', { method: 'PATCH', body: { avatarData: dataUri } });
  photo = r?.avatarData ?? null;
  window.dispatchEvent(new Event(EVENT));
  return photo;
}

/** Lê a imagem escolhida, recorta o centro em quadrado e devolve JPEG de 256 px com menos de 90 KB. */
export async function prepareAvatar(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error('Escolha um arquivo de imagem (JPG, PNG ou WebP).');
  if (file.size > 15 * 1024 * 1024) throw new Error('A imagem é muito grande. Escolha uma de até 15 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Não foi possível abrir esta imagem. Tente outra.'));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error('Não foi possível abrir esta imagem. Tente outra.');
    const size = Math.min(256, side);
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, size, size); // PNG transparente não fica preto
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    for (const q of [0.86, 0.75, 0.62, 0.5, 0.4]) {
      const data = canvas.toDataURL('image/jpeg', q);
      if (data.length * 0.75 < 90 * 1024) return data;
    }
    throw new Error('Não foi possível reduzir esta imagem. Tente outra.');
  } finally { URL.revokeObjectURL(url); }
}

/** Bolinha com a foto, ou a inicial do nome quando não há foto. */
export function Avatar({ name, size, className = '' }) {
  const src = useAvatar();
  const style = size ? { width: size, height: size, fontSize: Math.round(size * 0.42) } : undefined;
  return src
    ? <i className={`avatar has-photo ${className}`} style={style}><img src={src} alt="" /></i>
    : <i className={`avatar ${className}`} style={style}>{(name || '').trim().charAt(0).toUpperCase() || '?'}</i>;
}

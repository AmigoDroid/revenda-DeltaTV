/** "Personalizar Sistema": encaixe das imagens do tema no tamanho exato do app (logo e banner). Tudo é feito no navegador. */
export const FORMATS = {
  logo: [{ id: 'wide', label: 'Larga (600 × 200)', w: 600, h: 200 }, { id: 'square', label: 'Quadrada (400 × 400)', w: 400, h: 400 }],
  background: [{ id: 'full', label: 'Tela cheia (1920 × 1080)', w: 1920, h: 1080 }],
};
const MAX = 900 * 1024;

export function checkImageFile(file) {
  if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Escolha uma imagem JPG, PNG ou WebP.');
  if (file.size > 25 * 1024 * 1024) throw new Error('A imagem é muito grande. Escolha uma de até 25 MB.');
}

/** Parte da logo que tem desenho: tira a margem transparente, senão ela ficaria minúscula no espaço fixo do app. */
function visibleArea(img) {
  const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const c = canvas.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, w, h);
  const { data } = c.getImageData(0, 0, w, h);
  let x1 = w, y1 = h, x2 = -1, y2 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 12) { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; }
  if (x2 < 0) throw new Error('Esta logo está totalmente transparente. Escolha outra.');
  const x = Math.floor(x1 / k), y = Math.floor(y1 / k);
  return { x, y, w: Math.min(img.naturalWidth, Math.ceil((x2 + 1) / k)) - x, h: Math.min(img.naturalHeight, Math.ceil((y2 + 1) / k)) - y };
}

/** Abre a imagem (arquivo escolhido ou a que já está no servidor) numa cópia de até 2560 px. Na logo, sem a margem transparente. */
export async function loadThemeImage(src, kind) {
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    if (/^http/.test(src)) i.crossOrigin = 'anonymous';
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('Não foi possível abrir esta imagem. Tente outra.'));
    i.src = src;
  });
  const area = kind === 'logo' ? visibleArea(img) : { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  const k = Math.min(1, 2560 / Math.max(area.w, area.h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(area.w * k)); canvas.height = Math.max(1, Math.round(area.h * k));
  const c = canvas.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, area.x, area.y, area.w, area.h, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Zoom inicial: 1 mostra a imagem inteira; `cover` cobre o quadro todo, sem sobras. */
export function fitZoom(image, f, cover) {
  const a = f.w / image.width, b = f.h / image.height;
  return cover ? Math.min(6, Math.max(a, b) / Math.min(a, b)) : 1;
}
const sizeOf = (image, f, zoom) => { const k = Math.min(f.w / image.width, f.h / image.height) * zoom; return [image.width * k, image.height * k]; };

/** Não deixa a imagem sair do quadro: maior que ele, não abre buraco; menor, fica inteira dentro. */
export function clampImage(image, f, view) {
  const [w, h] = sizeOf(image, f, view.zoom);
  const lx = Math.abs(w - f.w) / 2, ly = Math.abs(h - f.h) / 2;
  return { ...view, x: Math.min(lx, Math.max(-lx, view.x)), y: Math.min(ly, Math.max(-ly, view.y)) };
}

/** Desenha o resultado. No banner, a sobra é preenchida com a própria imagem bem desfocada, em vez de faixas pretas. */
export function drawThemeImage(canvas, image, f, view, kind) {
  const c = canvas.getContext('2d');
  const [w, h] = sizeOf(image, f, view.zoom);
  c.clearRect(0, 0, f.w, f.h);
  c.imageSmoothingQuality = 'high';
  if (kind === 'background') {
    c.fillStyle = '#000'; c.fillRect(0, 0, f.w, f.h);
    if (w < f.w - 1 || h < f.h - 1) {
      const tiny = document.createElement('canvas'); tiny.width = 32; tiny.height = 18;
      const t = tiny.getContext('2d'); t.imageSmoothingQuality = 'high';
      const k = Math.max(32 / image.width, 18 / image.height);
      t.drawImage(image, (32 - image.width * k) / 2, (18 - image.height * k) / 2, image.width * k, image.height * k);
      c.drawImage(tiny, 1, 1, 30, 16, 0, 0, f.w, f.h);
      c.fillStyle = 'rgba(0, 0, 0, .35)'; c.fillRect(0, 0, f.w, f.h);
    }
  }
  c.drawImage(image, (f.w - w) / 2 + view.x, (f.h - h) / 2 + view.y, w, h);
}

const toBlob = (canvas, type, quality) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível preparar a imagem.'))), type, quality));
/** Arquivo final, no tamanho exato. Logo em PNG (mantém a transparência); banner em JPEG leve. */
export async function exportThemeImage(image, f, view, kind) {
  const canvas = document.createElement('canvas'); canvas.width = f.w; canvas.height = f.h;
  drawThemeImage(canvas, image, f, view, kind);
  if (kind === 'logo') return toBlob(canvas, 'image/png');
  for (let quality = 0.88; ; quality -= 0.1) {
    const blob = await toBlob(canvas, 'image/jpeg', quality);
    if (blob.size <= MAX || quality < 0.4) return blob;
  }
}

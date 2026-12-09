// Pequenos utilitários de interface usados pelas três páginas.
import { modo, configAusente, ouvirConexao } from './estado.js';
import { fotoValida } from './logica.js';
import qrcode from './vendor/qrcode.mjs';

export function mostrarAvisoDeModo() {
  if (modo !== 'local') return;
  const aviso = document.createElement('div');
  aviso.className = 'aviso-modo';
  aviso.textContent = configAusente
    ? 'Modo local: Firebase não configurado (sincroniza só neste navegador)'
    : 'Modo local (sincroniza só neste navegador)';
  document.body.appendChild(aviso);
}

/** Liga um elemento .conexao ao estado online/offline. `sempreVisivel`: mostra também quando online. */
export function ligarIndicadorDeConexao(el, { sempreVisivel = false } = {}) {
  if (!el) return;
  ouvirConexao((online) => {
    el.classList.toggle('offline', !online);
    el.textContent = online ? 'Conectado' : 'Sem conexão';
    el.hidden = online && !sempreVisivel;
  });
}

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Recorta o centro da foto em quadrado, reduz para lado×lado e devolve um JPEG em data URL.
 * Baixa a qualidade até caber no limite aceito pelo banco (ver fotoValida).
 */
export function reduzirFoto(arquivo, lado = 320) {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const corte = Math.min(img.naturalWidth, img.naturalHeight);
      const c = document.createElement('canvas');
      c.width = c.height = lado;
      c.getContext('2d').drawImage(
        img, (img.naturalWidth - corte) / 2, (img.naturalHeight - corte) / 2, corte, corte, 0, 0, lado, lado,
      );
      URL.revokeObjectURL(url);
      let saida = '';
      for (const q of [0.78, 0.68, 0.58, 0.48, 0.38]) {
        saida = c.toDataURL('image/jpeg', q);
        if (fotoValida(saida)) break;
      }
      ok(saida);
    };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('imagem inválida')); };
    img.src = url;
  });
}

/** Desenha o QR code (SVG, vetorial: nítido em qualquer tamanho) dentro de `container`. */
export function desenharQr(container, texto) {
  const qr = qrcode(0, 'M'); // tipo 0 = escolhe o menor tamanho que couber; correção "M" (~15%)
  qr.addData(texto);
  qr.make();
  const n = qr.getModuleCount();
  const margem = 2; // zona de silêncio (mínimo recomendado: 4 módulos; o cartão branco em volta completa)
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + margem} ${r + margem}h1v1h-1z`;
  }
  const lado = n + margem * 2;
  container.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges" role="img" aria-label="QR code para acompanhar o bingo no celular"><rect width="${lado}" height="${lado}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  return n;
}

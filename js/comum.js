// Pequenos utilitários de interface usados pelas três páginas.
import { modo, configAusente, ouvirConexao } from './estado.js';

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

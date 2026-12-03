// Grade 10×10 compartilhada (TV e controle). Cada casa: número em cima, furo embaixo.
import { MIN, MAX } from './logica.js';

export function criarTabuleiro(container, { tocavel = false, aoTocar } = {}) {
  // O container define a largura (unidades cqw); a .grade interna é a placa.
  container.classList.add('tabuleiro');
  if (tocavel) container.classList.add('tocavel');
  container.innerHTML = '';
  const grade = document.createElement('div');
  grade.className = 'grade';
  container.appendChild(grade);
  const casas = new Map();

  for (let n = MIN; n <= MAX; n++) {
    const casa = document.createElement(tocavel ? 'button' : 'div');
    casa.className = 'casa';
    casa.dataset.n = n;
    if (tocavel) {
      casa.type = 'button';
      casa.setAttribute('aria-label', `Número ${n}`);
      casa.addEventListener('click', () => aoTocar?.(n));
    }
    casa.innerHTML = `<span class="numero">${n}</span><span class="furo"><span class="pedra"></span></span>`;
    grade.appendChild(casa);
    casas.set(n, casa);
  }

  return {
    /** Põe pedra em todos os números da lista e tira dos demais. `exceto` fica sem pedra (aguardando animação). */
    atualizar(sorteados, exceto = new Set()) {
      const s = new Set(sorteados);
      for (const [n, casa] of casas) {
        const marcado = s.has(n) && !exceto.has(n);
        casa.classList.toggle('sorteado', marcado);
        if (tocavel) casa.setAttribute('aria-pressed', String(marcado));
      }
    },
    marcar(n) { casas.get(n)?.classList.add('sorteado'); },
    desmarcar(n) { casas.get(n)?.classList.remove('sorteado'); },
    destacar(n, classe = 'acabou-de-sair', ms = 2500) {
      const casa = casas.get(n);
      if (!casa) return;
      casa.classList.add(classe);
      setTimeout(() => casa.classList.remove(classe), ms);
    },
    /** Retângulo do furo na tela (para a animação de voo). */
    posicaoDoFuro(n) { return casas.get(n)?.querySelector('.furo').getBoundingClientRect(); },
  };
}

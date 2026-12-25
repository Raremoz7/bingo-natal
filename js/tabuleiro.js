// Tabuleiro compartilhado (TV e controle). Cada casa: número em cima, furo embaixo.
// `colunas` define o formato: 20 (TV, 20×5) ou 10 (celular, 10×10).
import { MIN, MAX } from './logica.js';

export function criarTabuleiro(container, { tocavel = false, aoTocar, colunas = 10, preencher = false } = {}) {
  const total = MAX - MIN + 1;
  // O container define a largura (unidades cqw); a .grade interna é a placa.
  container.classList.add('tabuleiro');
  if (tocavel) container.classList.add('tocavel');
  if (preencher) container.classList.add('preencher');
  container.innerHTML = '';
  const grade = document.createElement('div');
  grade.className = 'grade';
  container.appendChild(grade);
  const casas = new Map();

  for (let n = MIN; n <= MAX; n++) {
    const casa = document.createElement(tocavel ? 'button' : 'div');
    const i = n - MIN;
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

  // Define o número de colunas: variáveis da grade e os fios de cada casa.
  function formatar(novas) {
    colunas = novas;
    const linhas = Math.ceil(total / colunas);
    grade.style.setProperty('--colunas', colunas);
    grade.style.setProperty('--linhas', linhas);
    for (const [n, casa] of casas) {
      const i = n - MIN;
      casa.classList.toggle('fim-linha', (i + 1) % colunas === 0);
      casa.classList.toggle('meio-linha', colunas % 2 === 0 && (i + 1) % colunas === colunas / 2);
      casa.classList.toggle('ultima-linha', Math.floor(i / colunas) === linhas - 1);
    }
  }
  formatar(colunas);

  return {
    formatar,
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
    /**
     * Animação de nova rodada: as pedras saltam e caem do tabuleiro, em onda da esquerda para a direita.
     * Ao terminar, o tabuleiro fica sem nenhuma pedra.
     */
    async varrer(duracao = 1800) {
      const pedras = [...casas].filter(([, c]) => c.classList.contains('sorteado'))
        .map(([n, c]) => [n, c.querySelector('.pedra')]);
      if (!pedras.length) return;
      container.classList.add('varrendo');
      const anims = pedras.map(([n, pedra]) => {
        const atraso = (((n - MIN) % colunas) / colunas) * duracao * 0.55 + Math.random() * duracao * 0.15;
        return pedra.animate(
          [
            { transform: 'translateY(0) scale(1) rotate(0deg)', opacity: 1 },
            { transform: 'translateY(-12%) scale(1.3) rotate(-25deg)', opacity: 1, offset: 0.25 },
            { transform: 'translateY(260%) scale(0.35) rotate(140deg)', opacity: 0 },
          ],
          { duration: duracao * 0.3, delay: atraso, easing: 'cubic-bezier(0.5, 0, 0.9, 0.4)', fill: 'both' },
        );
      });
      try { await Promise.all(anims.map((a) => a.finished)); } catch { /* cancelada */ }
      this.atualizar([]);
      anims.forEach((a) => a.cancel());
      void container.offsetWidth; // aplica o estado vazio antes de religar as transições
      container.classList.remove('varrendo');
    },
    /** Retângulo do furo na tela (para a animação de voo). */
    posicaoDoFuro(n) { return casas.get(n)?.querySelector('.furo').getBoundingClientRect(); },
  };
}

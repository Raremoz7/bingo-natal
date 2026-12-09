// Acompanhamento ao vivo no celular (leitura apenas): tabuleiro, últimos números e vitória.
// Esta página nunca grava nada: não há botão de sortear, desfazer, nova rodada nem conferir.
import { ouvir } from './estado.js';
import { ultimos } from './logica.js';
import { criarTabuleiro } from './tabuleiro.js';
import { mostrarAvisoDeModo, ligarIndicadorDeConexao } from './comum.js';

const tabuleiro = criarTabuleiro(document.getElementById('tabuleiro'), { colunas: 10 });
const ultimoEl = document.getElementById('ultimo');
const anterioresEl = document.getElementById('anteriores');
const contagemEl = document.getElementById('contagem');
const rodadaEl = document.getElementById('rodada');
const vitoriaEl = document.getElementById('vitoria');
const vitoriaNomeEl = document.getElementById('vitoriaNome');

let ultimoVisto; // último número exibido (para destacar só o que acabou de sair)

ouvir((estado) => {
  tabuleiro.atualizar(estado.sorteados);
  const [ultimo, ...anteriores] = ultimos(estado.sorteados, 6);
  ultimoEl.classList.toggle('vazio', ultimo === undefined);
  ultimoEl.firstElementChild.textContent = ultimo ?? '—';
  anterioresEl.innerHTML = Array.from({ length: 5 }, (_, i) => anteriores[i])
    .map((n) => (n === undefined ? '<li class="vazio">·</li>' : `<li class="bola"><span class="numero-bola">${n}</span></li>`))
    .join('');
  contagemEl.textContent = estado.sorteados.length;
  rodadaEl.textContent = estado.rodada;

  if (ultimoVisto !== undefined && ultimo !== undefined && ultimo !== ultimoVisto && estado.sorteados.includes(ultimo)) {
    tabuleiro.destacar(ultimo);
  }
  ultimoVisto = ultimo ?? null;

  vitoriaEl.hidden = !estado.vitoria;
  if (estado.vitoria) vitoriaNomeEl.textContent = estado.vitoria.nome;
});

mostrarAvisoDeModo();
ligarIndicadorDeConexao(document.getElementById('conexao'), { sempreVisivel: true });

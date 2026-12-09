// Tela de controle (celular): marcar, desmarcar, desfazer e nova rodada.
import { ouvir, marcar, desmarcar, desfazerUltimo, novaRodada } from './estado.js';
import { validarNumero } from './logica.js';
import { criarTabuleiro } from './tabuleiro.js';
import { mostrarAvisoDeModo, ligarIndicadorDeConexao } from './comum.js';

const form = document.getElementById('formMarcar');
const campo = document.getElementById('campoNumero');
const mensagem = document.getElementById('mensagem');
const ultimoEl = document.getElementById('ultimo');
const contagemEl = document.getElementById('contagem');
const botaoDesfazer = document.getElementById('desfazer');
const botaoNovaRodada = document.getElementById('novaRodada');

let estado = { sorteados: [], rodada: 1 };

const tabuleiro = criarTabuleiro(document.getElementById('tabuleiro'), {
  tocavel: true,
  aoTocar: async (n) => {
    if (estado.sorteados.includes(n)) {
      if (confirm(`Desmarcar o ${n}?`)) {
        if (await salvarOuAvisar(() => desmarcar(n))) avisar(`${n} desmarcado`, 'info');
      }
    } else {
      await tentarMarcar(n);
    }
  },
});

// Feedback de gravação: mostra "Salvando…" e, se demorar (internet fraca ou caiu), avisa que
// a ação fica pendente. O Firebase conclui sozinho quando a conexão volta.
const ESPERA_SEM_INTERNET_MS = 3000;
let salvandoAgora = 0;
async function salvando(acao) {
  salvandoAgora++;
  document.body.classList.add('salvando');
  const aviso = setTimeout(() => {
    avisar('Sem internet… vai salvar quando a conexão voltar.', 'info', { fixa: true });
  }, ESPERA_SEM_INTERNET_MS);
  avisar('Salvando…', 'info', { fixa: true });
  try {
    return await acao();
  } finally {
    clearTimeout(aviso);
    if (--salvandoAgora === 0) document.body.classList.remove('salvando');
  }
}

/** Como `salvando`, mas trata erro com aviso. Retorna true se gravou. */
async function salvarOuAvisar(acao) {
  try { await salvando(acao); return true; }
  catch (e) {
    console.error(e);
    avisar('Não consegui salvar. Verifique a internet.', 'erro');
    return false;
  }
}

let temporizador;
function avisar(texto, tipo = 'ok', { fixa = false } = {}) {
  mensagem.textContent = texto;
  mensagem.dataset.tipo = tipo;
  clearTimeout(temporizador);
  if (!fixa) temporizador = setTimeout(() => { mensagem.textContent = ''; }, 3500);
}

async function tentarMarcar(n) {
  try {
    const marcou = await salvando(() => marcar(n));
    if (marcou) {
      avisar(`${n} marcado`, 'ok');
      navigator.vibrate?.(40);
    } else {
      avisar(`O ${n} já saiu!`, 'erro');
    }
  } catch (e) {
    console.error(e);
    avisar('Não consegui salvar. Verifique a internet.', 'erro');
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = validarNumero(campo.value);
  if (!r.ok) { avisar(r.erro, 'erro'); campo.select(); return; }
  campo.value = '';
  campo.focus();
  await tentarMarcar(r.n);
});

botaoDesfazer.addEventListener('click', async () => {
  const ultimo = estado.sorteados.at(-1);
  if (ultimo === undefined) return;
  if (!confirm(`Desfazer o último número (${ultimo})?`)) return;
  if (await salvarOuAvisar(() => desfazerUltimo())) avisar(`${ultimo} removido`, 'info');
});

botaoNovaRodada.addEventListener('click', async () => {
  if (!confirm('Começar uma NOVA RODADA? O tabuleiro será limpo.')) return;
  if (await salvarOuAvisar(() => novaRodada())) avisar('Nova rodada começou', 'ok');
});

ouvir((novo) => {
  estado = novo;
  tabuleiro.atualizar(novo.sorteados);
  const ultimo = novo.sorteados.at(-1);
  ultimoEl.textContent = ultimo ?? '—';
  contagemEl.textContent = novo.sorteados.length;
  botaoDesfazer.disabled = ultimo === undefined;
  botaoDesfazer.textContent = ultimo === undefined ? 'Desfazer último' : `Desfazer último (${ultimo})`;
});

// Mantém ?modo=local ao navegar para a conferência.
document.getElementById('linkConferir').href = `conferir.html${location.search}`;
document.getElementById('linkConvidados').href = `convidados.html${location.search}`;

mostrarAvisoDeModo();
ligarIndicadorDeConexao(document.getElementById('conexao'), { sempreVisivel: true });

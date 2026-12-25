// Tela pública (TV): só lê o estado e anima cada número novo.
import { ouvir } from './estado.js';
import { diferenca, ultimos, criarRastreioRevisao, urlDeAcompanhamento } from './logica.js';
import { criarTabuleiro } from './tabuleiro.js';
import { criarCelebracao } from './vitoria.js';
import { mostrarAvisoDeModo, ligarIndicadorDeConexao, esperar, desenharQr } from './comum.js';

const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Durações (ms). A URL aceita ?rapido=1 para testes automatizados.
const RAPIDO = new URLSearchParams(location.search).has('rapido');
const T = RAPIDO
  ? { entrada: 60, exibicao: 100, voo: 80, faixa: 150, topo: 80, limpeza: 150 }
  : { entrada: 600, exibicao: 3400, voo: 900, faixa: 2200, topo: 800, limpeza: 2200 };

// Celular em pé: 10×10 (números grandes). TV e telas deitadas: 20×5.
const emPe = matchMedia('(orientation: portrait)');
const colunasDaTela = () => (emPe.matches ? 10 : 20);
const tabuleiro = criarTabuleiro(document.getElementById('tabuleiro'), { colunas: colunasDaTela(), preencher: true });
emPe.addEventListener('change', () => tabuleiro.formatar(colunasDaTela()));
const ultimoEl = document.getElementById('ultimo');
const anterioresEl = document.getElementById('anteriores');
const destaque = document.getElementById('destaque');
const fundo = destaque.querySelector('.destaque-fundo');
const legenda = destaque.querySelector('.destaque-legenda');
const pedraVoando = document.getElementById('pedraVoando');
const numeroGigante = document.getElementById('numeroGigante');
const faixa = document.getElementById('faixa');
document.getElementById('sobretitulo').textContent = `Natal em família · ${new Date().getFullYear()}`;

let estado = null;            // último estado recebido { sorteados, rodada }
const fila = [];              // números esperando animação
const pendentes = new Set();  // números já sorteados mas ainda sem pedra (na fila ou animando)
let animando = false;
let limpando = null;          // promessa da animação de limpeza (nova rodada) em curso
let geracao = 0;              // muda a cada nova rodada para abortar animações em curso

const celebracao = criarCelebracao({ movimentoReduzido });
let vitoriaVista;             // id da última vitória já tratada (undefined até o 1º carregamento)

let naFaixa = null;           // números exibidos no topo (null até o 1º desenho)

// Anima o topo quando o último muda: a bola nova rola para dentro e as outras deslizam.
function animarUltimos(antes, agora) {
  if (movimentoReduzido || !antes || !agora.length || antes[0] === agora[0]) return;
  const curva = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
  const entrou = !antes.includes(agora[0]); // false = desfez ou desmarcou

  ultimoEl.animate(
    [{ transform: `scale(0.3) rotate(${entrou ? -220 : 220}deg)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: T.topo, easing: curva },
  );
  if (entrou) {
    ultimoEl.animate(
      [{ outlineOffset: '0.55vh', outlineColor: '#fff3cf' }, { outlineOffset: '2.2vh', outlineColor: 'transparent' }],
      { duration: T.topo, delay: T.topo / 2, easing: 'ease-out' },
    );
  }

  [...anterioresEl.children].forEach((li, i) => {
    if (li.classList.contains('vazio')) return;
    li.animate(
      [{ transform: `translateX(${entrou ? -100 : 100}%) scale(${entrou && i === 0 ? 1.5 : 1})`, opacity: 0 }, {}],
      { duration: T.topo * 0.7, delay: i * T.topo * 0.08, easing: curva, fill: 'backwards' },
    );
  });
}

function desenhar() {
  if (!estado || limpando) return; // durante a limpeza, o tabuleiro ainda mostra as pedras da rodada anterior
  tabuleiro.atualizar(estado.sorteados, pendentes);
  const visiveis = estado.sorteados.filter((n) => !pendentes.has(n));
  const recentes = ultimos(visiveis, 5);
  const [ultimo, ...anteriores] = recentes;
  ultimoEl.classList.toggle('vazio', ultimo === undefined);
  ultimoEl.firstElementChild.textContent = ultimo ?? '—';
  const vagas = Array.from({ length: 4 }, (_, i) => anteriores[i]);
  anterioresEl.innerHTML = vagas
    .map((n) => (n === undefined ? '<li class="vazio">·</li>' : `<li>${n}</li>`))
    .join('');
  animarUltimos(naFaixa, recentes);
  naFaixa = recentes;
}

// Aviso "Cartela em revisão": aparece enquanto algum celular manda batimentos (ver estado.js, manterRevisao).
const seloRevisao = document.getElementById('revisao');
const rastreio = criarRastreioRevisao();
let timerRevisao = null;
function atualizarRevisao(revisao) {
  clearTimeout(timerRevisao);
  const agora = Date.now();
  const resto = revisao === undefined ? rastreio.proximaChecagem(agora) : rastreio.atualizar(revisao, agora);
  seloRevisao.hidden = !rastreio.ativo(agora);
  if (resto !== null) timerRevisao = setTimeout(() => atualizarRevisao(undefined), resto + 50);
}

ouvir((novo) => {
  const anterior = estado;
  estado = novo;
  atualizarRevisao(novo.revisao);

  if (!anterior) { // 1º carregamento: sem animação (uma vitória antiga não toca de novo)
    vitoriaVista = novo.vitoria?.id ?? null;
    desenhar();
    document.body.dataset.ocioso = 'sim';
    return;
  }

  if (novo.rodada !== anterior.rodada) {
    fila.length = 0;
    pendentes.clear();
    abortarAnimacao();
    celebracao.esconder();
    vitoriaVista = novo.vitoria?.id ?? null;
    novaRodadaAnimada(anterior.sorteados);
    return;
  }

  if (novo.vitoria && novo.vitoria.id !== vitoriaVista) {
    vitoriaVista = novo.vitoria.id;
    celebracao.mostrar(novo.vitoria.nome, novo.vitoria.foto ?? null);
  } else if (!novo.vitoria) {
    vitoriaVista = null;
    celebracao.esconder();
  }

  const { adicionados, removidos } = diferenca(anterior.sorteados, novo.sorteados);
  for (const n of removidos) {
    pendentes.delete(n);
    const i = fila.indexOf(n);
    if (i >= 0) fila.splice(i, 1);
  }
  for (const n of adicionados) {
    pendentes.add(n);
    fila.push(n);
  }
  if (adicionados.length) delete document.body.dataset.ocioso;
  desenhar();
  processarFila();
});

async function processarFila() {
  if (animando) return;
  animando = true;
  while (fila.length) {
    if (limpando) await limpando;
    const n = fila.shift();
    if (!estado.sorteados.includes(n)) { pendentes.delete(n); continue; }
    const minha = geracao;
    await animarNumero(n);
    // Nova rodada durante a animação: o estado já foi limpo, não mexe em nada do número antigo.
    if (minha !== geracao) continue;
    pendentes.delete(n);
    desenhar();
    if (estado.sorteados.includes(n)) tabuleiro.destacar(n);
  }
  animando = false;
  document.body.dataset.ocioso = 'sim';
}

function abortarAnimacao() {
  geracao++;
  destaque.hidden = true;
  [pedraVoando, fundo, legenda, numeroGigante].forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
}

async function animarNumero(n) {
  const minha = geracao;
  const abortada = () => minha !== geracao;
  try {
    await animarNumeroEtapas(n, abortada);
  } catch {
    // animação cancelada (nova rodada): nada a fazer
  }
}

/** Espera `ms`, mas acorda cedo (a cada 100 ms) se a animação foi abortada por uma nova rodada. */
async function esperarAbortavel(ms, abortada) {
  for (let restante = ms; restante > 0 && !abortada(); restante -= 100) await esperar(Math.min(100, restante));
}

async function animarNumeroEtapas(n, abortada) {
  delete document.body.dataset.ocioso;
  numeroGigante.textContent = n;
  destaque.hidden = false;

  if (movimentoReduzido) {
    await esperarAbortavel(T.exibicao, abortada);
    if (!abortada()) destaque.hidden = true;
    return;
  }

  // 1) entrada: o número aparece gigante no centro
  const opcoes = { duration: T.entrada, fill: 'forwards', easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' };
  fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T.entrada, fill: 'forwards' });
  legenda.animate([{ opacity: 0, transform: 'translateY(-3vh)' }, { opacity: 1, transform: 'none' }], opcoes);
  numeroGigante.animate([{ opacity: 1 }], { duration: 1, fill: 'forwards' });
  await pedraVoando.animate(
    [{ transform: 'scale(0) rotate(-200deg)' }, { transform: 'scale(1) rotate(0deg)' }],
    opcoes,
  ).finished;

  // 2) exibição
  await esperarAbortavel(T.exibicao, abortada);
  if (abortada()) return;

  // 3) encolhe e voa até o furo
  const alvo = tabuleiro.posicaoDoFuro(n);
  const origem = pedraVoando.getBoundingClientRect();
  const dx = alvo.left + alvo.width / 2 - (origem.left + origem.width / 2);
  const dy = alvo.top + alvo.height / 2 - (origem.top + origem.height / 2);
  const escala = (alvo.width * 0.92) / origem.width;

  const voo = { duration: T.voo, fill: 'forwards', easing: 'cubic-bezier(0.55, 0, 0.35, 1)' };
  fundo.animate([{ opacity: 1 }, { opacity: 0 }], voo);
  legenda.animate([{ opacity: 1 }, { opacity: 0 }], { ...voo, duration: T.voo / 3 });
  numeroGigante.animate([{ opacity: 1 }, { opacity: 0 }], { ...voo, duration: T.voo / 2 });
  await pedraVoando.animate(
    [
      { transform: 'translate(0, 0) scale(1)' },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) scale(${Math.max(escala, 0.35)})`, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${escala})` },
    ],
    voo,
  ).finished;

  if (abortada()) return;
  destaque.hidden = true;
  [pedraVoando, fundo, legenda, numeroGigante].forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
}

// Nova rodada: as pedras saem do tabuleiro (onda) e só então aparece a faixa "Nova rodada".
async function novaRodadaAnimada(sorteadosAntigos) {
  tabuleiro.atualizar(sorteadosAntigos);
  const minha = ++limpezas;
  limpando = (async () => {
    if (!movimentoReduzido) await tabuleiro.varrer(T.limpeza);
  })();
  await limpando;
  if (minha !== limpezas) return; // outra nova rodada começou no meio
  limpando = null;
  desenhar();
  mostrarFaixa('Nova rodada');
}
let limpezas = 0;

async function mostrarFaixa(texto) {
  document.getElementById('faixaTexto').textContent = texto;
  faixa.hidden = false;
  if (!movimentoReduzido) {
    faixa.animate(
      [{ opacity: 0, transform: 'translate(-50%, -46%) scale(0.96)' }, { opacity: 1, transform: 'translate(-50%, -50%)' }],
      { duration: 450, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }
  await esperar(T.faixa);
  faixa.hidden = true;
}

// ---------- Neve ----------
function iniciarNeve() {
  if (movimentoReduzido) return;
  const canvas = document.getElementById('neve');
  const ctx = canvas.getContext('2d');
  let flocos = [];
  const redimensionar = () => {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    flocos = Array.from({ length: 45 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 0.6 + Math.random() * 1.6,
      v: 0.15 + Math.random() * 0.45,
      fase: Math.random() * Math.PI * 2,
    }));
  };
  redimensionar();
  addEventListener('resize', redimensionar);
  const quadro = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(241, 234, 216, 0.28)';
    for (const f of flocos) {
      f.y += f.v;
      f.fase += 0.01;
      f.x += Math.sin(f.fase) * 0.3;
      if (f.y > canvas.height + 5) { f.y = -5; f.x = Math.random() * canvas.width; }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(quadro);
  };
  requestAnimationFrame(quadro);
}

// ---------- Tela cheia e tela sempre ligada ----------
let travaTela = null;
async function manterTelaLigada() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') {
      travaTela = await navigator.wakeLock.request('screen');
    }
  } catch { /* navegador não suporta ou negou: segue sem */ }
}
// A trava é liberada quando a aba fica oculta; pede de novo ao voltar.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && (!travaTela || travaTela.released)) manterTelaLigada();
});
// iPhone não tem tela cheia para páginas: não mostra um botão que não faz nada.
if (!document.documentElement.requestFullscreen) document.getElementById('telaCheia').hidden = true;
document.getElementById('telaCheia').addEventListener('click', async () => {
  try { await document.documentElement.requestFullscreen(); } catch { /* ignora */ }
  manterTelaLigada();
});

// QR code: o celular de quem quiser abre a página de acompanhamento (só leitura).
const urlAcompanhar = urlDeAcompanhamento(location.href);
desenharQr(document.getElementById('qrCodigo'), urlAcompanhar);
document.getElementById('qrAcompanhe').title = urlAcompanhar;

// Clique (ou OK no controle) no QR amplia para a tela toda; outro clique, ou Esc, volta.
const qrGrande = document.getElementById('qrGrande');
desenharQr(document.getElementById('qrGrandeCodigo'), urlAcompanhar);
function ampliarQr(abrir) {
  qrGrande.hidden = !abrir;
  document.getElementById(abrir ? 'qrGrande' : 'qrAcompanhe').focus({ preventScroll: true });
}
document.getElementById('qrAcompanhe').addEventListener('click', () => ampliarQr(true));
qrGrande.addEventListener('click', () => ampliarQr(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !qrGrande.hidden) ampliarQr(false); });

iniciarNeve();
manterTelaLigada();
mostrarAvisoDeModo();
ligarIndicadorDeConexao(document.getElementById('conexao'));

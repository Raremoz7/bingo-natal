// Conferência de cartela: número impresso → resultado ao vivo (cheia, linha, coluna, diagonal) → anúncio na TV.
import { ouvir, manterRevisao, anunciarVitoria, encerrarVitoria, ouvirConvidados, fotoDoConvidado } from './estado.js';
import { analisarCartela, escolherFoto, limparNome } from './logica.js';
import { CARTELAS } from './cartelas.js';
import { mostrarAvisoDeModo, reduzirFoto } from './comum.js';

const $ = (id) => document.getElementById(id);
const TOTAL = Object.keys(CARTELAS).length;

let numeroCartela = null; // cartela em conferência
let ganhou = false;
let sorteados = [];
let escolhido = '';       // nome tocado na lista
let anunciado = false;    // já anunciou esta cartela na TV
let fotoNaHora = null;    // foto tirada na hora (só em memória; vai ao banco apenas no anúncio)
let posando = false;      // vitória anunciada, TV parada esperando o Continuar

// ---------- número da cartela ----------
$('formCartela').addEventListener('submit', (e) => {
  e.preventDefault();
  const campo = $('campoCartela');
  const n = /^\d+$/.test(campo.value.trim()) ? Number(campo.value) : 0;
  const msg = $('msgCartela');
  if (!CARTELAS[n]) {
    msg.textContent = `Digite o número da cartela, de 1 a ${TOTAL}`;
    msg.dataset.tipo = 'erro';
    numeroCartela = null;
    ganhou = false;
    $('resultado').hidden = true;
    $('formVitoria').hidden = true;
    return;
  }
  msg.textContent = '';
  if (n !== numeroCartela) limparAnuncio();
  numeroCartela = n;
  campo.value = '';
  campo.blur(); // fecha o teclado para mostrar o resultado
  desenharResultado();
});

// ---------- resultado (ao vivo) ----------
const GRUPOS = [['linha', 'Linha'], ['coluna', 'Coluna'], ['diagonal', 'Diagonal']];

function desenharResultado() {
  if (!numeroCartela) return;
  const numeros = CARTELAS[numeroCartela];
  const r = analisarCartela(numeros, sorteados);
  ganhou = r.ganhou;
  $('resultado').hidden = false;
  $('tituloCartela').textContent = `Cartela nº ${String(numeroCartela).padStart(2, '0')}`;

  const v = $('veredito');
  v.className = `veredito ${r.ganhou ? 'completa' : 'incompleta'}`;
  if (r.cheia) {
    v.innerHTML = '<strong>Cartela cheia!</strong><span>Todos os 25 números já saíram.</span>';
  } else if (r.ganhou) {
    v.innerHTML = `<strong>Bingo!</strong><span>${r.completas.map((f) => f.nome).join(' · ')}</span>`;
  } else {
    v.innerHTML = '<strong>Ainda não</strong><span>Nenhuma linha, coluna ou diagonal completa.</span>';
  }

  // Um resumo por forma de ganhar: completa, ou o que falta na que está mais perto.
  const linhas = [
    { rotulo: 'Cartela cheia', ok: r.cheia, texto: r.cheia ? 'completa' : `faltam ${r.falta.length}` },
    ...GRUPOS.map(([tipo, rotulo]) => {
      const faixas = r.faixas.filter((f) => f.tipo === tipo);
      const completas = faixas.filter((f) => !f.falta.length);
      if (completas.length) return { rotulo, ok: true, texto: completas.map((f) => f.nome).join(', ') };
      const perto = faixas.reduce((a, b) => (b.falta.length < a.falta.length ? b : a));
      return { rotulo, ok: false, texto: `${perto.falta.length > 1 ? 'faltam' : 'falta'} ${perto.falta.join(', ')}` };
    }),
  ];
  $('formas').innerHTML = linhas
    .map((l) => `<li class="${l.ok ? 'ok' : ''}"><b>${l.ok ? '✓' : '✕'} ${l.rotulo}</b><span>${l.texto}</span></li>`)
    .join('');

  const falta = new Set(r.falta);
  const premiadas = new Set(r.completas.flatMap((f) => f.casas));
  $('grade').innerHTML = numeros
    .map((n, i) => `<span class="${falta.has(n) ? 'falta' : 'saiu'}${premiadas.has(i) ? ' premiada' : ''}">${n}</span>`)
    .join('');

  $('formVitoria').hidden = !r.ganhou || posando;
  if (!r.ganhou) limparAnuncio();
}

// ---------- quem ganhou: lista clicável ----------
function nomeDoGanhador() {
  return limparNome($('campoNome').value) || escolhido;
}

function marcarEscolhido() {
  for (const b of $('listaPessoas').querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(b.dataset.nome === escolhido));
  }
  const nome = nomeDoGanhador();
  $('botaoAnunciar').parentElement.classList.toggle('escolheu', Boolean(nome));
  $('botaoAnunciar').textContent = nome ? `Anunciar ${nome} na TV` : 'Anunciar na TV';
}

function limparAnuncio() {
  anunciado = false;
  escolhido = '';
  $('campoNome').value = '';
  $('msgVitoria').textContent = '';
  limparFotoNaHora();
  marcarEscolhido();
}

$('campoNome').addEventListener('input', () => {
  escolhido = '';
  marcarEscolhido();
});

$('formVitoria').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('msgVitoria');
  const botao = $('botaoAnunciar');
  const nome = nomeDoGanhador();
  if (!nome) { msg.textContent = 'Toque no nome de quem ganhou (ou digite)'; msg.dataset.tipo = 'erro'; return; }
  if (anunciado && !confirm('Já anunciei esta vitória. Anunciar de novo?')) return;
  botao.disabled = true;
  msg.textContent = 'Enviando…';
  msg.dataset.tipo = 'info';
  try {
    const foto = escolherFoto(fotoNaHora, await fotoDoConvidado(nome));
    await anunciarVitoria(nome, foto);
    anunciado = true;
    msg.textContent = '';
    definirPosando(true);
  } catch (erro) {
    console.error(erro);
    msg.textContent = 'Não consegui enviar. Verifique a internet.';
    msg.dataset.tipo = 'erro';
  }
  botao.disabled = false;
});

// ---------- foto na hora e botão Continuar ----------
function limparFotoNaHora() {
  fotoNaHora = null;
  $('previaNaHora').hidden = true;
  $('tirarFotoRemover').hidden = true;
  $('rotuloNaHora').textContent = '📷 Tirar foto na hora';
}

function definirPosando(valor) {
  posando = valor;
  $('posando').hidden = !valor;
  $('formVitoria').hidden = valor || !ganhou;
  if (!valor) limparFotoNaHora();
}

$('arquivoNaHora').addEventListener('change', async (e) => {
  const arquivo = e.target.files?.[0];
  e.target.value = '';
  if (!arquivo) return;
  const msg = $('msgVitoria');
  try {
    fotoNaHora = await reduzirFoto(arquivo, 400);
    $('previaNaHora').src = fotoNaHora;
    $('previaNaHora').hidden = false;
    $('tirarFotoRemover').hidden = false;
    $('rotuloNaHora').textContent = '📷 Tirar outra';
    msg.textContent = '';
  } catch {
    msg.textContent = 'Não consegui abrir essa foto. Tente de novo.';
    msg.dataset.tipo = 'erro';
  }
});
$('tirarFotoRemover').addEventListener('click', limparFotoNaHora);

$('botaoContinuar').addEventListener('click', async () => {
  const msg = $('msgContinuar');
  const botao = $('botaoContinuar');
  botao.disabled = true;
  msg.textContent = 'Enviando…';
  msg.dataset.tipo = 'info';
  try {
    await encerrarVitoria();
    msg.textContent = '';
    definirPosando(false);
  } catch (erro) {
    console.error(erro);
    msg.textContent = 'Não consegui continuar. Verifique a internet.';
    msg.dataset.tipo = 'erro';
  }
  botao.disabled = false;
});

ouvir((estado) => {
  sorteados = estado.sorteados;
  // Nova rodada (ou outro aparelho apertou Continuar): a TV já fechou, então o aviso some.
  if (posando && !estado.vitoria) definirPosando(false);
  desenharResultado();
});

ouvirConvidados((lista) => {
  const ul = $('listaPessoas');
  ul.innerHTML = '';
  for (const c of lista) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.nome = c.nome;
    const img = document.createElement(c.foto ? 'img' : 'i');
    img.className = 'avatar';
    if (c.foto) { img.src = c.foto; img.alt = ''; } else img.textContent = c.nome[0];
    const nome = document.createElement('span');
    nome.textContent = c.nome;
    b.append(img, nome);
    b.addEventListener('click', () => {
      escolhido = c.nome;
      $('campoNome').value = '';
      $('msgVitoria').textContent = '';
      marcarEscolhido();
    });
    li.appendChild(b);
    ul.appendChild(li);
  }
  marcarEscolhido();
});

$('voltar').href = `controle.html${location.search}`;
mostrarAvisoDeModo();
manterRevisao(); // TV mostra "Cartela em revisão" enquanto esta página estiver aberta

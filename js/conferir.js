// Conferência de cartela: foto → OCR (Tesseract.js, no próprio aparelho) → revisão → resultado ao vivo.
import { ouvir, manterRevisao, anunciarVitoria, encerrarVitoria, ouvirConvidados, fotoDoConvidado } from './estado.js';
import { validarNumero, extrairNumeros, conferir, limiarOtsu, escolherFoto } from './logica.js';
import { mostrarAvisoDeModo, reduzirFoto } from './comum.js';

const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js';

const $ = (id) => document.getElementById(id);
const passos = {
  foto: $('passoFoto'), lendo: $('passoLendo'), revisao: $('passoRevisao'), resultado: $('passoResultado'),
};

let cartela = [];        // números da cartela (após revisão)
let sorteados = [];
let worker = null;
let anunciado = false;   // já anunciou esta cartela na TV
let fotoNaHora = null;   // foto tirada na hora (só em memória; vai ao banco apenas no anúncio)
let posando = false;     // vitória anunciada, TV parada esperando o Continuar
let urlFoto = null;      // foto atual, mostrada também na revisão

function trocarFoto(url) {
  if (urlFoto) URL.revokeObjectURL(urlFoto);
  urlFoto = url;
  $('previa').src = url || '';
  $('previaRevisao').src = url || '';
  $('previaRevisao').hidden = !url;
}

function mostrarPasso(nome) {
  for (const [k, el] of Object.entries(passos)) el.hidden = k !== nome;
  scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- Passo 1 ----------
$('arquivo').addEventListener('change', async (e) => {
  const arquivo = e.target.files?.[0];
  e.target.value = '';
  if (arquivo) await lerFoto(arquivo);
});
$('digitar').addEventListener('click', () => {
  cartela = [];
  trocarFoto(null);
  $('infoLidos').textContent = 'Digite os números da cartela, um por vez.';
  mostrarRevisao();
});

// ---------- Passo 2: OCR ----------
async function lerFoto(arquivo) {
  mostrarPasso('lendo');
  const url = URL.createObjectURL(arquivo);
  trocarFoto(url);
  $('progresso').value = 0;
  $('statusLeitura').textContent = 'Preparando leitor (na primeira vez baixa alguns MB)…';

  try {
    const imagem = await carregarImagem(url);
    const canvas = preprocessar(imagem);
    const w = await obterWorker();
    $('statusLeitura').textContent = 'Lendo números…';
    const { data } = await w.recognize(canvas);
    cartela = extrairNumeros(data.text);
    $('infoLidos').textContent = cartela.length
      ? `Li ${cartela.length} números. Uma cartela costuma ter 24 ou 25 — se faltar algum, adicione abaixo.`
      : 'Não consegui ler nenhum número nesta foto. Digite-os abaixo ou tente outra foto.';
    mostrarRevisao();
  } catch (erro) {
    console.error(erro);
    cartela = [];
    $('infoLidos').textContent = 'A leitura falhou (sem internet na primeira vez?). Digite os números abaixo.';
    mostrarRevisao();
  }
}

function carregarImagem(url) {
  return new Promise((ok, falha) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = falha;
    img.src = url;
  });
}

/**
 * Prepara a foto para o OCR: ajusta o tamanho para ~2000 px (amplia fotos pequenas),
 * converte para tons de cinza e binariza (preto e branco) com o limiar de Otsu.
 * Nos testes com a cartela de exemplo, a binarização foi o que mais melhorou a leitura.
 */
function preprocessar(img) {
  const ALVO = 2000;
  const escala = ALVO / Math.max(img.naturalWidth, img.naturalHeight);
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * escala);
  c.height = Math.round(img.naturalHeight * escala);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);

  const dados = ctx.getImageData(0, 0, c.width, c.height);
  const p = dados.data;
  const histograma = new Array(256).fill(0);
  for (let i = 0; i < p.length; i += 4) {
    const cinza = Math.round(0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]);
    p[i] = cinza;
    histograma[cinza]++;
  }
  const limiar = limiarOtsu(histograma);
  for (let i = 0; i < p.length; i += 4) {
    const v = p[i] > limiar ? 255 : 0;
    p[i] = p[i + 1] = p[i + 2] = v;
  }
  ctx.putImageData(dados, 0, 0);
  return c;
}

async function obterWorker() {
  if (worker) return worker;
  const { default: Tesseract } = await import(TESSERACT_URL);
  worker = await Tesseract.createWorker('eng', 1, {
    logger: (m) => {
      if (typeof m.progress === 'number') $('progresso').value = m.progress;
      if (m.status === 'recognizing text') $('statusLeitura').textContent = 'Lendo números…';
    },
  });
  // PSM 11 = "texto esparso": bom para números espalhados numa grade.
  await worker.setParameters({ tessedit_pageseg_mode: '11' });
  return worker;
}

// ---------- Passo 3: revisão ----------
function mostrarRevisao() {
  desenharFichasRevisao();
  $('msgRevisao').textContent = '';
  mostrarPasso('revisao');
}

function desenharFichasRevisao() {
  const ul = $('fichasRevisao');
  ul.innerHTML = '';
  cartela.forEach((n, i) => {
    const li = document.createElement('li');
    li.className = 'ficha';
    li.innerHTML = `<span role="button" tabindex="0" title="Corrigir">${n}</span><button type="button" aria-label="Remover ${n}">×</button>`;
    const ficha = li.querySelector('span');
    ficha.addEventListener('click', () => corrigir(i));
    ficha.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); corrigir(i); }
    });
    li.querySelector('button').addEventListener('click', () => {
      cartela.splice(i, 1);
      desenharFichasRevisao();
    });
    ul.appendChild(li);
  });
}

function corrigir(i) {
  const novo = prompt(`Corrigir o número ${cartela[i]} para:`, cartela[i]);
  if (novo === null) return;
  const r = validarNumero(novo);
  if (!r.ok) { avisarRevisao(r.erro); return; }
  if (cartela.includes(r.n) && cartela[i] !== r.n) { avisarRevisao(`O ${r.n} já está na lista`); return; }
  cartela[i] = r.n;
  desenharFichasRevisao();
}

function avisarRevisao(texto) {
  $('msgRevisao').textContent = texto;
  $('msgRevisao').dataset.tipo = 'erro';
}

$('formAdicionar').addEventListener('submit', (e) => {
  e.preventDefault();
  const campo = $('campoAdicionar');
  const r = validarNumero(campo.value);
  if (!r.ok) { avisarRevisao(r.erro); return; }
  if (cartela.includes(r.n)) { avisarRevisao(`O ${r.n} já está na lista`); return; }
  cartela.push(r.n);
  campo.value = '';
  campo.focus();
  $('msgRevisao').textContent = '';
  desenharFichasRevisao();
});

$('botaoConferir').addEventListener('click', () => {
  if (!cartela.length) { avisarRevisao('Adicione pelo menos um número'); return; }
  desenharResultado();
  mostrarPasso('resultado');
});

// ---------- Passo 4: resultado (ao vivo) ----------
function desenharResultado() {
  const r = conferir(cartela, sorteados);
  const v = $('veredito');
  v.className = `veredito ${r.completa ? 'completa' : 'incompleta'}`;
  v.innerHTML = r.completa
    ? `<strong>Cartela completa</strong><span>Todos os ${cartela.length} números já saíram.</span>`
    : `<strong>Falta${r.falta.length > 1 ? 'm' : ''} ${r.falta.length}</strong><span>${r.falta.join(' · ')}</span>`;
  const s = new Set(r.saiu);
  $('formVitoria').hidden = !r.completa || posando;
  if (!r.completa) { anunciado = false; limparFotoNaHora(); }
  $('fichasResultado').innerHTML = cartela
    .map((n) => `<li class="ficha ${s.has(n) ? 'saiu' : 'falta'}"><span>${n}</span></li>`)
    .join('');
}

$('formVitoria').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('msgVitoria');
  const botao = $('botaoAnunciar');
  if (!$('campoNome').value.trim()) { msg.textContent = 'Digite o nome de quem ganhou'; msg.dataset.tipo = 'erro'; return; }
  if (anunciado && !confirm('Já anunciei esta vitória. Anunciar de novo?')) return;
  botao.disabled = true;
  msg.textContent = 'Enviando…';
  msg.dataset.tipo = 'info';
  try {
    const foto = escolherFoto(fotoNaHora, await fotoDoConvidado($('campoNome').value));
    await anunciarVitoria($('campoNome').value, foto);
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
  $('formVitoria').hidden = valor || $('veredito').classList.contains('incompleta');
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

$('editar').addEventListener('click', mostrarRevisao);
$('outra').addEventListener('click', () => {
  cartela = [];
  anunciado = false;
  definirPosando(false);
  $('campoNome').value = '';
  $('msgVitoria').textContent = '';
  mostrarPasso('foto');
});

ouvir((estado) => {
  sorteados = estado.sorteados;
  // Nova rodada (ou outro aparelho apertou Continuar): a TV já fechou, então o aviso some.
  if (posando && !estado.vitoria) definirPosando(false);
  if (!passos.resultado.hidden) desenharResultado();
});

ouvirConvidados((lista) => {
  $('listaNomes').innerHTML = '';
  for (const c of lista) $('listaNomes').appendChild(new Option(c.nome));
});

$('voltar').href = `controle.html${location.search}`;
mostrarAvisoDeModo();
manterRevisao(); // TV mostra "Cartela em revisão" enquanto esta página estiver aberta

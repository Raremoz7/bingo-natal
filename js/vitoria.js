// Celebração de vitória na TV: nome em destaque, confete e uma musiquinha de Natal sintetizada
// (WebAudio, sem arquivos de áudio). Navegadores de TV bloqueiam som até haver uma interação,
// então o som é "liberado" na primeira tecla/clique e há um botão visível enquanto estiver bloqueado.

import { criarLoopMusica } from './loop.js';

// Jingle Bells (domínio público): [nota MIDI, duração em tempos]
const REFRAO = [
  [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2],
  [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
  [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
  [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2],
];
const FANFARRA = [[72, 0.5], [76, 0.5], [79, 0.5], [84, 1.5]];
const TEMPO = 0.3; // segundos por tempo
const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

export function criarCelebracao({ movimentoReduzido = false } = {}) {
  const el = document.getElementById('vitoria');
  const nomeEl = document.getElementById('vitoriaNome');
  const fotoEl = document.getElementById('vitoriaFoto');
  const avisoSom = document.getElementById('vitoriaSom');
  const botaoSom = document.getElementById('ativarSom');
  const canvas = document.getElementById('confete');
  let ctx = null;          // AudioContext (criado na primeira interação)
  let saida = null;        // ganho mestre da música em curso
  let quadro = 0;

  const somLiberado = () => ctx?.state === 'running';
  const atualizarAvisos = () => {
    botaoSom.hidden = somLiberado();
    avisoSom.hidden = somLiberado();
  };

  async function liberarSom() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      ctx ??= new Ctx();
      if (ctx.state !== 'running') await ctx.resume();
    } catch { /* sem áudio neste navegador: a animação segue sem som */ }
    atualizarAvisos();
    if (somLiberado() && !el.hidden && !loop.tocando) tocarMusica();
  }
  // Qualquer interação (clique, toque ou tecla do controle da TV) libera o som.
  for (const tipo of ['pointerdown', 'keydown', 'touchstart', 'click']) {
    addEventListener(tipo, () => { if (!somLiberado()) liberarSom(); }, { passive: true });
  }
  botaoSom.addEventListener('click', liberarSom);

  function nota(midi, inicio, duracao, volume, tipo = 'triangle') {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const fim = inicio + Math.max(duracao, 0.1);
    o.type = tipo;
    o.frequency.value = freq(midi);
    g.gain.setValueAtTime(0.0001, inicio);
    g.gain.exponentialRampToValueAtTime(volume, inicio + 0.015);
    g.gain.exponentialRampToValueAtTime(volume * 0.5, inicio + (fim - inicio) * 0.75); // segura o corpo da nota
    g.gain.exponentialRampToValueAtTime(0.0001, fim);
    o.connect(g).connect(saida);
    o.start(inicio);
    o.stop(inicio + duracao + 0.05);
  }

  function tocarSequencia(seq, inicio, { volume = 0.7, oitava = 0 } = {}) {
    let t = inicio;
    for (const [midi, tempos] of seq) {
      const d = tempos * TEMPO;
      nota(midi + oitava, t, d * 0.95, volume);
      nota(midi - 12 + oitava, t, d * 0.9, volume * 0.45); // oitava de baixo: dá corpo no alto-falante da TV
      nota(midi + 12 + oitava, t, d * 0.6, volume * 0.35, 'sine'); // brilho de sino
      t += d;
    }
    return t;
  }

  // Fanfarra só na primeira volta; depois o refrão repete até esconder() (ou nova mostrar()).
  const loop = criarLoopMusica({
    agora: () => ctx.currentTime,
    agendarCiclo(inicio, primeiro) {
      let t = inicio;
      if (primeiro) t = tocarSequencia(FANFARRA, t, { volume: 0.8 }) + 0.2;
      return tocarSequencia(REFRAO, t) + 0.8; // pausa curta entre voltas
    },
  });

  function tocarMusica() {
    if (!somLiberado()) { el.dataset.musica = 'parada'; return; }
    pararMusica();
    saida = ctx.createGain();
    saida.gain.value = 1;
    // Compressor: deixa a música bem mais alta sem estourar os picos.
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 6;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.2;
    saida.connect(compressor).connect(ctx.destination);
    loop.iniciar();
    el.dataset.musica = 'tocando';
  }

  function pararMusica() {
    loop.parar();
    el.dataset.musica = 'parada';
    if (saida && ctx) {
      saida.gain.cancelScheduledValues(ctx.currentTime);
      saida.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      saida = null;
    }
  }

  // ---------- confete ----------
  function confete() {
    if (movimentoReduzido) return;
    const c = canvas.getContext('2d');
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    const cores = ['#e0485c', '#c9a85c', '#f1ead8', '#3fae7a', '#e9d39a'];
    const pecas = Array.from({ length: 160 }, () => ({
      x: Math.random() * canvas.width,
      y: -Math.random() * canvas.height,
      w: 8 + Math.random() * 10,
      h: 5 + Math.random() * 8,
      v: 2 + Math.random() * 4,
      giro: Math.random() * Math.PI,
      vg: (Math.random() - 0.5) * 0.2,
      fase: Math.random() * Math.PI * 2,
      cor: cores[Math.floor(Math.random() * cores.length)],
    }));
    const passo = () => {
      c.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pecas) {
        p.y += p.v;
        p.fase += 0.03;
        p.x += Math.sin(p.fase) * 1.4;
        p.giro += p.vg;
        if (p.y > canvas.height + 20) { p.y = -20; p.x = Math.random() * canvas.width; }
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.giro);
        c.fillStyle = p.cor;
        c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        c.restore();
      }
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
  }

  // ---------- abrir / fechar ----------
  function mostrar(nome, foto = null) {
    nomeEl.textContent = nome;
    fotoEl.hidden = !foto;
    if (foto) fotoEl.src = foto;
    // Ajusta o tamanho para o nome caber na largura da tela.
    el.classList.toggle('com-foto', Boolean(foto));
    const letras = Math.max(nome.length, 8);
    nomeEl.style.fontSize = matchMedia('(orientation: portrait)').matches
      ? `${Math.min(foto ? 15 : 19, 170 / letras)}vw` // em pé, quem limita é a largura
      : `${Math.min(foto ? 11 : 16, 280 / letras)}vh`;
    el.hidden = false;
    atualizarAvisos();
    cancelAnimationFrame(quadro);
    confete();
    if (!movimentoReduzido) {
      nomeEl.animate(
        [{ transform: 'scale(0.2) rotate(-6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 700, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
      );
    }
    tocarMusica();
  }

  function esconder() {
    cancelAnimationFrame(quadro);
    pararMusica();
    el.hidden = true;
  }

  // A TV não fecha sozinha nem por clique: só o botão Continuar do celular (ou Nova rodada) encerra.

  atualizarAvisos();
  return { mostrar, esconder, liberarSom };
}

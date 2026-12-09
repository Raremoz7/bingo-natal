// Celebração de vitória na TV: nome em destaque, confete e uma musiquinha de Natal sintetizada
// (WebAudio, sem arquivos de áudio). Navegadores de TV bloqueiam som até haver uma interação,
// então o som é "liberado" na primeira tecla/clique e há um botão visível enquanto estiver bloqueado.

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

export function criarCelebracao({ movimentoReduzido = false, rapido = false } = {}) {
  const el = document.getElementById('vitoria');
  const nomeEl = document.getElementById('vitoriaNome');
  const fotoEl = document.getElementById('vitoriaFoto');
  const avisoSom = document.getElementById('vitoriaSom');
  const botaoSom = document.getElementById('ativarSom');
  const canvas = document.getElementById('confete');
  let ctx = null;          // AudioContext (criado na primeira interação)
  let saida = null;        // ganho mestre da música em curso
  let fimMusica = null;    // temporizador que repete o refrão
  let fecharEm = null;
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
  }
  // Qualquer interação (clique, toque ou tecla do controle da TV) libera o som.
  for (const tipo of ['pointerdown', 'keydown', 'touchstart', 'click']) {
    addEventListener(tipo, () => { if (!somLiberado()) liberarSom(); }, { passive: true });
  }
  botaoSom.addEventListener('click', liberarSom);

  function nota(midi, inicio, duracao, volume, tipo = 'triangle') {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipo;
    o.frequency.value = freq(midi);
    g.gain.setValueAtTime(0.0001, inicio);
    g.gain.exponentialRampToValueAtTime(volume, inicio + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, inicio + Math.max(duracao, 0.1));
    o.connect(g).connect(saida);
    o.start(inicio);
    o.stop(inicio + duracao + 0.05);
  }

  function tocarSequencia(seq, inicio, { volume = 0.22, oitava = 0 } = {}) {
    let t = inicio;
    for (const [midi, tempos] of seq) {
      const d = tempos * TEMPO;
      nota(midi + oitava, t, d * 0.95, volume);
      nota(midi + 12 + oitava, t, d * 0.6, volume * 0.35, 'sine'); // brilho de sino
      t += d;
    }
    return t;
  }

  function tocarMusica() {
    if (!somLiberado()) return;
    pararMusica();
    saida = ctx.createGain();
    saida.gain.value = 0.8;
    saida.connect(ctx.destination);
    const inicio = ctx.currentTime + 0.05;
    let t = tocarSequencia(FANFARRA, inicio, { volume: 0.3 });
    t = tocarSequencia(REFRAO, t + 0.2);
    // repete o refrão enquanto a celebração estiver aberta
    const proxima = (t - ctx.currentTime) * 1000;
    fimMusica = setTimeout(() => { if (!el.hidden) tocarMusica(); }, proxima);
  }

  function pararMusica() {
    clearTimeout(fimMusica);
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
    nomeEl.style.fontSize = `${Math.min(foto ? 11 : 16, 280 / Math.max(nome.length, 8))}vh`;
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
    clearTimeout(fecharEm);
    fecharEm = setTimeout(esconder, rapido ? 1500 : 22000);
  }

  function esconder() {
    clearTimeout(fecharEm);
    cancelAnimationFrame(quadro);
    pararMusica();
    el.hidden = true;
  }

  // Fecha com clique, Enter, Espaço ou Esc (controle remoto da TV).
  el.addEventListener('click', esconder);
  addEventListener('keydown', (e) => {
    if (!el.hidden && ['Enter', ' ', 'Escape'].includes(e.key)) esconder();
  });

  atualizarAvisos();
  return { mostrar, esconder, liberarSom };
}

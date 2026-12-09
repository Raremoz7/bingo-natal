// Controla a música de vitória em loop: agenda um ciclo por vez e, perto do fim dele, agenda o
// próximo. Iniciar de novo cancela o anterior (nunca há dois loops ao mesmo tempo) e parar
// cancela o timer. Sem dependência de DOM nem de WebAudio: o relógio e os timers são injetados.
export function criarLoopMusica({ agendarCiclo, agora, setTimer = setTimeout, limparTimer = clearTimeout, antecedencia = 0.5 }) {
  let timer = null;
  let geracao = 0;
  let tocando = false;

  function parar() {
    geracao++;
    tocando = false;
    if (timer !== null) limparTimer(timer);
    timer = null;
  }

  // agendarCiclo(inicio, primeiro) agenda as notas e devolve o instante (relógio de áudio) em que acabam.
  function iniciar() {
    parar();
    tocando = true;
    const minha = geracao;
    const proximo = (inicio, primeiro) => {
      const fim = agendarCiclo(inicio, primeiro);
      const espera = Math.max(0, (fim - agora() - antecedencia) * 1000);
      timer = setTimer(() => {
        if (geracao !== minha) return;
        proximo(fim, false);
      }, espera);
    };
    proximo(agora() + 0.05, true);
  }

  return { iniciar, parar, get tocando() { return tocando; } };
}

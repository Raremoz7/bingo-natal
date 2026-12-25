// Teste de ponta a ponta (modo local): TV e controle no mesmo navegador.
// Requer o servidor: `npm run serve` (porta 8080). Rodar: `npm run test:e2e`.
// Capturas de tela vão para ./capturas/.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium, devices } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:8080';
const Q = '?modo=local&rapido=1';
let navegador, contexto, tv, ctl;
const erros = [];

const sorteadosNaTv = () =>
  tv.$$eval('.casa.sorteado', (els) => els.map((e) => Number(e.dataset.n)).sort((a, b) => a - b));
const ultimosNaTv = () =>
  tv.evaluate(() => [
    ...[document.querySelector('#ultimo:not(.vazio) span')].filter(Boolean),
    ...document.querySelectorAll('#anteriores li:not(.vazio)'),
  ].map((e) => Number(e.textContent)));
const esperarTvOciosa = () => tv.waitForFunction(() => document.body.dataset.ocioso === 'sim', null, { timeout: 10000 });

async function marcarPeloCampo(n) {
  await ctl.fill('#campoNumero', String(n));
  await ctl.click('#formMarcar button[type=submit]');
  await ctl.waitForTimeout(50);
}

before(async () => {
  fs.mkdirSync('capturas', { recursive: true });
  navegador = await chromium.launch();
  contexto = await navegador.newContext({ viewport: { width: 1920, height: 1080 } });
  tv = await contexto.newPage();
  ctl = await contexto.newPage();
  for (const [nome, p] of [['tv', tv], ['controle', ctl]]) {
    p.on('pageerror', (e) => erros.push(`${nome}: ${e.message}`));
    p.on('dialog', (d) => d.accept());
  }
  await ctl.setViewportSize({ width: 390, height: 844 });
  await ctl.goto(`${BASE}/controle.html${Q}`);
  await ctl.evaluate(() => localStorage.clear());
  await ctl.reload();
  await tv.goto(`${BASE}/index.html${Q}`);
});

after(async () => {
  await navegador?.close();
});

test('marcar pelo campo põe a pedra na TV (com animação)', async () => {
  await marcarPeloCampo(47);
  await tv.waitForSelector('#destaque:not([hidden])', { timeout: 3000 });
  assert.equal(await tv.textContent('#numeroGigante'), '47');
  await esperarTvOciosa();
  assert.deepEqual(await sorteadosNaTv(), [47]);
  assert.deepEqual(await ultimosNaTv(), [47]);
});

test('número repetido avisa "já saiu"', async () => {
  await marcarPeloCampo(47);
  assert.match(await ctl.textContent('#mensagem'), /já saiu/);
});

test('número inválido não grava', async () => {
  for (const v of ['0', '101', 'abc']) {
    await ctl.fill('#campoNumero', v);
    await ctl.click('#formMarcar button[type=submit]');
    assert.match(await ctl.textContent('#mensagem'), /1 a 100/);
  }
  assert.equal(await ctl.textContent('#contagem'), '1');
});

test('vários números seguidos entram na fila e todos animam', async () => {
  await ctl.click('.casa[data-n="12"]');
  await ctl.click('.casa[data-n="88"]');
  await ctl.click('.casa[data-n="100"]');
  await tv.waitForTimeout(100);
  await esperarTvOciosa();
  assert.deepEqual(await sorteadosNaTv(), [12, 47, 88, 100]);
  assert.deepEqual(await ultimosNaTv(), [100, 88, 12, 47]);
});

test('tocar num número marcado desmarca (após confirmar)', async () => {
  await ctl.click('.casa[data-n="88"]');
  await tv.waitForTimeout(200);
  assert.deepEqual(await sorteadosNaTv(), [12, 47, 100]);
});

test('desfazer último remove o mais recente', async () => {
  await ctl.click('#desfazer');
  await tv.waitForTimeout(200);
  assert.deepEqual(await sorteadosNaTv(), [12, 47]);
});

test('recarregar a TV mantém o estado e não reanima', async () => {
  await tv.reload();
  await tv.waitForSelector('.casa.sorteado');
  assert.equal(await tv.isHidden('#destaque'), true);
  assert.deepEqual(await sorteadosNaTv(), [12, 47]);
});

test('capturas de tela', async () => {
  for (const n of [5, 63, 1, 99, 34, 71]) await marcarPeloCampo(n);
  await esperarTvOciosa();
  await tv.screenshot({ path: 'capturas/tv.png' });
  await ctl.screenshot({ path: 'capturas/controle.png', fullPage: true });
});

test('nova rodada limpa tudo', async () => {
  await ctl.click('#novaRodada');
  await tv.waitForSelector('#faixa:not([hidden])', { timeout: 3000 });
  await tv.waitForTimeout(300);
  assert.deepEqual(await sorteadosNaTv(), []);
  assert.equal(await ctl.textContent('#contagem'), '0');
});

// Cartela nº 01: linha 2 = 68 81 93 64 61; primeira linha = 10 57 27 97 71.
async function conferirCartela(p, n) {
  await p.fill('#campoCartela', String(n));
  await p.click('#formCartela button[type=submit]');
}

test('conferir pelo número da cartela, ao vivo: linha completa libera o anúncio', async () => {
  for (const n of [68, 81, 93, 64]) await marcarPeloCampo(n);
  const c = await contexto.newPage();
  c.on('pageerror', (e) => erros.push(`conferir: ${e.message}`));
  await c.setViewportSize({ width: 390, height: 844 });
  await c.goto(`${BASE}/conferir.html${Q}`);
  await conferirCartela(c, 99);
  assert.match(await c.textContent('#msgCartela'), /1 a 54/);
  assert.equal(await c.isHidden('#resultado'), true);
  await conferirCartela(c, 1);
  assert.match(await c.textContent('#veredito'), /Ainda não/);
  assert.match(await c.textContent('#formas'), /Linha\s*falta 61/);
  assert.equal(await c.locator('#grade span').count(), 25);
  assert.equal(await c.isHidden('#formVitoria'), true);
  await marcarPeloCampo(61); // resultado atualiza ao vivo
  await c.waitForFunction(() => document.querySelector('#veredito').textContent.includes('Bingo'));
  assert.match(await c.textContent('#veredito'), /Linha 2/);
  assert.equal(await c.locator('#grade span.premiada').count(), 5);
  assert.equal(await c.isVisible('#formVitoria'), true);
  await c.screenshot({ path: 'capturas/conferir.png', fullPage: true });
  await c.close();
});

test('cartela cheia é reconhecida', async () => {
  await ctl.click('#novaRodada');
  const c = await contexto.newPage();
  await c.goto(`${BASE}/conferir.html${Q}`);
  await c.evaluate(async () => {
    const { marcar } = await import('/js/estado.js');
    const { CARTELAS } = await import('/js/cartelas.js');
    for (const n of CARTELAS[54]) await marcar(n);
  });
  await conferirCartela(c, 54);
  assert.match(await c.textContent('#veredito'), /Cartela cheia/);
  await c.close();
});

test('quem ganhou: toca no nome da lista e a TV comemora; Continuar encerra', async () => {
  await ctl.click('#novaRodada');
  await tv.waitForTimeout(400);
  for (const n of [10, 57, 27, 97, 71]) await marcarPeloCampo(n);
  const c = await contexto.newPage();
  c.on('pageerror', (e) => erros.push(`conferir2: ${e.message}`));
  c.on('dialog', (d) => d.accept());
  await c.setViewportSize({ width: 390, height: 844 });
  await c.goto(`${BASE}/conferir.html${Q}`);
  await c.evaluate(async () => {
    const { salvarConvidado } = await import('/js/estado.js');
    for (const nome of ['Tia Maria', 'Babi', 'Rafa']) await salvarConvidado(nome);
  });
  await conferirCartela(c, 1);
  await c.click('#botaoAnunciar'); // sem nome: não anuncia
  assert.match(await c.textContent('#msgVitoria'), /nome/i);
  await c.click('#listaPessoas button[data-nome="Tia Maria"]');
  assert.equal(await c.textContent('#botaoAnunciar'), 'Anunciar Tia Maria na TV');
  await c.screenshot({ path: 'capturas/quem-ganhou.png' });
  await c.click('#botaoAnunciar');
  await tv.waitForSelector('#vitoria:not([hidden])', { timeout: 3000 });
  assert.equal(await tv.textContent('#vitoriaNome'), 'Tia Maria');
  await tv.screenshot({ path: 'capturas/vitoria.png' });
  // a TV fica parada (não fecha sozinha) até alguém apertar Continuar no celular
  await tv.waitForTimeout(2500);
  assert.equal(await tv.isVisible('#vitoria'), true);
  assert.equal(await c.isVisible('#posando'), true);
  assert.equal(await c.isVisible('#formVitoria'), false);
  await c.click('#botaoContinuar');
  await tv.waitForSelector('#vitoria[hidden]', { state: 'attached', timeout: 3000 });
  assert.equal(await c.isVisible('#posando'), false);
  // recarregar a TV não repete a comemoração
  await tv.reload();
  await tv.waitForTimeout(300);
  assert.equal(await tv.isHidden('#vitoria'), true);
  await c.evaluate(() => localStorage.removeItem('bingo-natal:convidados'));
  await c.close();
});

test('clicar no QR da TV ocupa a tela inteira; clicar de novo volta', async () => {
  for (const [w, h] of [[1920, 1080], [960, 540]]) {
    await tv.setViewportSize({ width: w, height: h });
    assert.equal(await tv.isHidden('#qrGrande'), true);
    await tv.click('#qrAcompanhe');
    const r = await tv.locator('#qrGrandeCodigo').boundingBox();
    assert.ok(r.height >= h * 0.8 && r.y >= 0 && r.y + r.height <= h, `QR ampliado fora de medida em ${w}x${h}`);
    await tv.screenshot({ path: `capturas/qr-grande-${w}.png` });
    await tv.click('#qrGrandeCodigo');
    assert.equal(await tv.isHidden('#qrGrande'), true);
    assert.equal(await tv.isVisible('#qrAcompanhe'), true);
  }
  await tv.keyboard.press('Enter'); // foco voltou ao QR pequeno: OK no controle da TV reabre
  assert.equal(await tv.isVisible('#qrGrande'), true);
  await tv.keyboard.press('Escape');
  assert.equal(await tv.isHidden('#qrGrande'), true);
  await tv.setViewportSize({ width: 1920, height: 1080 });
});

test('música de vitória toca em loop e para ao fechar, nova rodada e recarregar', async () => {
  const c = await contexto.newPage();
  await c.goto(`${BASE}/conferir.html${Q}`);
  const anunciar = (nome) => c.evaluate(async (n) => {
    const m = await import('/js/estado.js');
    await m.anunciarVitoria(n);
  }, nome);
  const musica = () => tv.getAttribute('#vitoria', 'data-musica');
  await tv.click('body'); // libera o som (regra de autoplay)
  await anunciar('Loop 1');
  await tv.waitForSelector('#vitoria:not([hidden])', { timeout: 3000 });
  assert.equal(await musica(), 'tocando');
  await anunciar('Loop 2'); // reanunciada: continua um loop só
  await tv.waitForTimeout(300);
  assert.equal(await musica(), 'tocando');
  await c.evaluate(async () => (await import('/js/estado.js')).encerrarVitoria()); // Continuar
  await tv.waitForSelector('#vitoria[hidden]', { state: 'attached', timeout: 3000 });
  assert.equal(await musica(), 'parada');
  await anunciar('Loop 3');
  await tv.waitForSelector('#vitoria:not([hidden])', { timeout: 3000 });
  assert.equal(await musica(), 'tocando');
  await ctl.click('#novaRodada'); // nova rodada
  await tv.waitForSelector('#vitoria[hidden]', { state: 'attached', timeout: 3000 });
  assert.equal(await musica(), 'parada');
  await tv.reload(); // recarregar sem vitória ativa: sem música
  await tv.waitForTimeout(300);
  assert.notEqual(await musica(), 'tocando');
  await c.close();
});

test('nova rodada fecha a comemoração aberta', async () => {
  const c = await contexto.newPage();
  await c.goto(`${BASE}/conferir.html${Q}`);
  await c.evaluate(async () => {
    const m = await import('/js/estado.js');
    await m.anunciarVitoria('Zé');
  });
  await tv.waitForSelector('#vitoria:not([hidden])', { timeout: 3000 });
  await ctl.click('#novaRodada');
  await tv.waitForSelector('#vitoria[hidden]', { state: 'attached', timeout: 3000 });
  await c.close();
});

test('"reduzir movimento": nova rodada não trava a fila de números', async () => {
  const ctx2 = await navegador.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' });
  const t = await ctx2.newPage();
  const k = await ctx2.newPage();
  k.on('dialog', (d) => d.accept());
  t.on('pageerror', (e) => erros.push(`tv-reduzida: ${e.message}`));
  await t.goto(`${BASE}/index.html?modo=local`); // sem ?rapido: tempos reais
  await k.goto(`${BASE}/controle.html?modo=local`);
  await k.evaluate(() => localStorage.clear());
  await k.reload();
  await k.click('.casa[data-n="10"]');
  await t.waitForSelector('#destaque:not([hidden])', { timeout: 3000 });
  await k.click('#novaRodada');
  await k.click('.casa[data-n="10"]'); // mesmo número na rodada nova
  const t0 = Date.now();
  await t.waitForFunction(() => document.body.dataset.ocioso === 'sim' && document.querySelector('.casa[data-n="10"].sorteado'), null, { timeout: 12000 });
  await t.waitForTimeout(100);
  assert.equal(await t.$$eval('.casa.sorteado', (e) => e.length), 1);
  await ctx2.close();
});

test('controle mostra "Salvando…" ao gravar e confirma depois', async () => {
  const texto = await ctl.evaluate(async () => {
    const m = document.getElementById('mensagem');
    document.getElementById('campoNumero').value = '77';
    document.getElementById('formMarcar').requestSubmit();
    return m.textContent;
  });
  assert.match(texto, /Salvando|marcado/);
  await ctl.waitForFunction(() => /77 marcado/.test(document.getElementById('mensagem').textContent), null, { timeout: 3000 });
});

test('convidado com foto cadastrada aparece na TV; sem cadastro, só o nome', async () => {
  const c = await contexto.newPage();
  c.on('pageerror', (e) => erros.push(`convidados: ${e.message}`));
  c.on('dialog', (d) => d.accept());
  await c.setViewportSize({ width: 390, height: 844 });
  await c.goto(`${BASE}/convidados.html${Q}`);
  await c.evaluate(() => localStorage.removeItem('bingo-natal:convidados'));
  await c.reload();
  // PNG 2x2 gerado no navegador vira JPEG reduzido pelo cadastro
  const png = await c.evaluate(() => {
    const k = document.createElement('canvas'); k.width = k.height = 4;
    const x = k.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 4, 4);
    return k.toDataURL('image/png').split(',')[1];
  });
  await c.setInputFiles('#arquivoConvidado', { name: 'f.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await c.waitForSelector('#previaConvidado:not([hidden])');
  await c.fill('#campoNomeConvidado', 'Vovó Ana');
  await c.click('#formConvidado button[type=submit]');
  await c.waitForSelector('#listaConvidados li');
  assert.match(await c.textContent('#listaConvidados'), /Vovó Ana/);

  const anunciar = async (nome) => {
    await ctl.click('#novaRodada');
    await tv.waitForTimeout(300);
    await c.evaluate(async (n) => {
      const m = await import('/js/estado.js');
      await m.anunciarVitoria(n, await m.fotoDoConvidado(n));
    }, nome);
    await tv.waitForSelector('#vitoria:not([hidden])', { timeout: 3000 });
  };
  await anunciar('vovo ana'); // acento e caixa não atrapalham
  assert.equal(await tv.isVisible('#vitoriaFoto'), true);
  await tv.screenshot({ path: 'capturas/vitoria-foto.png' });
  await anunciar('Fulano');
  assert.equal(await tv.isVisible('#vitoriaFoto'), false);
  await c.close();
});

test('foto tirada na hora vai para a TV e é apagada ao continuar', async () => {
  const c = await contexto.newPage();
  c.on('pageerror', (e) => erros.push(`foto-na-hora: ${e.message}`));
  c.on('dialog', (d) => d.accept());
  await c.setViewportSize({ width: 390, height: 844 });
  await c.goto(`${BASE}/conferir.html${Q}`);
  await ctl.click('#novaRodada');
  await tv.waitForTimeout(300);
    await c.evaluate(async () => { const m = await import('/js/estado.js'); for (const n of [10, 57, 27, 97, 71]) await m.marcar(n); });
  await conferirCartela(c, 1);
  const png = await c.evaluate(() => {
    const k = document.createElement('canvas'); k.width = k.height = 8;
    const x = k.getContext('2d'); x.fillStyle = '#36c'; x.fillRect(0, 0, 8, 8);
    return k.toDataURL('image/png').split(',')[1];
  });
  await c.setInputFiles('#arquivoNaHora', { name: 'selfie.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await c.waitForSelector('#previaNaHora:not([hidden])');
  await c.fill('#campoNome', 'Tio Beto');
  await c.click('#botaoAnunciar');
  await tv.waitForSelector('#vitoria:not([hidden])', { timeout: 3000 });
  assert.equal(await tv.isVisible('#vitoriaFoto'), true);
  assert.match(await tv.getAttribute('#vitoriaFoto', 'src'), /^data:image\/jpeg;base64,/);
  const guardado = () => c.evaluate(() => JSON.parse(localStorage.getItem('bingo-natal:jogo')).vitoria);
  assert.ok((await guardado()).foto);
  await tv.screenshot({ path: 'capturas/vitoria-foto-na-hora.png' });
  await c.click('#botaoContinuar');
  await tv.waitForSelector('#vitoria[hidden]', { state: 'attached', timeout: 3000 });
  assert.equal(await guardado(), null); // foto apagada do banco
  assert.equal(await c.evaluate(() => JSON.parse(localStorage.getItem('bingo-natal:convidados') || '{}')['x'] ?? null), null);
  await c.close();
});

test('TV mostra "Cartela em revisão" sem tampar o tabuleiro e some ao sair', async () => {
  assert.equal(await tv.isHidden('#revisao'), true);
  const c = await contexto.newPage();
  c.on('pageerror', (e) => erros.push(`conferir3: ${e.message}`));
  await c.goto(`${BASE}/conferir.html${Q}`);
  await tv.waitForSelector('#revisao:not([hidden])', { timeout: 3000 });
  assert.match(await tv.textContent('#revisao'), /Cartela em revisão/);
  // vermelho forte com texto branco
  const cores = await tv.evaluate(() => {
    const cs = getComputedStyle(document.getElementById('revisao'));
    return { fundo: cs.backgroundColor, texto: cs.color };
  });
  assert.equal(cores.fundo, 'rgb(217, 4, 41)');
  assert.equal(cores.texto, 'rgb(255, 255, 255)');
  // não sobrepõe o tabuleiro
  const { selo, tab } = await tv.evaluate(() => ({
    selo: document.getElementById('revisao').getBoundingClientRect().bottom,
    tab: document.getElementById('tabuleiro').getBoundingClientRect().top,
  }));
  assert.ok(selo <= tab, `selo (${selo}) invade o tabuleiro (${tab})`);
  await tv.screenshot({ path: 'capturas/revisao.png' });
  await c.close(); // pagehide remove o aviso
  await tv.waitForSelector('#revisao[hidden]', { state: 'attached', timeout: 3000 });
});

test('TV mostra o QR do acompanhamento sem invadir o tabuleiro nem o selo de revisão', async () => {
  const URL_ESPERADA = 'https://raremoz7.github.io/bingo-natal/assistir.html';
  assert.equal(await tv.getAttribute('#qrAcompanhe', 'title'), URL_ESPERADA);
  assert.equal(await tv.locator('#qrCodigo svg').count(), 1);
  const caixa = (p, sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
  const tabuleiro = await caixa(tv, '#tabuleiro');
  const qr = await caixa(tv, '#qrAcompanhe');
  assert.ok(qr.b <= tabuleiro.t, 'QR invade o tabuleiro');
  assert.ok(qr.r - qr.l >= 100, 'QR pequeno demais para ler da sala');
  // com o selo vermelho visível, nada se sobrepõe
  const c = await contexto.newPage();
  await c.setViewportSize({ width: 390, height: 844 });
  await c.goto(`${BASE}/conferir.html${Q}`);
  await tv.waitForSelector('#revisao:not([hidden])', { timeout: 3000 });
  const selo = await caixa(tv, '#revisao');
  const ultimos = await caixa(tv, '.ultimos-area');
  assert.ok(selo.l >= qr.r, `selo (${selo.l}) sobre o QR (${qr.r})`);
  assert.ok(selo.r <= ultimos.l, `selo (${selo.r}) sobre os últimos (${ultimos.l})`);
  await c.close();
  await tv.waitForSelector('#revisao[hidden]', { state: 'attached', timeout: 3000 });
});

test('QR da TV decodifica para a página de acompanhamento (se jsqr/pngjs estiverem instalados)', async (t) => {
  let jsQR, PNG;
  try { jsQR = require('jsqr'); ({ PNG } = require('pngjs')); } catch { return t.skip('jsqr/pngjs não instalados'); }
  const png = PNG.sync.read(await tv.locator('#qrCodigo').screenshot());
  const lido = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  assert.equal(lido?.data, 'https://raremoz7.github.io/bingo-natal/assistir.html');
});

test('acompanhamento no celular: só leitura, acompanha o jogo e mostra a vitória', async () => {
  const a = await contexto.newPage();
  a.on('pageerror', (e) => erros.push(`assistir: ${e.message}`));
  await a.setViewportSize({ width: 320, height: 568 });
  await a.goto(`${BASE}/assistir.html${Q}`);
  // nenhum controle: sem botões, campos ou links
  assert.equal(await a.locator('button, input, textarea, select, a').count(), 0);
  // sem rolagem horizontal em tela pequena
  assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const antes = Number(await a.textContent('#contagem'));
  await marcarPeloCampo(91);
  await a.waitForFunction((n) => Number(document.getElementById('contagem').textContent) === n, antes + 1, { timeout: 3000 });
  assert.equal(await a.textContent('#ultimo'), '91');
  assert.equal(await a.locator('.casa.sorteado[data-n="91"]').count(), 1);
  assert.equal(await a.isHidden('#vitoria'), true);
  // vitória anunciada aparece com o nome
  await ctl.evaluate(() => {
    const j = JSON.parse(localStorage.getItem('bingo-natal:jogo'));
    j.vitoria = { nome: 'Vovó Zélia', id: 'teste-1' };
    localStorage.setItem('bingo-natal:jogo', JSON.stringify(j));
    new BroadcastChannel('bingo-natal:jogo').postMessage('mudou');
  });
  await a.waitForSelector('#vitoria:not([hidden])', { timeout: 3000 });
  assert.equal(await a.textContent('#vitoriaNome'), 'Vovó Zélia');
  await a.screenshot({ path: 'capturas/assistir.png', fullPage: true });
  await a.close();
  await ctl.click('#novaRodada'); // limpa para os testes seguintes
  await tv.waitForTimeout(400);
});

test('telas de celular não rolam na horizontal em 320 px', async () => {
  const p = await contexto.newPage();
  await p.setViewportSize({ width: 320, height: 568 });
  for (const pg of ['assistir', 'controle', 'conferir', 'convidados']) {
    await p.goto(`${BASE}/${pg}.html${Q}`);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${pg} rola na horizontal`);
  }
  await p.close();
});

test('QR da TV some em tela de celular e continua em TV de baixa resolução', async () => {
  const p = await contexto.newPage();
  const visivel = async (w, h) => {
    await p.setViewportSize({ width: w, height: h });
    await p.goto(`${BASE}/index.html${Q}`);
    return p.isVisible('#qrAcompanhe');
  };
  for (const [w, h] of [[390, 844], [320, 568], [844, 390], [768, 1024]]) {
    assert.equal(await visivel(w, h), false, `QR visível em ${w}x${h}`);
  }
  for (const [w, h] of [[1920, 1080], [1366, 768], [1280, 720]]) {
    assert.equal(await visivel(w, h), true, `QR sumiu em ${w}x${h}`);
  }
  await p.close();
});

test('título cabe em uma linha em telas de celular e não muda na TV', async () => {
  const p = await contexto.newPage();
  const medir = () => p.evaluate(() => {
    const h = document.querySelector('.cel-topo h1, .marca h1');
    const linha = parseFloat(getComputedStyle(h).lineHeight) || parseFloat(getComputedStyle(h).fontSize) * 1.2;
    const faixa = document.createRange(); faixa.selectNodeContents(h); // só o texto (o h1 da TV tem um fio decorativo abaixo)
    const r = faixa.getBoundingClientRect();
    return { altura: r.height, linha, direita: r.right, largura: innerWidth, fonte: parseFloat(getComputedStyle(h).fontSize) };
  });
  const telas = [[320, 568], [360, 640], [390, 844], [430, 932], [568, 320], [844, 390], [932, 430]];
  for (const pg of ['assistir', 'controle', 'conferir', 'convidados', 'index']) {
    for (const [w, h] of telas) {
      await p.setViewportSize({ width: w, height: h });
      await p.goto(`${BASE}/${pg}.html${Q}`);
      await p.evaluate(() => document.fonts.ready);
      const m = await medir();
      assert.ok(m.altura <= m.linha * 1.3, `${pg} ${w}x${h}: título em mais de uma linha (${m.altura}px)`);
      assert.ok(m.direita <= m.largura, `${pg} ${w}x${h}: título estoura a tela`);
    }
  }
  // TV: tamanho inalterado (9.2vh)
  await p.setViewportSize({ width: 1920, height: 1080 });
  await p.goto(`${BASE}/index.html${Q}`);
  assert.equal(Math.round((await medir()).fonte), Math.round(1080 * 0.092));
  await p.close();
});

test('celular: TV em pé vira 10×10 e cabe na tela; deitada volta a 20×5; acompanhamento tem 10 colunas', async () => {
  const p = await contexto.newPage();
  p.on('pageerror', (e) => erros.push(`celular: ${e.message}`));
  const colunas = (sel) => p.$eval(sel, (g) => getComputedStyle(g).gridTemplateColumns.split(' ').length);
  for (const [w, h] of [[320, 568], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.goto(`${BASE}/index.html${Q}`);
    assert.equal(await colunas('#tabuleiro .grade'), 10);
    const m = await p.evaluate(() => ({
      largura: document.documentElement.scrollWidth, altura: document.documentElement.scrollHeight,
      base: document.getElementById('tabuleiro').getBoundingClientRect().bottom,
      botao: document.getElementById('ativarSom').getBoundingClientRect().top,
    }));
    assert.ok(m.largura <= w && m.altura <= h, `${w}x${h}: a página rola (${m.largura}x${m.altura})`);
    assert.ok(m.base <= m.botao, `${w}x${h}: botão de som sobre o tabuleiro`);
  }
  await p.setViewportSize({ width: 844, height: 390 }); // girou o aparelho
  await p.waitForFunction(() => getComputedStyle(document.querySelector('#tabuleiro .grade')).gridTemplateColumns.split(' ').length === 20);
  assert.equal(await p.locator('.casa.fim-linha').count(), 5);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(`${BASE}/assistir.html${Q}`);
  assert.equal(await colunas('#tabuleiro .grade'), 10);
  await p.close();
});

test('nenhum erro de JavaScript nas páginas', () => {
  assert.deepEqual(erros, []);
});

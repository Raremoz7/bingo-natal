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

test('conferir cartela digitada à mão', async () => {
  for (const n of [3, 7, 9]) await marcarPeloCampo(n);
  const c = await contexto.newPage();
  c.on('pageerror', (e) => erros.push(`conferir: ${e.message}`));
  await c.setViewportSize({ width: 390, height: 844 });
  await c.goto(`${BASE}/conferir.html${Q}`);
  await c.click('#digitar');
  for (const n of [3, 7, 50]) {
    await c.fill('#campoAdicionar', String(n));
    await c.click('#formAdicionar button[type=submit]');
  }
  await c.click('#botaoConferir');
  assert.match(await c.textContent('#veredito'), /Falta 1\s*50/);
  await marcarPeloCampo(50); // resultado atualiza ao vivo
  await c.waitForFunction(() => document.querySelector('#veredito').textContent.includes('completa'));
  await c.screenshot({ path: 'capturas/conferir.png', fullPage: true });
  await c.close();
});

test('nenhum erro de JavaScript nas páginas', () => {
  assert.deepEqual(erros, []);
});

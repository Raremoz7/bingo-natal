import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validarNumero, normalizarLista, adicionar, remover, desfazer,
  diferenca, ultimos, extrairNumeros, conferir, limiarOtsu,
  limparNome, normalizarVitoria, NOME_MAX,
  chaveNome, normalizarConvidados, normalizarRevisao, criarRastreioRevisao, acharConvidado, fotoValida, escolherFoto, urlDeAcompanhamento, URL_PUBLICA,
} from '../js/logica.js';

test('validarNumero aceita 1..100', () => {
  assert.deepEqual(validarNumero('1'), { ok: true, n: 1 });
  assert.deepEqual(validarNumero(' 100 '), { ok: true, n: 100 });
  assert.deepEqual(validarNumero(47), { ok: true, n: 47 });
});

test('validarNumero rejeita fora do intervalo e texto', () => {
  for (const v of ['0', '101', 'abc', '', '4.5', '-3', null, undefined]) {
    assert.equal(validarNumero(v).ok, false, `deveria rejeitar ${v}`);
  }
});

test('normalizarLista lida com null, objeto e lixo', () => {
  assert.deepEqual(normalizarLista(null), []);
  assert.deepEqual(normalizarLista({ 0: 5, 1: 9 }), [5, 9]);
  assert.deepEqual(normalizarLista([5, 5, 0, 101, 'x', 7]), [5, 7]);
});

test('adicionar não duplica e não muta', () => {
  const l = [1, 2];
  assert.deepEqual(adicionar(l, 3), [1, 2, 3]);
  assert.deepEqual(adicionar(l, 2), [1, 2]);
  assert.deepEqual(l, [1, 2]);
});

test('remover e desfazer', () => {
  assert.deepEqual(remover([1, 2, 3], 2), [1, 3]);
  assert.deepEqual(remover([1], 9), [1]);
  assert.deepEqual(desfazer([1, 2, 3]), [1, 2]);
  assert.deepEqual(desfazer([]), []);
});

test('diferenca detecta adicionados em ordem e removidos', () => {
  assert.deepEqual(diferenca([1, 2], [1, 2, 7, 3]), { adicionados: [7, 3], removidos: [] });
  assert.deepEqual(diferenca([1, 2, 3], [1, 3]), { adicionados: [], removidos: [2] });
  assert.deepEqual(diferenca([1, 2], []), { adicionados: [], removidos: [1, 2] });
});

test('ultimos devolve do mais recente ao mais antigo', () => {
  assert.deepEqual(ultimos([1, 2, 3, 4, 5, 6, 7]), [7, 6, 5, 4, 3]);
  assert.deepEqual(ultimos([9]), [9]);
  assert.deepEqual(ultimos([]), []);
});

test('extrairNumeros ignora palavras e fora do intervalo', () => {
  const texto = 'B I N G O\nTORNEIO\n9 28 42 48 65\n10 18 45 50 69\n13 20 BINGO 54 70\n0 200';
  assert.deepEqual(extrairNumeros(texto), [9, 28, 42, 48, 65, 10, 18, 45, 50, 69, 13, 20, 54, 70]);
});

test('extrairNumeros separa números grudados e mantém 100', () => {
  assert.deepEqual(extrairNumeros('2842 100 5'), [28, 42, 100, 5]);
  assert.deepEqual(extrairNumeros('9 9 9'), [9]);
  assert.deepEqual(extrairNumeros(''), []);
});

test('conferir', () => {
  assert.deepEqual(conferir([1, 2, 3], [3, 1, 50]), { saiu: [1, 3], falta: [2], completa: false });
  assert.equal(conferir([1, 2], [1, 2]).completa, true);
  assert.equal(conferir([], [1]).completa, false);
});

test('limiarOtsu separa dois grupos de tons', () => {
  const h = new Array(256).fill(0);
  h[30] = 500;   // tinta
  h[220] = 1500; // papel
  const t = limiarOtsu(h);
  assert.ok(t >= 30 && t < 220, `limiar ${t}`);
});

test('limparNome tira espaços repetidos e corta no limite', () => {
  assert.equal(limparNome('  Tia   Maria '), 'Tia Maria');
  assert.equal(limparNome(null), '');
  assert.equal(limparNome('x'.repeat(100)).length, NOME_MAX);
});

test('normalizarVitoria aceita só nome + id válidos', () => {
  assert.deepEqual(normalizarVitoria({ nome: ' Ana ', id: 'a1' }), { nome: 'Ana', id: 'a1' });
  for (const v of [null, undefined, 'x', {}, { nome: 'Ana' }, { id: 'a1' }, { nome: '  ', id: 'a1' }]) {
    assert.equal(normalizarVitoria(v), null);
  }
});

const FOTO = 'data:image/jpeg;base64,/9j/AAAA';

test('normalizarVitoria mantém só foto JPEG válida', () => {
  assert.deepEqual(normalizarVitoria({ nome: 'Ana', id: 'a', foto: FOTO }), { nome: 'Ana', id: 'a', foto: FOTO });
  assert.deepEqual(normalizarVitoria({ nome: 'Ana', id: 'a', foto: 'http://x/y.png' }), { nome: 'Ana', id: 'a' });
  assert.equal(fotoValida(FOTO + 'x'.repeat(80000)), false);
});

test('chaveNome ignora acento, caixa e espaços', () => {
  assert.equal(chaveNome('  JOSÉ   da Silva '), 'jose da silva');
});

test('normalizarConvidados ordena e descarta lixo; acharConvidado casa nomes', () => {
  const lista = normalizarConvidados({
    b: { nome: 'Zé', foto: FOTO }, a: { nome: 'Ana' }, c: { nome: '  ' }, d: null,
  });
  assert.deepEqual(lista.map((c) => c.nome), ['Ana', 'Zé']);
  assert.equal(acharConvidado(lista, 'ze').id, 'b');
  assert.equal(acharConvidado(lista, 'Ana').foto, null);
  assert.equal(acharConvidado(lista, 'Rui'), null);
  assert.equal(acharConvidado(lista, ''), null);
});

test('escolherFoto prefere a foto tirada na hora, depois a cadastrada', () => {
  const nova = 'data:image/jpeg;base64,AAAA';
  const velha = 'data:image/jpeg;base64,BBBB';
  assert.equal(escolherFoto(nova, velha), nova);
  assert.equal(escolherFoto(null, velha), velha);
  assert.equal(escolherFoto('http://x/y.png', velha), velha);
  assert.equal(escolherFoto(null, null), null);
});

test('normalizarRevisao descarta lixo', () => {
  assert.deepEqual(normalizarRevisao(null), {});
  assert.deepEqual(normalizarRevisao({ a: 5, b: 'x', c: NaN }), { a: 5 });
});

test('aviso de revisão: aparece com batimento e expira sem notícia', () => {
  const r = criarRastreioRevisao(35000);
  assert.equal(r.ativo(0), false);
  assert.equal(r.atualizar({ cel1: 111 }, 1000), 35000);
  assert.equal(r.ativo(20000), true);
  // novo batimento (valor diferente) renova o prazo, mesmo com relógio do celular diferente
  r.atualizar({ cel1: 222 }, 30000);
  assert.equal(r.ativo(60000), true);
  assert.equal(r.ativo(65001), false); // 30000 + 35000
});

test('aviso de revisão: valor repetido não renova (celular parado)', () => {
  const r = criarRastreioRevisao(35000);
  r.atualizar({ cel1: 111 }, 0);
  r.atualizar({ cel1: 111 }, 30000);
  assert.equal(r.ativo(36000), false);
});

test('aviso de revisão: removido do banco apaga na hora; vários celulares', () => {
  const r = criarRastreioRevisao(35000);
  r.atualizar({ a: 1, b: 1 }, 0);
  r.atualizar({ b: 1 }, 1000);
  assert.equal(r.ativo(2000), true);
  r.atualizar({}, 3000);
  assert.equal(r.ativo(3000), false);
  assert.equal(r.proximaChecagem(3000), null);
});

// ---------- loop da música de vitória ----------
import { criarLoopMusica } from '../js/loop.js';

function loopFalso() {
  let t = 0;
  const timers = new Map();
  let id = 0;
  const ciclos = [];
  const loop = criarLoopMusica({
    agora: () => t,
    setTimer: (fn, ms) => { timers.set(++id, { fn, quando: t + ms / 1000 }); return id; },
    limparTimer: (i) => timers.delete(i),
    agendarCiclo: (inicio, primeiro) => { ciclos.push({ inicio, primeiro }); return inicio + 10; },
  });
  const avancar = (s) => {
    t += s;
    for (const [i, x] of [...timers]) if (x.quando <= t) { timers.delete(i); x.fn(); }
  };
  return { loop, ciclos, timers, avancar };
}

test('loop repete o ciclo sem parar, com fanfarra só na 1ª volta', () => {
  const { loop, ciclos, avancar } = loopFalso();
  loop.iniciar();
  assert.equal(ciclos.length, 1);
  avancar(10); avancar(10);
  assert.ok(ciclos.length >= 3);
  assert.deepEqual(ciclos.map((c) => c.primeiro), ciclos.map((_, i) => i === 0));
});

test('parar cancela o próximo ciclo', () => {
  const { loop, ciclos, timers, avancar } = loopFalso();
  loop.iniciar();
  loop.parar();
  assert.equal(timers.size, 0);
  assert.equal(loop.tocando, false);
  avancar(60);
  assert.equal(ciclos.length, 1);
});

test('iniciar de novo não empilha loops', () => {
  const { loop, ciclos, timers, avancar } = loopFalso();
  loop.iniciar();
  loop.iniciar();
  assert.equal(timers.size, 1);
  const antes = ciclos.length;
  avancar(10);
  assert.equal(ciclos.length, antes + 1); // só um loop avançou
});

test('urlDeAcompanhamento: no Pages usa o endereço da própria TV; em localhost/IP/file usa a URL pública', () => {
  const alvo = 'https://raremoz7.github.io/bingo-natal/assistir.html';
  assert.equal(urlDeAcompanhamento('https://raremoz7.github.io/bingo-natal/'), alvo);
  assert.equal(urlDeAcompanhamento('https://raremoz7.github.io/bingo-natal/index.html?modo=local#x'), alvo);
  assert.equal(urlDeAcompanhamento('https://exemplo.com.br/bingo/controle.html'), 'https://exemplo.com.br/bingo/assistir.html');
  for (const local of ['http://localhost:8080/index.html', 'http://127.0.0.1:8080/', 'http://192.168.0.10:8080/', 'file:///tmp/index.html', 'lixo']) {
    assert.equal(urlDeAcompanhamento(local), alvo, local);
  }
  assert.ok(URL_PUBLICA.startsWith('https://') && URL_PUBLICA.endsWith('/'));
});

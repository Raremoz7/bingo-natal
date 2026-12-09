// Única camada que conhece o armazenamento. Dois motores com a mesma interface:
//  - firebase: Realtime Database (TV e celular em aparelhos diferentes)
//  - local: localStorage + BroadcastChannel (abas do mesmo navegador; testes/demonstração)
import { firebaseConfig } from './config.js';
import { normalizarLista, adicionar, remover, desfazer, limparNome, normalizarVitoria } from './logica.js';

const FIREBASE_VERSAO = '13.4.0';
const CHAVE_LOCAL = 'bingo-natal:jogo';

const parametros = new URLSearchParams(location.search);
const configPreenchida = Boolean(firebaseConfig.databaseURL && firebaseConfig.apiKey);
export const modo = parametros.get('modo') === 'local' || !configPreenchida ? 'local' : 'firebase';
export const configAusente = !configPreenchida;

function normalizarJogo(v) {
  return {
    sorteados: normalizarLista(v?.sorteados),
    rodada: Number.isInteger(v?.rodada) && v.rodada > 0 ? v.rodada : 1,
    vitoria: normalizarVitoria(v?.vitoria), // null quando ninguém ganhou na rodada
  };
}

// ---------- motor local ----------
function criarMotorLocal() {
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel(CHAVE_LOCAL) : null;
  const ouvintes = new Set();

  const ler = () => {
    try { return normalizarJogo(JSON.parse(localStorage.getItem(CHAVE_LOCAL))); }
    catch { return normalizarJogo(null); }
  };
  const avisar = () => { const j = ler(); ouvintes.forEach((cb) => cb(j)); };

  canal?.addEventListener('message', avisar);
  window.addEventListener('storage', (e) => { if (e.key === CHAVE_LOCAL) avisar(); });

  return {
    async transacao(fn) {
      const novo = normalizarJogo(fn(ler()));
      localStorage.setItem(CHAVE_LOCAL, JSON.stringify({ ...novo, atualizadoEm: Date.now() }));
      avisar();
      canal?.postMessage('mudou');
    },
    ouvir(cb) { ouvintes.add(cb); cb(ler()); return () => ouvintes.delete(cb); },
    ouvirConexao(cb) { cb(true); return () => {}; },
  };
}

// ---------- motor firebase ----------
async function criarMotorFirebase() {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSAO}`;
  const { initializeApp } = await import(`${base}/firebase-app.js`);
  const db = await import(`${base}/firebase-database.js`);
  const app = initializeApp(firebaseConfig);
  const banco = db.getDatabase(app);
  const refJogo = db.ref(banco, 'jogo');

  return {
    async transacao(fn) {
      await db.runTransaction(refJogo, (atual) => {
        const novo = normalizarJogo(fn(normalizarJogo(atual)));
        return { ...novo, atualizadoEm: Date.now() };
      });
    },
    ouvir(cb) { return db.onValue(refJogo, (snap) => cb(normalizarJogo(snap.val()))); },
    ouvirConexao(cb) {
      return db.onValue(db.ref(banco, '.info/connected'), (snap) => cb(snap.val() === true));
    },
  };
}

const motorPronto = modo === 'firebase' ? criarMotorFirebase() : Promise.resolve(criarMotorLocal());

// ---------- interface pública ----------
export async function ouvir(cb) { return (await motorPronto).ouvir(cb); }
export async function ouvirConexao(cb) { return (await motorPronto).ouvirConexao(cb); }

/** Marca n. Retorna true se marcou, false se já tinha saído. */
export async function marcar(n) {
  let marcou = false;
  await (await motorPronto).transacao((j) => {
    marcou = !j.sorteados.includes(n);
    return { ...j, sorteados: adicionar(j.sorteados, n) };
  });
  return marcou;
}

export async function desmarcar(n) {
  await (await motorPronto).transacao((j) => ({ ...j, sorteados: remover(j.sorteados, n) }));
}

export async function desfazerUltimo() {
  await (await motorPronto).transacao((j) => ({ ...j, sorteados: desfazer(j.sorteados) }));
}

export async function novaRodada() {
  await (await motorPronto).transacao((j) => ({ sorteados: [], rodada: j.rodada + 1 }));
}

/** Anuncia na TV que `nome` ganhou a rodada. Retorna false se o nome for vazio. */
export async function anunciarVitoria(nome) {
  const limpo = limparNome(nome);
  if (!limpo) return false;
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await (await motorPronto).transacao((j) => ({ ...j, vitoria: { nome: limpo, id } }));
  return true;
}

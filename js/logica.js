// Funções puras do bingo: sem DOM, sem Firebase. Testadas em tests/logica.test.js.

export const MIN = 1;
export const MAX = 100;

/** Valida um valor digitado. Retorna { ok, n } ou { ok: false, erro }. */
export function validarNumero(valor) {
  const texto = String(valor ?? '').trim();
  if (!/^\d+$/.test(texto)) return { ok: false, erro: 'Digite um número de 1 a 100' };
  const n = Number(texto);
  if (n < MIN || n > MAX) return { ok: false, erro: 'O número precisa ser de 1 a 100' };
  return { ok: true, n };
}

/** Normaliza o que vem do banco (pode ser null, array ou objeto com índices). */
export function normalizarLista(valor) {
  if (!valor) return [];
  const arr = Array.isArray(valor) ? valor : Object.values(valor);
  const vistos = new Set();
  const saida = [];
  for (const v of arr) {
    const n = Number(v);
    if (Number.isInteger(n) && n >= MIN && n <= MAX && !vistos.has(n)) {
      vistos.add(n);
      saida.push(n);
    }
  }
  return saida;
}

export function adicionar(lista, n) {
  return lista.includes(n) ? lista.slice() : [...lista, n];
}

export function remover(lista, n) {
  return lista.filter((x) => x !== n);
}

export function desfazer(lista) {
  return lista.slice(0, -1);
}

/** Compara duas listas de sorteados. Adicionados vêm na ordem da lista nova. */
export function diferenca(antiga, nova) {
  const a = new Set(antiga);
  const b = new Set(nova);
  return {
    adicionados: nova.filter((n) => !a.has(n)),
    removidos: antiga.filter((n) => !b.has(n)),
  };
}

/** Últimos k números, do mais recente para o mais antigo. */
export function ultimos(lista, k = 5) {
  return lista.slice(-k).reverse();
}

/** Extrai inteiros únicos de 1 a 100 de um texto de OCR, na ordem em que aparecem. */
export function extrairNumeros(texto) {
  const achados = String(texto ?? '').match(/\d+/g) || [];
  const vistos = new Set();
  const saida = [];
  for (const t of achados) {
    // Valores acima de 100 costumam ser números grudados (ex.: "2842" → 28, 42).
    const valor = Number(t);
    const partes = valor <= MAX ? [t] : t.match(/\d{1,2}/g);
    for (const p of partes) {
      const n = Number(p);
      if (n >= MIN && n <= MAX && !vistos.has(n)) {
        vistos.add(n);
        saida.push(n);
      }
    }
  }
  return saida;
}

/** Confere uma cartela contra os sorteados. */
export function conferir(cartela, sorteados) {
  const s = new Set(sorteados);
  const saiu = cartela.filter((n) => s.has(n));
  const falta = cartela.filter((n) => !s.has(n));
  return { saiu, falta, completa: cartela.length > 0 && falta.length === 0 };
}

/** Limiar de Otsu (0–255) para binarizar uma imagem a partir do histograma de 256 tons. */
export function limiarOtsu(histograma) {
  let total = 0, soma = 0;
  for (let t = 0; t < 256; t++) { total += histograma[t]; soma += t * histograma[t]; }
  let somaFundo = 0, pesoFundo = 0, melhor = -1, limiar = 128;
  for (let t = 0; t < 256; t++) {
    pesoFundo += histograma[t];
    if (!pesoFundo) continue;
    const pesoFrente = total - pesoFundo;
    if (!pesoFrente) break;
    somaFundo += t * histograma[t];
    const mediaFundo = somaFundo / pesoFundo;
    const mediaFrente = (soma - somaFundo) / pesoFrente;
    const variancia = pesoFundo * pesoFrente * (mediaFundo - mediaFrente) ** 2;
    if (variancia > melhor) { melhor = variancia; limiar = t; }
  }
  return limiar;
}

export const NOME_MAX = 30;

/** Limpa o nome digitado: tira espaços repetidos e corta no limite. Retorna '' se vazio. */
export function limparNome(valor) {
  return String(valor ?? '').replace(/\s+/g, ' ').trim().slice(0, NOME_MAX);
}

/** Normaliza o anúncio de vitória vindo do banco. Retorna null se inválido. */
export function normalizarVitoria(v) {
  if (!v || typeof v !== 'object') return null;
  const nome = limparNome(v.nome);
  const id = typeof v.id === 'string' ? v.id.slice(0, 60) : '';
  if (!nome || !id) return null;
  const foto = fotoValida(v.foto) ? v.foto : null;
  return foto ? { nome, id, foto } : { nome, id };
}

/** Foto aceita: JPEG em data URL, pequeno (as fotos são reduzidas no celular antes de enviar). */
export function fotoValida(f) {
  return typeof f === 'string' && f.startsWith('data:image/jpeg;base64,') && f.length <= 80000;
}

/** Foto da vitória: a tirada na hora tem prioridade sobre a cadastrada antes do jogo. */
export function escolherFoto(naHora, cadastrada) {
  if (fotoValida(naHora)) return naHora;
  return fotoValida(cadastrada) ? cadastrada : null;
}

/** Chave para comparar nomes: sem acento, sem maiúsculas, espaços únicos. */
export function chaveNome(nome) {
  return limparNome(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Normaliza a lista de convidados (objeto id → {nome, foto}) em array ordenado por nome. */
export function normalizarConvidados(valor) {
  if (!valor || typeof valor !== 'object') return [];
  return Object.entries(valor)
    .map(([id, c]) => ({ id, nome: limparNome(c?.nome), foto: fotoValida(c?.foto) ? c.foto : null }))
    .filter((c) => c.nome)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Acha o convidado pelo nome (ignorando acento e maiúsculas). */
export function acharConvidado(lista, nome) {
  const k = chaveNome(nome);
  return k ? lista.find((c) => chaveNome(c.nome) === k) ?? null : null;
}

// ---------- Aviso "Cartela em revisão" na TV ----------
/** Tempo entre batimentos do celular e quanto a TV espera sem notícia antes de apagar o aviso. */
export const REVISAO_BATIMENTO_MS = 10000;
export const REVISAO_VALIDADE_MS = 35000;

/** Mapa { idDoCelular: batimento } vindo do banco; descarta lixo e limita a 10 aparelhos. */
export function normalizarRevisao(v) {
  const saida = {};
  if (!v || typeof v !== 'object') return saida;
  for (const [id, valor] of Object.entries(v).slice(0, 10)) {
    if (id && id.length <= 40 && Number.isFinite(valor)) saida[id] = valor;
  }
  return saida;
}

/**
 * Decide se há cartela em revisão sem depender do relógio do celular (que pode estar adiantado ou atrasado):
 * a TV marca a hora LOCAL em que viu cada batimento mudar. Sem batimento novo por `validade` ms, o aparelho
 * é dado como ausente (aba fechada, sem internet). `agora` entra como argumento para permitir teste.
 */
export function criarRastreioRevisao(validade = REVISAO_VALIDADE_MS) {
  const vistos = new Map(); // id -> { valor, em }
  return {
    /** Registra o mapa recebido. Devolve em quantos ms o aviso deve ser reavaliado, ou null se não há ninguém. */
    atualizar(revisao, agora) {
      const mapa = normalizarRevisao(revisao);
      for (const id of [...vistos.keys()]) if (!(id in mapa)) vistos.delete(id);
      for (const [id, valor] of Object.entries(mapa)) {
        const antes = vistos.get(id);
        if (!antes || antes.valor !== valor) vistos.set(id, { valor, em: agora });
      }
      return this.proximaChecagem(agora);
    },
    ativo(agora) {
      for (const { em } of vistos.values()) if (agora - em < validade) return true;
      return false;
    },
    proximaChecagem(agora) {
      let resto = null;
      for (const { em } of vistos.values()) {
        const r = validade - (agora - em);
        if (r > 0 && (resto === null || r < resto)) resto = r;
      }
      return resto;
    },
  };
}

// ---------- Link de acompanhamento (QR da TV) ----------
export const URL_PUBLICA = 'https://raremoz7.github.io/bingo-natal/';

/**
 * Endereço da página de acompanhamento (assistir.html) que o QR da TV abre no celular.
 * Em https (GitHub Pages ou domínio próprio) usa o endereço onde a TV está aberta; em localhost,
 * IP ou file:// (testes) o celular de um convidado não alcançaria esse endereço, então usa a URL pública.
 */
export function urlDeAcompanhamento(atual, publica = URL_PUBLICA) {
  try {
    const u = new URL(atual);
    const naRede = u.protocol === 'https:' && !/^(localhost|\[.*\]|\d+\.\d+\.\d+\.\d+)$/.test(u.hostname);
    const base = naRede ? new URL('.', u.href).href : publica;
    return new URL('assistir.html', base).href;
  } catch {
    return new URL('assistir.html', publica).href;
  }
}

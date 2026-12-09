// Cadastro de convidados (nome + foto) para a comemoração de vitória na TV.
import { ouvirConvidados, salvarConvidado, removerConvidado } from './estado.js';
import { mostrarAvisoDeModo, reduzirFoto } from './comum.js';

const $ = (id) => document.getElementById(id);

let foto = null; // data URL JPEG da foto escolhida

function aviso(texto, tipo = 'info') {
  $('msgConvidado').textContent = texto;
  $('msgConvidado').dataset.tipo = tipo;
}

$('arquivoConvidado').addEventListener('change', async (e) => {
  const arquivo = e.target.files?.[0];
  e.target.value = '';
  if (!arquivo) return;
  try {
    foto = await reduzirFoto(arquivo);
    $('previaConvidado').src = foto;
    $('previaConvidado').hidden = false;
    aviso('');
  } catch {
    aviso('Não consegui abrir essa foto. Tente outra.', 'erro');
  }
});

$('formConvidado').addEventListener('submit', async (e) => {
  e.preventDefault();
  aviso('Salvando…');
  try {
    if (!(await salvarConvidado($('campoNomeConvidado').value, foto))) { aviso('Digite o nome', 'erro'); return; }
    aviso(`${$('campoNomeConvidado').value.trim()} salvo`, 'ok');
    $('campoNomeConvidado').value = '';
    foto = null;
    $('previaConvidado').hidden = true;
    $('campoNomeConvidado').focus();
  } catch (erro) {
    console.error(erro);
    aviso('Não consegui salvar. Verifique a internet.', 'erro');
  }
});

ouvirConvidados((lista) => {
  $('totalConvidados').textContent = lista.length;
  const ul = $('listaConvidados');
  ul.innerHTML = '';
  for (const c of lista) {
    const li = document.createElement('li');
    const img = document.createElement('img');
    img.className = 'avatar';
    img.alt = '';
    if (c.foto) img.src = c.foto; else img.hidden = true;
    const nome = document.createElement('span');
    nome.textContent = c.nome + (c.foto ? '' : ' (sem foto)');
    const remover = document.createElement('button');
    remover.type = 'button';
    remover.className = 'botao perigo';
    remover.textContent = 'Remover';
    remover.addEventListener('click', async () => {
      if (!confirm(`Remover ${c.nome}?`)) return;
      try { await removerConvidado(c.id); } catch { aviso('Não consegui remover.', 'erro'); }
    });
    li.append(img, nome, remover);
    ul.appendChild(li);
  }
});

$('voltar').href = `controle.html${location.search}`;
mostrarAvisoDeModo();

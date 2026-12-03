# Bingo de Natal — Plano de Implementação

Base: `docs/specs/2026-12-03-bingo-natal-design.md`

## Princípios

- HTML/CSS/JS puro com ES modules, sem build. O GitHub Pages serve a pasta raiz.
- Toda lógica que não depende de tela ou Firebase fica em `js/logica.js`, com funções puras e testes em `node:test`.
- `js/estado.js` tem dois "motores" com a mesma interface:
  - **firebase**: o real;
  - **local**: localStorage + BroadcastChannel, que sincroniza abas do mesmo navegador. É ativado com `?modo=local` ou automaticamente quando `config.js` não está preenchido (com um aviso na tela). Serve para testar sem credenciais e como demonstração.
- As versões das bibliotecas via CDN (Firebase modular SDK e Tesseract.js) são verificadas na documentação oficial no momento da implementação, sem confiar em memória.
- Um commit por tarefa concluída.

## Estrutura final

```
index.html  controle.html  conferir.html
css/base.css  css/tabuleiro.css  css/tv.css  css/controle.css  css/conferir.css
js/config.js  js/logica.js  js/estado.js  js/tabuleiro.js
js/tv.js  js/controle.js  js/conferir.js
tests/logica.test.js  tests/e2e.spec.js
package.json   (só para rodar os testes; ignorado pelo Pages)
README.md      (guia de configuração Firebase + GitHub Pages)
```

## Tarefas

### 1. Esqueleto e tema
- Criar as 3 páginas HTML com `<script type="module">`, `css/base.css` com as variáveis do tema (verde-escuro, dourado, vermelho da pedra) e as fontes.
- `js/config.js` com o objeto `firebaseConfig` vazio e comentários explicando como preencher.
- **Pronto quando:** as 3 páginas abrem num servidor local (`python3 -m http.server`) sem erros no console.

### 2. Lógica pura (`js/logica.js`) + testes
- `validarNumero(valor)` → `{ok, n, erro}` (inteiro de 1 a 100).
- `adicionar(lista, n)`, `remover(lista, n)`, `desfazer(lista)` → nova lista, sem mutar a original e sem duplicatas.
- `diferenca(antiga, nova)` → `{adicionados: [...em ordem], removidos: [...]}`.
- `ultimos(lista, k = 5)` → os últimos k números, do mais recente para o mais antigo.
- `extrairNumeros(textoOcr)` → inteiros únicos de 1 a 100, na ordem em que aparecem.
- `conferir(cartela, sorteados)` → `{saiu: [...], falta: [...], completa: bool}`.
- **Pronto quando:** `node --test tests/` passa, incluindo os casos de borda (0, 101, "abc", duplicatas, lista vazia, texto do OCR com "BINGO", "TORNEIO" e números grudados).

### 3. Camada de estado (`js/estado.js`)
- Interface: `ouvir`, `marcar`, `desmarcar`, `desfazerUltimo`, `novaRodada`, `ouvirConexao`, `modo`.
- Motor **firebase**: `getDatabase`, `onValue('/jogo')`, `runTransaction` em cada escrita (usando as funções de `logica.js`) e `.info/connected` para a conexão.
- Motor **local**: mesmo formato de dados no localStorage (`bingo-natal:jogo`), com avisos via BroadcastChannel; conexão sempre "online".
- Escolha do motor: `?modo=local`, ou config vazia → local + aviso; caso contrário → firebase.
- **Pronto quando:** com duas abas em `?modo=local`, marcar numa aba aparece na outra (verificado na tarefa 8).

### 4. Componente do tabuleiro (`js/tabuleiro.js` + `css/tabuleiro.css`)
- `criarTabuleiro(container, {tocavel, aoTocar})` gera a grade 10×10 (casa = número + furo), com `data-n` em cada casa.
- `atualizar(sorteados)` liga ou desliga a classe `.sorteado` (pedra no furo).
- `posicaoDoFuro(n)` → retângulo na tela, usado pela animação de voo.
- Pedra em CSS puro: `radial-gradient` vermelho com brilho; furo vazio com `box-shadow: inset`.
- **Pronto quando:** a grade é usada tanto pela TV quanto pelo controle, com o mesmo visual.

### 5. Tela da TV (`index.html`, `js/tv.js`, `css/tv.css`)
- Layout 16:9: título no topo, tabuleiro grande e faixa lateral com os últimos 5.
- Neve leve: canvas com cerca de 60 flocos e `requestAnimationFrame`.
- Na primeira chamada de `ouvir`, só desenha o estado. Nas seguintes, usa `diferenca`:
  - os números adicionados vão para a fila de animação;
  - os removidos apagam a pedra na hora.
- Animação, feita com a Web Animations API:
  1. número gigante no centro sobre um fundo escuro (~4 s);
  2. encolhe e vira a pedra;
  3. voa até `posicaoDoFuro(n)`;
  4. encaixa com um quique e só então ganha a classe `.sorteado`.
- Mudança de `rodada` → limpa a fila, mostra "Nova rodada!" (~2 s) e redesenha.
- Botão de tela cheia, Wake Lock com `try/catch` e indicador de offline.
- **Pronto quando:** marcar 3 números seguidos no controle gera 3 animações em sequência e recarregar a TV não repete nenhuma animação.

### 6. Controle (`controle.html`, `js/controle.js`, `css/controle.css`)
- Campo numérico (`inputmode="numeric"`) + botão Marcar. A tecla Enter também marca.
- Mensagens: "já saiu!", "número inválido" e, ao marcar, "47 marcado ✓".
- Tabuleiro tocável:
  - número livre → `marcar`;
  - número marcado → `confirm("Desmarcar 47?")` → `desmarcar`.
- Botões "Desfazer último (47)" e "Nova rodada" (com `confirm`), link para Conferir e indicador de conexão.
- Layout retrato, com botões grandes (no mínimo 44 px).
- **Pronto quando:** todas as ações refletem na TV aberta em outra aba.

### 7. Conferir cartela (`conferir.html`, `js/conferir.js`, `css/conferir.css`)
- Passo 1: `input file` (`accept="image/*" capture="environment"`) + botão "Digitar à mão".
- Passo 2: pré-processamento num canvas (redimensionar para cerca de 1500 px no maior lado, tons de cinza e contraste), depois Tesseract.js (`eng` e lista de caracteres `0123456789`), com barra de progresso, e `extrairNumeros`.
- Passo 3: fichas editáveis (×, para remover; toque, para editar), campo "adicionar número" e contagem "li N números".
- Passo 4: `conferir` com os sorteados ao vivo (via `ouvir`), fichas verdes e vermelhas e o resumo.
- Se o OCR falhar ou não ler nenhum número, mostra uma mensagem e vai para a digitação manual.
- **Pronto quando:** o fluxo completo funciona com a foto de exemplo (registrar quantos dos 24 números foram lidos corretamente) e com a digitação manual.

### 8. Testes de ponta a ponta (Playwright, `?modo=local`)
- Um contexto com 2 páginas (TV e controle) no mesmo navegador. Cenários:
  - marcar → pedra na TV;
  - número duplicado → aviso;
  - desmarcar e desfazer;
  - nova rodada;
  - recarregar a TV → o estado persiste sem animação;
  - 3 marcações rápidas → fila de animação.
- Capturas de tela da TV (1920×1080) e do controle (celular emulado) para conferência visual.
- **Pronto quando:** todos os cenários passam e as capturas foram revisadas.

### 9. Guia de publicação (`README.md`)
- Firebase, passo a passo:
  1. criar o projeto;
  2. criar o Realtime Database;
  3. configurar as regras abertas;
  4. registrar o app web;
  5. copiar a config para `js/config.js`.
- GitHub: criar o repositório, fazer o push e ativar o Pages (Settings → Pages → branch `main` / root).
- Checklist do dia da festa: abrir a TV em tela cheia, testar um número e começar uma nova rodada.
- Aviso: sem proteção, qualquer pessoa com o link pode marcar números.
- **Pronto quando:** o guia está revisado. A publicação real depende de o usuário criar o Firebase e o repositório (ou pedir ajuda nisso).

## Ordem e dependências

1 → 2 → 3 → 4 → (5, 6 e 7 podem ser feitas em qualquer ordem) → 8 → 9

## Riscos

- **Precisão do OCR:** desconhecida até testar com uma cartela real. A revisão manual é a mitigação.
- **Navegador da TV:** se for o navegador de uma smart TV, animações e Wake Lock podem falhar. Recomendação: usar notebook ou Chromecast com Chrome. Não testado em smart TV.
- **Versões das CDNs:** conferir na documentação oficial durante a implementação.

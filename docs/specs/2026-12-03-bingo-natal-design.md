# Bingo de Natal da Família — Especificação de Design

Data: 2026-12-03
Status: aprovado pelo usuário

## Objetivo

Durante o bingo de Natal, as pessoas interrompem perguntando se um número já saiu.
Um site exibido numa TV ao lado do globo mostra, o tempo todo, o tabuleiro com as
pedras nos números já sorteados, com animação a cada número novo. O organizador
marca os números pelo celular. Um recurso extra confere cartelas por foto.

## Decisões

| Tema | Decisão |
|---|---|
| Hospedagem | GitHub Pages (estático) |
| Sincronia/memória | Firebase Realtime Database (plano gratuito) |
| Números | 1 a 100. TV: tabuleiro 20×5 (1–20, 21–40, …), ocupando a largura toda. Celular: 10×10 |
| Visual | Estética do tabuleiro físico (número em cima, furo embaixo), estilo "verde e dourado refinado": verde-musgo profundo, fios dourados, título serifado (Cormorant Garamond), números em Manrope, bolas de madeira clara (como as do globo), número preto serifado |
| Animação | Número gigante no centro (~4 s) → encolhe e voa como pedra até o furo |
| Extras na TV | Último número (destaque) + 4 anteriores, no topo |
| Entrada no celular | Campo para digitar + tabuleiro tocável |
| Proteção | Nenhuma (banco aberto para leitura e escrita) — escolha consciente do usuário |
| Rodadas | Botão "Nova rodada" simples, com confirmação; sem histórico |
| Conferir cartela | Foto → OCR (Tesseract.js, no celular) → revisão manual → resultado |
| Tecnologia | HTML/CSS/JS puro, sem build; Firebase e Tesseract.js via CDN |

Fora do escopo: login, histórico de rodadas, tela de "BINGO!" na TV, som,
nome da rodada/prêmio, contador, OCR em nuvem.

## Arquitetura

```
/index.html       Tela da TV (pública, somente leitura)
/controle.html    Celular: marcar/desmarcar números, desfazer, nova rodada
/conferir.html    Celular: conferir cartela por foto ou digitação
/js/config.js     Configuração do projeto Firebase (preenchida pelo usuário)
/js/estado.js     Única camada que fala com o Firebase (ver interface abaixo)
/js/tv.js         Renderização e animações da TV
/js/controle.js   Lógica da tela de controle
/js/conferir.js   OCR, revisão e comparação
/css/base.css     Tema Natal e variáveis de cor
/css/tabuleiro.css Grade 10×10 compartilhada (TV e controle)
```

### Modelo de dados (Firebase Realtime Database)

Um único nó `/jogo`:

```json
{
  "sorteados": [47, 12, 88],
  "rodada": 1,
  "atualizadoEm": 1733270400000
}
```

- `sorteados` guarda a ordem em que os números foram marcados. Os "últimos 5" são o final da lista.
- Não há duplicatas: marcar um número já presente não faz nada (a interface avisa "já saiu!").
- Desmarcar remove o número da lista, em qualquer posição.
- "Nova rodada" esvazia `sorteados` e incrementa `rodada`.
- As escritas usam transação (`runTransaction`), para evitar perder dados se dois toques chegarem juntos.

### Interface de `estado.js`

- `ouvir(callback)` → chama `callback({sorteados, rodada})` a cada mudança.
- `marcar(n)` → adiciona `n` (1–100) se ainda não estiver na lista e retorna se marcou.
- `desmarcar(n)` → remove `n`.
- `desfazerUltimo()` → remove o último da lista.
- `novaRodada()` → limpa a lista e incrementa `rodada`.
- `ouvirConexao(callback)` → informa se está online ou offline (`.info/connected`).

Nenhuma outra parte do código acessa o Firebase diretamente.

## Tela da TV (`index.html`)

- Placa verde-escura, moldura dourada, neve caindo de leve (CSS/canvas leve). Título "Bingo de Natal da Família" no lugar da logo do tabuleiro físico. Não copiar marca nem dados do fabricante.
- Grade 10×10 ocupando a maior parte da tela (layout paisagem, 16:9). Cada casa tem:
  - o número em cima;
  - um furo embaixo, que vazio é um círculo escuro com sombra interna (`inset`);
  - quando sorteado, uma pedra no furo: esfera vermelha com brilho, como bola de Natal, e o número da casa fica destacado.
- Faixa lateral com os últimos 5 números, o mais recente maior e em destaque.
- Animação de número novo: o número surge gigante no centro sobre um fundo escurecido (~4 s), encolhe até virar a pedra e voa até a posição do furo, onde encaixa com um pequeno quique.
  - Se chegarem vários números durante uma animação, eles entram numa fila e são animados em sequência.
- Detecção de número novo: a TV compara a lista recebida com a anterior.
  - Números adicionados no fim da lista são animados.
  - Números removidos fazem a pedra sumir sem animação grande.
  - O primeiro carregamento, ou uma reconexão, só desenha o estado, sem animar.
- Mudança de `rodada`: aviso "Nova rodada!" por cerca de 2 s e as pedras somem.
- Botão discreto de tela cheia. Usar Wake Lock API quando disponível, para impedir o descanso de tela (se o navegador não suportar, ignorar sem erro).
- Indicador discreto de "sem conexão" quando estiver offline.

## Controle (`controle.html`)

- Campo numérico no topo + botão **Marcar**.
  - Valida o intervalo 1–100.
  - Se o número já saiu, mostra "já saiu!".
  - Depois de marcar, limpa o campo e mantém o foco para o próximo número.
- Tabuleiro 10×10 tocável, com o mesmo visual da TV, em tamanho compacto:
  - tocar num número livre marca o número;
  - tocar num número marcado pede confirmação ("Desmarcar 47?") e desmarca.
- Botão **Desfazer último** (mostra qual número será removido).
- Botão **Nova rodada**, com confirmação.
- Link para **Conferir cartela**.
- Mostra o último número marcado e o indicador de conexão.

## Conferir cartela (`conferir.html`)

1. **Captura:** `<input type="file" accept="image/*" capture="environment">`, que permite foto ou galeria. Opção "Digitar à mão" pula o OCR.
2. **OCR:** Tesseract.js no navegador, com idioma `eng` e lista de caracteres restrita a dígitos.
   - Pré-processamento simples: escala de cinza, aumento de contraste e redimensionamento.
   - Extrai os inteiros de 1 a 100 e remove duplicatas.
   - Mostra o progresso durante a leitura.
3. **Revisão:** os números lidos viram fichas editáveis (remover, corrigir), com campo para adicionar e a contagem "li N números".
4. **Resultado:** comparação com o `sorteados` atual (ao vivo):
   - verde = saiu, vermelho = falta;
   - resumo "Cartela completa! ✅" ou "Faltam K: …".

Limitações conhecidas (não medidas): números carimbados, fotos inclinadas, reflexos e baixa luz reduzem a precisão. A revisão manual é a salvaguarda. Não presumir um formato de cartela fixo (5×5, colunas B-I-N-G-O), porque o formato real pode ser diferente.

## Erros e casos de borda

- Firebase sem configuração → mensagem clara na tela explicando como preencher `config.js`.
- Offline → o Firebase guarda as escritas localmente e envia ao reconectar, e as telas mostram o indicador.
- Entrada inválida (0, 101, texto) → mensagem de erro no controle, sem gravar nada.
- OCR falha ou não lê nenhum número → oferece a digitação manual.

## Testes

- Manuais, com Playwright, abrindo TV e controle lado a lado:
  - marcar, desmarcar, desfazer, nova rodada;
  - recarregar a TV (o estado deve persistir);
  - vários números seguidos (fila de animação).
- OCR com a foto de exemplo fornecida (cartela 5×5 com carimbos), como referência. A validação final fica com uma cartela real da família.
- Funções puras (diferença entre listas, extração de números do texto do OCR, comparação com a cartela) testadas isoladamente.

## Configuração pelo usuário

1. Criar um projeto no Firebase e um Realtime Database (regras abertas: `.read: true`, `.write: true`).
2. Copiar a configuração web para `js/config.js`.
3. Criar o repositório no GitHub e ativar o GitHub Pages na branch `main`.

## Revisão visual (2026-12-03)

Depois da primeira versão, o usuário pediu um visual mais profissional e um tabuleiro maior na TV.
- TV passou a usar a grade 20×5 em toda a largura; os últimos números foram para o topo (sem painel lateral).
- Saíram os emojis, as bordas grossas e a fonte decorativa; entraram fios dourados finos, tipografia serifada e furos entalhados.
- O fio dourado mais marcado no meio de cada linha (entre 10 e 11, 30 e 31…) ajuda a achar o número.

# 🎄 Bingo de Natal da Família

## 🔗 Links rápidos

| Para quê | Link |
|---|---|
| 📺 **TV** (deixar aberta durante o jogo) | <https://raremoz7.github.io/bingo-natal/> |
| 📱 **Controle** (marcar os números pelo celular) | <https://raremoz7.github.io/bingo-natal/controle.html> |
| 📷 **Conferir cartela** (por foto ou digitando) | <https://raremoz7.github.io/bingo-natal/conferir.html> |
| 👥 **Cadastro de convidados e fotos** | <https://raremoz7.github.io/bingo-natal/convidados.html> |
| 👀 **Acompanhar ao vivo** (só leitura, o QR da TV abre este) | <https://raremoz7.github.io/bingo-natal/assistir.html> |

Um site para deixar na TV durante o bingo. Ele mostra o tabuleiro de 1 a 100 (20 × 5, ocupando a TV toda) com uma pedra em cada número que já saiu e anima cada número novo. Você marca os números pelo celular.

| Arquivo | Para quê |
|---|---|
| `index.html` | **TV**: tabuleiro 20×5, animação, último número e os 4 anteriores |
| `controle.html` | **Celular**: marcar e desmarcar números, desfazer, nova rodada |
| `conferir.html` | **Celular**: conferir uma cartela por foto ou digitando os números |
| `convidados.html` | **Celular**: cadastrar convidados e fotos para a comemoração |
| `assistir.html` | **Celular dos convidados**: tabuleiro, último número e vencedor ao vivo, sem nenhum botão de controle |

> Sem configurar o Firebase, o site funciona em **modo local**: ele só sincroniza abas do mesmo navegador. Serve para testar, mas não para usar TV e celular separados.

**QR code na TV:** no cabeçalho da TV há um QR "Acompanhe no celular" que abre `assistir.html`. Ele é gerado no próprio navegador pela biblioteca `qrcode-generator` 2.0.4 (MIT, cópia em `js/vendor/`), sem serviço externo. Na TV aberta pelo GitHub Pages (ou domínio próprio) ele aponta para o endereço onde a TV está; em localhost, IP ou arquivo local aponta para a URL pública (`URL_PUBLICA` em `js/logica.js`). Obs.: como o banco é aberto, a página de acompanhamento esconde os controles mas não impede quem sabe mexer no console do navegador.

---

## 1. Criar o Firebase (gratuito, ~10 min)

> As telas do console do Firebase mudam de vez em quando. Se algum nome abaixo estiver diferente, procure a opção equivalente.

1. Acesse <https://console.firebase.google.com> e entre com sua conta Google.
2. **Criar projeto** → dê um nome (ex.: `bingo-natal`). O Google Analytics pode ficar desativado.
3. No menu lateral: **Criar → Realtime Database → Criar banco de dados**.
   - Escolha a localização (qualquer uma).
   - Escolha **modo bloqueado** (vamos trocar as regras em seguida).
4. Na aba **Regras** do Realtime Database, cole e **Publique**:
   ```json
   {
     "rules": {
       "jogo": { ".read": true, ".write": true }
     }
   }
   ```
   Isso libera só o nó do bingo. ⚠️ **Sem proteção:** qualquer pessoa que tenha o link do site e saiba mexer nisso pode alterar os números. Para uma festa de família, o risco é baixo.
5. Vá em **⚙️ Configurações do projeto → Seus apps → `</>` (Web)**, registre o app (ex.: `bingo`) e **não** marque o Firebase Hosting.
6. Copie os valores do `firebaseConfig` que aparecem e cole em [`js/config.js`](js/config.js).
   - O campo **`databaseURL` é obrigatório**. Se ele não aparecer, copie a URL do topo da página do Realtime Database (algo como `https://bingo-natal-xxxx-default-rtdb.firebaseio.com`, ou `...firebasedatabase.app` em outras regiões).

> Essas chaves do Firebase Web não são senhas: elas sempre ficam visíveis no site. Quem controla o acesso são as regras do passo 4.

## 2. Publicar no GitHub Pages

1. Crie um repositório no GitHub (ex.: `bingo-natal`). Ele pode ser público.
2. Envie estes arquivos para a branch `main`.
3. No repositório: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
4. Em 1 a 2 minutos o site fica em `https://SEU-USUARIO.github.io/bingo-natal/`:
   - TV: `https://SEU-USUARIO.github.io/bingo-natal/`
   - Celular: `https://SEU-USUARIO.github.io/bingo-natal/controle.html`

## 3. No dia da festa ✅

- [ ] TV: abra o site num **notebook ou Chromecast com Chrome** ligado na TV e clique no botão de tela cheia (canto inferior direito, discreto). *Navegador de smart TV não foi testado.*
- [ ] Desative o descanso de tela do notebook. O site tenta manter a tela acesa sozinho, mas nem todo navegador permite.
- [ ] Celular: abra `controle.html` e adicione à tela inicial (Compartilhar → Adicionar à tela de início).
- [ ] Teste: marque um número, veja aparecer na TV e toque em **Nova rodada**.
- [ ] Confira se aparece "Conectado" no canto. Se a internet cair, os números marcados no celular são enviados quando ela voltar.

## Comemoração de vitória

Quando a conferência dá **cartela completa**, `conferir.html` pede o nome de quem ganhou. Ao tocar em **Anunciar na TV**, a TV mostra o nome com confete e uma musiquinha de Natal (Jingle Bells, sintetizada no navegador). Nova rodada fecha a comemoração.

- **Foto na hora:** ao lado do nome, **Tirar foto na hora** abre a câmera frontal do celular. A foto vale só para aquela vitória (tem prioridade sobre a foto cadastrada) e fica guardada apenas no anúncio da vitória: é apagada ao apertar **Continuar** ou ao iniciar **Nova rodada**. Ela não vai para a lista de convidados.
- **Posar para a foto:** depois de **Anunciar na TV**, a TV mostra nome, foto e confete e **fica parada** (não fecha sozinha). Quando terminarem a foto, aperte **Continuar** no celular para a comemoração sair da tela.
- **Som na TV:** navegadores de TV bloqueiam áudio até haver uma interação. Aperte **OK** no controle da TV (ou clique) uma vez antes do jogo, ou use o botão **Ativar som** no canto. Sem isso a comemoração aparece, só sem som.
- **Fotos:** cadastre antes do jogo em `convidados.html` (botão "Convidados e fotos" no controle). A foto é recortada em quadrado e reduzida no celular. Ao anunciar uma vitória, se o nome digitado (sem diferenciar acento ou maiúsculas) estiver cadastrado, a TV mostra a foto; senão, só o nome. Os cadastros ficam em `/convidados` no Firebase, então as regras do banco precisam permitir esse nó (hoje só `/jogo` é citado).

## Conferir cartela por foto — limitações

A leitura é feita no próprio celular com [Tesseract.js](https://github.com/naptha/tesseract.js). Na primeira vez ele baixa alguns MB.

- **A leitura não é perfeita.** No teste com uma foto de exemplo (pequena, inclinada, com carimbos), ele acertou 16 dos 24 números, errou 3 e não leu 8. Os números carimbados quase sempre falham.
- Por isso há sempre a **revisão**: a foto aparece junto com os números lidos, e você remove, corrige ou adiciona o que faltar antes de conferir.
- Para ler melhor: fotografe uma cartela por vez, de frente, com boa luz, **antes** de carimbar se possível, e enquadrando só a cartela.
- Também dá para pular a foto e **digitar os números à mão**.

## Desenvolvimento

```bash
npm run serve          # servidor local em http://localhost:8080
npm test               # testes da lógica (node:test)
npm run test:e2e       # ponta a ponta com Playwright (precisa do servidor rodando)
```

Use `?modo=local` em qualquer página para forçar o modo local. Use também `&rapido=1` na TV para encurtar as animações.

Estrutura:

```
js/logica.js     funções puras (validação, listas, OCR → números, conferência)
js/estado.js     única camada de dados: Firebase ou modo local
js/tabuleiro.js  tabuleiro compartilhado (20×5 na TV, 10×10 no celular)
js/tv.js, js/controle.js, js/conferir.js   uma por página
docs/            especificação e plano
```

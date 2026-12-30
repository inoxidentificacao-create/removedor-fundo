# Regras deste repositório

- **Repositório público.** Nenhuma foto de candidato, nome de pessoa, e-mail, resultado de recorte ou chave secreta pode entrar aqui, nem em teste, nem no histórico. Fotos de teste ficam fora da pasta e entram por caminho. `testes/publicacao.test.mjs` confere.
- O código do banco de dados (tabelas, travas, função `ativar`), os testes de invasão e o teste das telas ficam nos arquivos do projeto, em `/mnt/project-files/identifica/`, porque citam os administradores. Leia o `LEIA-ME.md` de lá antes de mexer em acesso.
- Quem cuida do app não programa. Explique em português simples, faça tudo sem pedir passos manuais e não transforme sugestão em decisão.
- Foto de identificação: nada de IA generativa no rosto. O brilho é sempre manual, porque a medida de luz não distingue foto escura de pele escura.
- O banco é gratuito e pequeno: guarda texto curto, nunca arquivo. Foto e documento ficam no computador da pessoa.

## Segurança

- Quem decide o que cada pessoa vê e faz é o banco, a cada pedido. Esconder uma caixinha é só conforto. Área nova: a função no banco confere o papel antes de existir o botão.
- A chave em `banco.js` é a pública (`sb_publishable_`). A secreta existe só no servidor do Supabase.
- Texto entra na tela como texto (`criar`, `textContent`). `innerHTML` é proibido e o navegador recusa (Trusted Types).
- Privacidade é promessa da tela: no removedor, nada pode sair do computador. A trava está no CSP de `removedor/index.html` e de `sw.js` e na retirada das estatísticas do MediaPipe (`ferramentas/terceiros.mjs`). Só a tela inicial fala com o banco.
- O removedor não consulta o banco. A tela inicial confere o acesso e deixa um prazo em `localStorage` (`identifica.passe`): 12 horas com internet, até 7 dias sem. O programa é público, então isso controla quem usa a tela, não esconde o código.

## Publicar

1. Suba `VERSAO` em `app.js`, `removedor/removedor.js` e `sw.js` (precisam ser iguais). Sem isso os computadores continuam com a versão antiga.
2. Arquivo novo entra em `sw.js`: lista `INICIO` se todos usam, `REMOVEDOR` se é só dele. Quem não usa o removedor não baixa os arquivos dele.
3. Rode `node --test "testes/*.test.mjs"`, `testes/navegador.cjs` e o teste das telas em `/mnt/project-files/identifica/`.
4. `git push origin main main:gh-pages`. O GitHub Pages publica o ramo `gh-pages`, que é sempre igual ao `main`.
5. Mudança que depende do banco: aplique primeiro no banco, de um jeito que a versão antiga da tela continue funcionando, e só então publique.

## Visual

- Pedido de quem cuida do app: cara de atendimento, desenho com animação contínua na página inicial, degradê nas cores da Aperam, botões animados, pouca escrita e nada com cara de IA. "+Rápido, +Eficiente, +Praticidade" são palavras dessa pessoa: não troque.
- A ideia é uma só em todas as telas: o aço quente esfriando (do laranja ao roxo) e a fita de aço que leva o pedido até ficar pronto. As cores e a fita estão em `:root` de `estilo.css`. O roxo (`#733081`) e o laranja (`#E15526`) foram medidos no logo oficial da Aperam.
- Logos da Aperam e da GSPA: cópias menores dos arquivos oficiais, em `marcas/`. Os originais estão em `/mnt/project-files/identifica/marcas/`. Sempre sobre branco, sem redesenhar, recolorir nem animar. Ficam na barra branca do topo e, na entrada, acima do formulário. Imagem nova entra na lista `INICIO` de `sw.js` e na lista de `testes/publicacao.test.mjs`.
- Os desenhos são SVG escrito no HTML e o movimento está todo no CSS, só com `transform` e `opacity`. O movimento contínuo usa `steps()`, 30 quadros por segundo. Sem placa de vídeo a entrada gasta 14% de um núcleo; a 60 quadros gastava 26%, e com um brilho pulsando na capa inteira, 50%. Meça antes de acrescentar outro.
- Todo desenho precisa ficar bom parado: há botão de pausa (`ligarPausa`, em `tela.js`) e quem pede menos movimento no sistema não vê nenhum. A pose parada é o `transform` fora da animação.
- Na tela de trabalho das fotos só se mexe a linha da foto que está sendo recortada: o processador é do modelo.
- Texto branco sobre laranja puro não tem contraste. Nos botões o laranja fica só na ponta.

## Decisões

- `motor/recorte.js` é a tradução fiel do código que gerou as 48 fotos aprovadas em 30/12/2026. Mudança ali exige comparar com aquelas fotos, que estão nos arquivos do projeto, não aqui.
- Um modelo só, BEN3 em 768 px, no processador (WASM). Em placa de vídeo não foi testado.
- O service worker acrescenta os cabeçalhos COOP e COEP, que o GitHub Pages não envia. Sem eles o modelo usa um núcleo e demora perto de três vezes mais. `motor/`, `modelo/` e `terceiros/` não mudam de lugar: os computadores guardam os 255 MB por endereço.
- A prévia e o arquivo final usam a mesma função, `desenhar` em `motor/desenho.js`.
- Sem biblioteca do Supabase nem framework: `banco.js` faz os pedidos direto, em menos de 100 linhas.
- Senha criada por link de uso único, porque o plano grátis não envia e-mail para fora da equipe. A gestão envia o link pelo próprio e-mail.

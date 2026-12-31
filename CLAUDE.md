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

1. Suba `VERSAO` em `app.js`, `removedor/removedor.js` e `sw.js` (precisam ser iguais). Sem isso os computadores continuam com a versão antiga e ninguém é avisado.
2. Arquivo novo entra em `sw.js`: lista `INICIO` se todos usam, `REMOVEDOR` se é só dele. Quem não usa o removedor não baixa os arquivos dele.
3. Rode `node --test "testes/*.test.mjs"`, `testes/versao.cjs`, `testes/navegador.cjs` e o teste das telas em `/mnt/project-files/identifica/`.
4. `git push origin main main:gh-pages`. O GitHub Pages publica o ramo `gh-pages`, que é sempre igual ao `main`.
5. Mudança que depende do banco: aplique primeiro no banco, de um jeito que a versão antiga da tela continue funcionando, e só então publique. Quem escolhe a hora de atualizar é a pessoa, então a tela antiga pode ficar em uso por dias.

## Visual

- Pedido de quem cuida do app: cara de atendimento, desenho com animação contínua na página inicial, degradê nas cores da Aperam, botões animados, pouca escrita e nada com cara de IA. "+Rápido, +Eficiente, +Praticidade", "Juntos somos +" e "Gerência de segurança patrimonial" são palavras dessa pessoa: não troque.
- Cores: as oficiais da Aperam, em `:root` de `estilo.css`. Roxo `#6B1F7C` e laranja `#E05206` conduzem; lilás e cinzas apoiam. Não use tom parecido: se faltar uma variação, derive da oficial. Verde, amarelo e vermelho ficam para estados. O azul aparece só no capacete, na camiseta dos terceirizados (azul-marinho, tirado da foto) e nas luzes da impressora, porque foi pedido assim.
- A cena da capa é o balcão da Identificação e segue o trabalho de verdade, um atendente em cada passo: imprimir na impressora de crachá, validar no leitor de cartão de mesa e entregar. São três atendentes, cada um com computador e fone de ouvido: uma mulher morena e um homem branco, terceirizados, de camiseta azul-marinho com um escudo simples no peito, sem nome nem marca, e um homem branco da Aperam, de cabelo cacheado e camisa cinza com filete vermelho nos bolsos. Quem espera (o terceiro, de colete laranja, e alguém da Aperam, de capacete azul) fica de costas para o site, olhando para a recepção, e não um para o outro. Os computadores também ficam de costas para o site, porque a tela é de quem atende: a haste, os respiros e o cabo aparecem na frente da carcaça. Sem eles, uma chapa lisa parecia a tela virada para o público.
- O crachá faz parte da mão que o segura e nunca passa por cima de um braço: foi a primeira correção pedida. Impressora, leitor, uniformes e o atendente da Aperam foram desenhados a partir de imagens enviadas, que não entram aqui. Sem marca de equipamento e sem copiar rosto.
- Logos da Aperam e da GSPA: cópias menores dos arquivos oficiais, em `marcas/`. Os originais estão em `/mnt/project-files/identifica/marcas/`. Sempre sobre branco, sem redesenhar nem recolorir. Em todas as telas, GSPA no canto superior esquerdo, com o nome da gerência, e Aperam no direito. Imagem nova entra na lista `INICIO` de `sw.js` e na lista de `testes/publicacao.test.mjs`.
- Os desenhos são SVG escrito no HTML e o movimento está todo no CSS, só com `transform`, `translate` e `opacity`. Na cena, um braço se mexe de cada vez: além de contar a história, quase nada precisa ser redesenhado. Somando tudo, sem placa de vídeo, a entrada e o início gastam 10% de um núcleo; um brilho pulsando na capa inteira gastava 50%. Meça antes de acrescentar outro movimento.
- Todo desenho precisa ficar bom parado: há botão de pausa (`ligarPausa`, em `tela.js`) e quem pede menos movimento no sistema não vê nenhum. A pose parada é o `transform` fora da animação.
- Na tela de trabalho das fotos só se mexe a linha da foto que está sendo recortada: o processador é do modelo.
- Texto branco sobre laranja puro não tem contraste. Nos botões o laranja fica só na ponta.

## Decisões

- `motor/recorte.js` nasceu do código que gerou as 48 fotos aprovadas em 30/12/2026. Mudança ali, em `borda.js` ou em `quadro.js` exige comparar com aquelas fotos, que estão nos arquivos do projeto, não aqui.
- **Primeiro o quadro, depois o recorte**, a pedido: a pessoa enquadra vendo a foto inteira, autoriza, e só então o fundo sai. O programa nunca muda um quadro autorizado. O 3x4 é fixo, também a pedido.
- O quadro é guardado em pontos da foto original. O recorte leva uma folga em volta dele (1,4 vez o tamanho do quadro); se o quadro sair dessa folga, a foto original volta e é preciso autorizar de novo (`cobre`, em `motor/quadro.js`).
- **Versão nova entra com um clique**, a pedido: o navegador traz o programa novo em segundo plano e `versao.js` mostra, no alto de todas as telas, que aquela é a anterior, com o botão Atualizar. Com a tela aberta, nada troca sozinho; sem clique, a nova entra quando todas as janelas são fechadas. Um clique leva todas as janelas, menos a que tem algo escrito ou foto aberta. Foto não fica guardada de uma versão para a outra: no removedor a troca pergunta antes, e em outra janela ela é barrada.
- O que o removedor divide com o início (`estilo.css`, `tela.js`, `versao.js`) vem numa cópia, com `?removedor` no endereço, e não importa outro arquivo. Sem isso, abrir o removedor pela primeira vez com uma versão nova esperando juntaria pedaços das duas.
- `sw.js` só se instala se `app.js` e `removedor.js` chegarem com a mesma `VERSAO`, escrita exatamente assim: `VERSAO = '2.4.0'`.
- A sugestão do quadro usa uma silhueta rápida (`motor/silhueta.js`), só para isso. Quem recorta é sempre o BEN3.
- A máscara é feita na foto reduzida, mas as cores e os fios de cabelo vêm da foto com todos os pontos. `motor/borda.js` só afina o que o modelo já marcou como borda e só onde a cor do cabelo é diferente da do fundo.
- O arquivo tem o tamanho que a foto permite, de 900 x 1200 a 1800 x 2400, sempre 3 x 4 cm. JPG com qualidade 1: abaixo disso, até em 0,98, o Chrome guarda só um quarto das cores e a borda do cabelo borra.
- Um modelo só, BEN3 em 768 px, no processador (WASM). Em placa de vídeo não foi testado.
- O service worker acrescenta os cabeçalhos COOP e COEP, que o GitHub Pages não envia. Sem eles o modelo usa um núcleo e demora perto de três vezes mais. `motor/`, `modelo/` e `terceiros/` não mudam de lugar: os computadores guardam os 255 MB por endereço.
- A prévia e o arquivo final usam a mesma função, `desenhar` em `motor/desenho.js`.
- Sem biblioteca do Supabase nem framework: `banco.js` faz os pedidos direto, em menos de 100 linhas.
- Senha criada por link de uso único, porque o plano grátis não envia e-mail para fora da equipe. A gestão envia o link pelo próprio e-mail.

# Identifica+

Serviços da Identificação em um só endereço. Hoje: entrada por e-mail autorizado, gestão de acessos e o removedor de fundo para fotos de crachá. Agendamento, entrada de veículo, avaliação e reclamações aparecem como "Em breve" e ainda não foram construídos.

Abrir: https://inoxidentificacao-create.github.io/removedor-fundo/

## Como entrar

1. A gestão autoriza o e-mail em **Gestão** e recebe um link de uso único.
2. A pessoa abre o link, cria a própria senha e já entra. O link vale 7 dias; para trocar a senha, 1 dia.
3. Cada pessoa vê só as caixinhas que pode usar.

Remover alguém em **Gestão** corta o acesso na hora e apaga a conta.

## Versão nova

Quando sai uma versão nova, uma faixa no alto da tela avisa: "Você está vendo uma versão anterior do Identifica+." Clique em **Atualizar** e a tela volta na nova em cerca de um segundo. O programa procura novidade ao abrir e, com a janela à vista, a cada 10 minutos.

Com fotos no removedor, ele pergunta antes, porque elas somem da tela ao atualizar. Sem o clique, a versão nova entra quando todas as janelas do Identifica+ forem fechadas.

## Removedor de fundo

Tira o fundo de fotos para crachá e enquadra em 3x4, uma ou várias de uma vez. Funciona dentro do navegador: **nenhuma foto é enviada pela internet**.

1. Use no Chrome ou no Edge. Na primeira vez o programa baixa cerca de 255 MB; depois abre até sem internet.
2. Escolha as fotos ou arraste para a janela. Aceita JPG, PNG, WEBP, HEIC e PDF (primeira página).
3. **Confira o quadro.** O programa sugere o enquadramento e mostra a foto inteira em volta dele. Clique na foto para mover, aproximar, afastar, girar ou clarear.
4. **Autorize.** Nada é removido antes disso: "Remover o fundo" vale para a foto aberta ou para todas de uma vez.
5. Confira os selos. **Pronta** pode baixar, **Revisar** merece um olhar, **Pedir outra** dificilmente fica boa. **Aprovar** passa para a próxima que falta conferir.
6. Em **Ajustar** ainda dá para mudar o quadro depois. Se ele passar da parte já recortada, a foto original volta e o programa pede uma nova autorização.
7. Escolha fundo branco (JPG) ou transparente (PNG) e baixe uma foto ou todas (ZIP). O arquivo guarda os pontos que a foto tem dentro do quadro, de 900 x 1200 a 1800 x 2400, e entra em outros programas sempre com 3 x 4 cm.

As fotos ficam só na memória da janela. Ao fechar, somem.

Limites conhecidos:

- Os avisos foram ajustados em 48 fotos e são só ajuda: não percebem fone de ouvido, óculos na cabeça, luz colorida nem foto de outra foto. Quem confere decide.
- O programa não altera o rosto. Foto tremida, minúscula ou de lado continua assim.
- Cada foto usa perto de 2 GB de memória enquanto é recortada. O tempo depende do processador: 9 segundos em um servidor de 4 núcleos.

## Para quem mantém

Não há etapa de montagem: o que está no repositório é o que vai ao ar. As regras estão em `CLAUDE.md`, as licenças em `licencas/LEIA-ME.md`.

```
index.html, app.js      capa animada, entrada, ativação do acesso e caixinhas (a lista AREAS)
gestao.js               quem pode entrar, links e histórico
banco.js, tela.js       conversa com o banco de dados e peças de tela
versao.js               aviso de versão nova e o botão Atualizar, em todas as telas
estilo.css              cores, botões, campos, janelas e o movimento da capa, para todas as telas
removedor/              removedor de fundo: tela, fila de fotos e janela de enquadrar
motor/                  rosto e silhueta (quadro sugerido), modelo, contas do recorte e da borda, leitura e gravação de arquivos
modelo/                 o modelo do recorte, dividido em partes por causa do limite de tamanho do GitHub, e os dois pequenos do quadro
icones/, marcas/        ícone do app e os logos da Aperam e da GSPA
terceiros/, licencas/, ferramentas/   bibliotecas, letras, licenças e os scripts que as montam
sw.js                   abre sem internet e aplica as travas de rede de cada tela
testes/                 node --test "testes/*.test.mjs"
                        node testes/versao.cjs
                        node testes/navegador.cjs <endereço> <pasta de fotos fora do repositório>
```

# Removedor de fundo

Tira o fundo de fotos para crachá e enquadra em 3x4, uma ou várias de uma vez. Funciona dentro do navegador: **nenhuma foto é enviada pela internet**.

Abrir: https://inoxidentificacao-create.github.io/removedor-fundo/

## Como usar

1. Abra o endereço no Chrome ou no Edge. Na primeira vez o programa baixa cerca de 255 MB; depois abre até sem internet.
2. Escolha as fotos ou arraste para a janela. Aceita JPG, PNG, WEBP, HEIC e PDF (primeira página).
3. Confira os selos. **Pronta** pode baixar, **Revisar** merece um olhar, **Pedir outra** dificilmente fica boa.
4. Em **Ajustar** dá para mover, aproximar, girar e clarear. **Aprovar** passa para a próxima que falta conferir.
5. Escolha fundo branco (JPG) ou transparente (PNG) e baixe uma foto ou todas (ZIP). O arquivo sai com 900 x 1200 pontos e entra em outros programas com 3 x 4 cm.

As fotos ficam só na memória da janela. Ao fechar, somem.

## Limites conhecidos

- Os avisos foram ajustados em 48 fotos e são só ajuda: não percebem fone de ouvido, óculos na cabeça, luz colorida nem foto de outra foto. Quem confere decide.
- O programa não altera o rosto. Foto tremida, minúscula ou de lado continua assim.
- Cada foto usa perto de 2 GB de memória enquanto é recortada. O tempo depende do processador: 9 segundos em um servidor de 4 núcleos.

## Para quem mantém

Não há etapa de montagem: o que está no repositório é o que vai ao ar. As regras estão em `CLAUDE.md`, as licenças em `licencas/LEIA-ME.md`.

```
index.html, estilo.css, app.js, ajustar.js   tela, fila de fotos e janela de ajuste
motor/    contas do recorte (recorte.js), rosto, modelo, leitura e gravação de arquivos
modelo/   modelo dividido em partes, por causa do limite de tamanho do GitHub
terceiros/, licencas/, ferramentas/   bibliotecas, licenças e o script que as monta
sw.js     abre sem internet e libera o uso de vários núcleos
testes/   node --test "testes/*.test.mjs"
          node testes/navegador.cjs <endereço> <pasta de fotos fora do repositório>
```

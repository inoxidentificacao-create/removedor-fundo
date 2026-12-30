# Regras deste repositório

- **Repositório público.** Nenhuma foto de candidato, nome de pessoa ou resultado de recorte pode entrar aqui, nem em teste, nem no histórico. Fotos de teste ficam fora da pasta e entram por caminho.
- Quem cuida do app não programa. Explique em português simples, faça tudo sem pedir passos manuais e não transforme sugestão em decisão.
- Foto de identificação: nada de IA generativa no rosto. O brilho é sempre manual, porque a medida de luz não distingue foto escura de pele escura.
- Privacidade é promessa da tela: nada pode sair do computador. A trava está no CSP de `index.html` e `sw.js` e na retirada das estatísticas do MediaPipe (`ferramentas/terceiros.mjs`).
- O app não usa Supabase nem servidor.

## Publicar

1. Suba `VERSAO` em `app.js` e em `sw.js` (precisam ser iguais). Sem isso os computadores continuam com a versão antiga.
2. Arquivo novo do app entra na lista `ARQUIVOS` do `sw.js`.
3. Rode `node --test "testes/*.test.mjs"` e `testes/navegador.cjs`.
4. `git push origin main main:gh-pages`. O GitHub Pages publica o ramo `gh-pages`, que é sempre igual ao `main`.

## Decisões

- `motor/recorte.js` é a tradução fiel do código que gerou as 48 fotos aprovadas em 30/12/2026. Mudança ali exige comparar com aquelas fotos, que estão nos arquivos do projeto, não aqui.
- Um modelo só, BEN3 em 768 px, no processador (WASM). Em placa de vídeo não foi testado.
- O service worker acrescenta os cabeçalhos COOP e COEP, que o GitHub Pages não envia. Sem eles o modelo usa um núcleo e demora perto de três vezes mais.
- A prévia e o arquivo final usam a mesma função, `desenhar` em `motor/desenho.js`.

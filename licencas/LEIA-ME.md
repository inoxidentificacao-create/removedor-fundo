# Licenças dos componentes

Built with DINOv3.

| Componente | Para que serve aqui | De quem | Licença |
|---|---|---|---|
| BEN3 (pesos em 16 bits, entrada de 768 px), em `modelo/ben3-768.*.bin` | separa a pessoa do fundo | PramaLLC, `github.com/PramaLLC/BEN3`; versão ONNX distribuída pelo projeto rembg | MIT, declarada no README do projeto |
| DINOv3, parte dos pesos do BEN3 | base do modelo | Meta | DINOv3 License, em `dinov3-LICENSE.md`. Proíbe, entre outros, uso militar, nuclear, em espionagem e em armas |
| MediaPipe Tasks Vision 1.5.0, Face Landmarker e Selfie Segmenter | acha os olhos e o queixo, e a silhueta rápida que sugere o quadro | Google | Apache 2.0, em `mediapipe-LICENSE.txt` e `mediapipe-NOTICE.txt`. **Modificado**: o envio de estatísticas de uso foi retirado de `vision_bundle.mjs` |
| ONNX Runtime Web 1.31.1 | executa o modelo no navegador | Microsoft | MIT, em `onnxruntime-LICENSE.txt` e `onnxruntime-ThirdPartyNotices.txt` |
| PDF.js 6.5.438 | abre foto que vem em PDF | Mozilla | Apache 2.0, em `pdfjs-LICENSE.txt`; decodificadores nos arquivos `pdfjs-*.txt` |
| libheif-js 1.23.7 (libheif e libde265), sem modificação | abre foto HEIC de iPhone | struktur AG e contribuidores; código-fonte em `github.com/strukturag/libheif` e `github.com/catdad-experiments/libheif-js` | LGPL 3.0, em `libheif-LICENSE.txt` |
| IBM Plex Sans 6.0.1 | letra da tela | IBM | SIL Open Font License 1.1, em `ibm-plex-LICENSE.txt` |
| Hubot Sans 6.0.3 | letra dos títulos e do nome | GitHub | SIL Open Font License 1.1, em `hubot-sans-LICENSE.txt`. **Modificada**: uma largura e um peso só, com as letras do português, e por isso com outro nome (Identifica Titulo) |

Os logos em `marcas/` são da Aperam e da Segurança Patrimonial (GSPA). Nenhuma licença daqui permite usá-los em outro lugar.

`ferramentas/terceiros.mjs` e `ferramentas/titulo.py` mostram exatamente como cada arquivo foi montado a partir do pacote original.

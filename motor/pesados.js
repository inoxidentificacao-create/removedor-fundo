// Gerado por ferramentas/terceiros.mjs. Arquivos grandes: tamanho em bytes e sha256 de cada um.
export const PESADOS = {
  'terceiros/ort/ort-wasm-simd-threaded.wasm': [14848852, '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d'],
  'terceiros/mediapipe/vision_wasm_module_internal.wasm': [13793942, '9551169cf8ba633aef26ce709ec4fc9084540b119706440f66ce8f967418cf1a'],
  'modelo/face_landmarker.task': [3758596, '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff'],
  'modelo/selfie_segmenter.tflite': [249537, '191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b'],
  'terceiros/libheif/libheif-bundle.mjs': [2035181, '14edb3c35672a4d535e53ec0335863d83f206fe7ed32ce10fdd73c397ab5fec0'],
  'terceiros/pdfjs/pdf.min.mjs': [537769, '522ad2c83bc8a0010e7f0cc60d0892b77c8d2bf2c9702dc12288311d94270f42'],
  'terceiros/pdfjs/pdf.worker.min.mjs': [1327591, 'b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31'],
  'terceiros/pdfjs/wasm/openjpeg.wasm': [220817, '7ea4b2b04613370ad4e9c1162da750cc88b4b176eac0d0c164b3caff23fc0a46'],
  'terceiros/pdfjs/wasm/jbig2.wasm': [103671, '466f45c2a61a698152fb5400c27e56ff2ceb73dcb71fde3fc366a502308eaab0'],
  'terceiros/pdfjs/wasm/qcms_bg.wasm': [96589, '663d86126d5f5fcb1c61490f94353e2a8375660b8c5498ab3ebab5a34b08800e'],
  'modelo/ben3-768.1.bin': [40000000, 'bbc4cbcab881cfd4612bec45bdab1ba1c7b5944d24df828a40821b0c69ff5dc7'],
  'modelo/ben3-768.2.bin': [40000000, '5cf49378451031d93a420deed5c6a9ade535b02d1f3a09b6714b01bec756afd2'],
  'modelo/ben3-768.3.bin': [40000000, '00e33914ed3cfed84efc69e06f6bfe8d31dfcb1572eba76c4196b186de658386'],
  'modelo/ben3-768.4.bin': [40000000, '22bdcbc53385f84608dd5fac0f87e570fb7c4ca0919430a8a6a77beecc1b96d6'],
  'modelo/ben3-768.5.bin': [40000000, 'f34300d30ad9be146fce910954703445e0b283ebaf8fbe725b57a69063fedacf'],
  'modelo/ben3-768.6.bin': [17990973, '549ef90f7fdabbb7e8c24963970e09bb4ca8633d6af8f7ece7c949490aa9f3f4'],
};
export const PARTES_DO_MODELO = Object.keys(PESADOS).filter(n => n.startsWith('modelo/ben3'));
// O endereço leva um pedaço do sha256: se o arquivo mudar, o endereço muda e o navegador baixa o novo.
export const endereco = nome => new URL(`../${nome}?v=${PESADOS[nome][1].slice(0, 12)}`, import.meta.url).href;

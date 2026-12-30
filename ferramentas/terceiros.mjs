// Monta as pastas terceiros/, modelo/ e o arquivo motor/pesados.js a partir dos pacotes originais. A letra dos títulos é à parte: ferramentas/titulo.py.
// Só é preciso rodar ao trocar de versão:
//   npm install onnxruntime-web @mediapipe/tasks-vision pdfjs-dist libheif-js @fontsource/ibm-plex-sans   (fora deste repositório)
//   node ferramentas/terceiros.mjs <node_modules> <modelo.onnx> <face_landmarker.task> <selfie_segmenter.tflite>
//   os dois últimos vêm de storage.googleapis.com/mediapipe-models: face_landmarker/face_landmarker/float16/1 e image_segmenter/selfie_segmenter/float16/latest
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const [pacotes, modelo, rosto, silhueta] = process.argv.slice(2), raiz = path.join(import.meta.dirname, '..'), PARTE = 40_000_000; // o GitHub recusa arquivo acima de 100 MB
const gravar = (nome, dados) => { const f = path.join(raiz, nome); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, dados); return nome; };
const copiar = (de, para) => gravar(para, fs.readFileSync(path.join(pacotes, de)));
for (const p of ['terceiros/ort', 'terceiros/mediapipe', 'terceiros/plex', 'terceiros/pdfjs', 'terceiros/libheif', 'modelo']) fs.rmSync(path.join(raiz, p), { recursive: true, force: true });

// Leves: entram junto com o app.
copiar('onnxruntime-web/dist/ort.wasm.min.mjs', 'terceiros/ort/ort.wasm.min.mjs');
copiar('onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', 'terceiros/ort/ort-wasm-simd-threaded.mjs');
copiar('@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js', 'terceiros/mediapipe/vision_wasm_module_internal.js');
for (const peso of [400, 500, 600]) copiar(`@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-${peso}-normal.woff2`, `terceiros/plex/ibm-plex-sans-${peso}.woff2`);

// O MediaPipe envia ao Google, a cada minuto, medidas de uso da biblioteca. Aqui esse envio é retirado: nada sai deste computador.
const envio = 'flush(t,e){if(this.error)e?.("net-send-failed");else if(0===this.j.length)t?.();else{', bundle = fs.readFileSync(path.join(pacotes, '@mediapipe/tasks-vision/vision_bundle.mjs'), 'utf8');
if (bundle.split(envio).length !== 2) throw new Error('O trecho de envio de medidas do MediaPipe mudou: revise antes de publicar.');
gravar('terceiros/mediapipe/vision_bundle.mjs', '/* Modificado para o Removedor de fundo: o envio de medidas de uso foi retirado (função flush). */\n'
  + bundle.replace(envio, 'flush(t,e){this.j=[];t?.();return;{').replace('https://odml.pa.googleapis.com/v1/log', '').replace(/\n?\/\/# sourceMappingURL=.*$/m, ''));

// Pesados: baixados uma vez, com barra de progresso, e guardados no navegador.
const pesados = [
  copiar('onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'terceiros/ort/ort-wasm-simd-threaded.wasm'),
  copiar('@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.wasm', 'terceiros/mediapipe/vision_wasm_module_internal.wasm'),
  gravar('modelo/face_landmarker.task', fs.readFileSync(rosto)), gravar('modelo/selfie_segmenter.tflite', fs.readFileSync(silhueta)),
  copiar('libheif-js/libheif-wasm/libheif-bundle.mjs', 'terceiros/libheif/libheif-bundle.mjs'),
  copiar('pdfjs-dist/legacy/build/pdf.min.mjs', 'terceiros/pdfjs/pdf.min.mjs'),
  copiar('pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'terceiros/pdfjs/pdf.worker.min.mjs'),
  ...['openjpeg', 'jbig2', 'qcms_bg'].map(n => copiar(`pdfjs-dist/wasm/${n}.wasm`, `terceiros/pdfjs/wasm/${n}.wasm`)),
];
const bytes = fs.readFileSync(modelo);
for (let i = 0; i * PARTE < bytes.length; i++) pesados.push(gravar(`modelo/ben3-768.${i + 1}.bin`, bytes.subarray(i * PARTE, (i + 1) * PARTE)));

const linhas = pesados.map(n => { const d = fs.readFileSync(path.join(raiz, n)); return `  '${n}': [${d.length}, '${createHash('sha256').update(d).digest('hex')}'],`; });
gravar('motor/pesados.js', `// Gerado por ferramentas/terceiros.mjs. Arquivos grandes: tamanho em bytes e sha256 de cada um.
export const PESADOS = {
${linhas.join('\n')}
};
export const PARTES_DO_MODELO = Object.keys(PESADOS).filter(n => n.startsWith('modelo/ben3'));
// O endereço leva um pedaço do sha256: se o arquivo mudar, o endereço muda e o navegador baixa o novo.
export const endereco = nome => new URL(\`../\${nome}?v=\${PESADOS[nome][1].slice(0, 12)}\`, import.meta.url).href;
`);

// Licenças
copiar('@mediapipe/tasks-vision/LICENSE', 'licencas/mediapipe-LICENSE.txt'); copiar('@mediapipe/tasks-vision/NOTICE', 'licencas/mediapipe-NOTICE.txt');
copiar('pdfjs-dist/LICENSE', 'licencas/pdfjs-LICENSE.txt'); copiar('libheif-js/libheif-wasm/LICENSE', 'licencas/libheif-LICENSE.txt'); copiar('@fontsource/ibm-plex-sans/LICENSE', 'licencas/ibm-plex-LICENSE.txt');
for (const n of ['JBIG2', 'OPENJPEG', 'QCMS', 'PDFJS_JBIG2', 'PDFJS_OPENJPEG', 'PDFJS_QCMS']) copiar(`pdfjs-dist/wasm/LICENSE_${n}`, `licencas/pdfjs-${n}.txt`);
console.log(linhas.length, 'arquivos pesados,', (pesados.reduce((s, n) => s + fs.statSync(path.join(raiz, n)).size, 0) / 1e6).toFixed(1), 'MB');

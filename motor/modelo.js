// Segunda etapa: o modelo que separa a pessoa do fundo, e o recorte final. Roda fora da tela e usa vários núcleos quando o navegador deixa.
import * as ort from '../terceiros/ort/ort.wasm.min.mjs';
import { endereco, PARTES_DO_MODELO, PESADOS } from './pesados.js';
import { redimensionar, recortar } from './recorte.js';
import { prepararCamada, desenhar } from './desenho.js';

const LADO = 768, MEDIA = [0.485, 0.456, 0.406], DESVIO = [0.229, 0.224, 0.225];
export const nucleos = () => { const n = navigator.hardwareConcurrency || 1; return !self.crossOriginIsolated ? 1 : n <= 4 ? n : Math.min(8, Math.ceil(n / 2)); };

let sessao;
async function ligar() {
  ort.env.wasm.wasmPaths = { mjs: new URL('../terceiros/ort/ort-wasm-simd-threaded.mjs', import.meta.url).href, wasm: endereco('terceiros/ort/ort-wasm-simd-threaded.wasm') };
  ort.env.wasm.numThreads = nucleos(); ort.env.logLevel = 'error';
  const modelo = new Uint8Array(PARTES_DO_MODELO.reduce((s, n) => s + PESADOS[n][0], 0)); let pos = 0;
  for (const nome of PARTES_DO_MODELO) { const r = await fetch(endereco(nome)); if (!r.ok) throw new Error(`Falta uma parte do modelo (${r.status})`); modelo.set(new Uint8Array(await r.arrayBuffer()), pos); pos += PESADOS[nome][0]; }
  return ort.InferenceSession.create(modelo, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
}

async function separar(rgba, w, h) {
  const n = LADO * LADO, entrada = new Float32Array(3 * n);
  for (let c = 0; c < 3; c++) { const v = redimensionar(rgba, w, h, LADO, LADO, { passo: 4, canal: c }); for (let i = 0; i < n; i++) entrada[c * n + i] = (v[i] / 255 - MEDIA[c]) / DESVIO[c]; }
  const s = await sessao, saida = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', entrada, [1, 3, LADO, LADO]) }))[s.outputNames[0]];
  return redimensionar(saida.data, LADO, LADO, w, h, { cubico: true });
}

async function tratar({ rgba, w, h, foto, rosto }) {
  const t0 = performance.now(), mascara = await separar(rgba, w, h), t1 = performance.now(), r = recortar({ rgba, mascara, w, h, foto, rosto });
  const tela = new OffscreenCanvas(w, h); tela.getContext('2d').putImageData(new ImageData(r.camada, w, h), 0, 0);
  const camada = await tela.convertToBlob({ type: 'image/png' }), mini = new OffscreenCanvas(450, 600), { lados, faixa, giro, topoCortado, colada } = r;
  desenhar(mini.getContext('2d', { willReadFrequently: true }), prepararCamada(tela, lados, faixa), { matriz: r.posicao, giro, brilho: 1 });
  return { camada, lados, faixa, matriz: r.posicao, giro, topoCortado, colada, depois: await mini.convertToBlob({ type: 'image/webp', quality: 0.9 }), tempos: { modelo: t1 - t0, recorte: performance.now() - t1 } };
}

let fila = Promise.resolve();
onmessage = ({ data: { pedido, ...dados } }) => { fila = fila.then(async () => {
  try { await (sessao ??= ligar()); postMessage({ pedido, resposta: dados.ligar ? { nucleos: nucleos() } : await tratar(dados) }); }
  catch (erro) { postMessage({ pedido, erro: String(erro?.message ?? erro) }); }
}); };

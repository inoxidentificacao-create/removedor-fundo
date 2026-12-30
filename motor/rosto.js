// Acha os rostos e mede cada um: olhos, queixo, inclinação e o quanto está virado de lado. Roda dentro do computador.
import { FaceLandmarker } from '../terceiros/mediapipe/vision_bundle.mjs';
import fabrica from '../terceiros/mediapipe/vision_wasm_module_internal.js';
import { endereco } from './pesados.js';

// A biblioteca apaga esta referência cada vez que liga um detector. Aqui são dois, o do rosto e o da silhueta, então ela é posta de novo.
export function mediapipe() { self.ModuleFactory = fabrica; return { wasmBinaryPath: endereco('terceiros/mediapipe/vision_wasm_module_internal.wasm') }; }

let detector;
export async function ligar() {
  detector ??= FaceLandmarker.createFromOptions(mediapipe(),
    { baseOptions: { modelAssetPath: endereco('modelo/face_landmarker.task'), delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 8, minFaceDetectionConfidence: 0.4, minFacePresenceConfidence: 0.4, outputFacialTransformationMatrixes: true });
  return detector;
}

// Rostos em pixels da imagem recebida, do maior para o menor.
async function olhar(tela) {
  const r = (await ligar()).detect(tela), graus = 180 / Math.PI;
  return r.faceLandmarks.map((pontos, i) => {
    const p = pontos.map(q => [q.x * tela.width, q.y * tela.height]), meio = (a, b) => { let x = 0, y = 0; for (let k = a; k < b; k++) { x += p[k][0]; y += p[k][1]; } return [x / (b - a), y / (b - a)]; };
    const d = meio(468, 473), e = meio(473, 478), m = r.facialTransformationMatrixes[i].data, xs = p.map(q => q[0]), ys = p.map(q => q[1]); // m vem em colunas
    return {
      olhos: [(d[0] + e[0]) / 2, (d[1] + e[1]) / 2], queixo: p[152], distOlhos: Math.hypot(e[0] - d[0], e[1] - d[1]), giro: Math.atan2(e[1] - d[1], e[0] - d[0]) * graus,
      virado: Math.atan2(-m[2], Math.hypot(m[0], m[1])) * graus, caixa: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    };
  }).sort((a, b) => b.distOlhos - a.distOlhos);
}

// copiar(x, y, w, h, teto) devolve uma tela com esse pedaço da foto, reduzida para no máximo "teto" pixels.
export async function acharRosto(copiar, largura, altura) {
  const tentar = async (x, y, w, h) => {
    const tela = copiar(x, y, w, h, 1280), k = w / tela.width, r = (await olhar(tela))[0], pt = ([a, b]) => [a * k + x, b * k + y];
    return r && { ...r, olhos: pt(r.olhos), queixo: pt(r.queixo), distOlhos: r.distOlhos * k, caixa: [...pt(r.caixa.slice(0, 2)), ...pt(r.caixa.slice(2))] };
  };
  const direto = await tentar(0, 0, largura, altura);
  if (direto) return direto;
  for (const parte of [0.6, 0.4, 0.28]) { // rosto pequeno na foto: procura em janelas
    const w = Math.trunc(largura * parte), h = Math.trunc(altura * parte); let maior = null;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) { const r = await tentar(Math.trunc((largura - w) * i / 3), Math.trunc((altura - h) * j / 4), w, h); if (r && (!maior || r.distOlhos > maior.distOlhos)) maior = r; }
    if (maior) return maior;
  }
  return null;
}

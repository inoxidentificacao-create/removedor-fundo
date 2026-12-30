// Silhueta rápida da pessoa, em centésimos de segundo. Serve só para sugerir o quadro antes do recorte; quem recorta de verdade é o modelo grande.
import { ImageSegmenter } from '../terceiros/mediapipe/vision_bundle.mjs';
import { endereco } from './pesados.js';
import { mediapipe } from './rosto.js';

let separador;
export async function ligar() {
  separador ??= ImageSegmenter.createFromOptions(mediapipe(),
    { baseOptions: { modelAssetPath: endereco('modelo/selfie_segmenter.tflite'), delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true });
  return separador;
}

// Quanto cada ponto da tela parece ser pessoa, de 0 a 1.
export async function silhueta(tela) {
  const r = (await ligar()).segment(tela), alfa = r.confidenceMasks[0].getAsFloat32Array().slice();
  r.close(); return alfa;
}

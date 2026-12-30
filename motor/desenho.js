// Desenha a pessoa recortada no quadro 3x4. A prévia e o arquivo final passam por aqui, então o que se vê é o que se baixa.
import { SAIDA, clarear } from './recorte.js';
import { tamanhoFisicoJpg, tamanhoFisicoPng } from './saida.js';

// Guarda duas versões: a normal e uma com a borda da foto em rampa, usada quando a foto gira (senão o resíduo da borda vira um risco).
export function prepararCamada(imagem, lados, faixa) { let girada; return { normal: imagem, get girada() { return girada ??= comRampa(imagem, lados, faixa); } }; }
function comRampa(imagem, lados, faixa) {
  const { width: w, height: h } = imagem, girada = new OffscreenCanvas(w, h), g = girada.getContext('2d');
  g.drawImage(imagem, 0, 0); g.globalCompositeOperation = 'destination-out';
  const rampa = (x0, y0, x1, y1, ...area) => { const r = g.createLinearGradient(x0, y0, x1, y1); r.addColorStop(0, '#000'); r.addColorStop(1, '#0000'); g.fillStyle = r; g.fillRect(...area); };
  if (lados.esquerda) rampa(0, 0, faixa, 0, 0, 0, faixa, h);
  if (lados.direita) rampa(w, 0, w - faixa, 0, w - faixa, 0, faixa, h);
  if (lados.topo) rampa(0, 0, 0, faixa, 0, 0, w, faixa);
  if (lados.base) rampa(0, h, 0, h - faixa, 0, h - faixa, w, faixa);
  return girada;
}

export function desenhar(g, camada, { matriz: [a, b, c, d, e, f], giro, brilho }, branco = false) {
  const { width: W, height: H } = g.canvas, k = W / SAIDA.largura;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
  g.setTransform(a * k, b * k, c * k, d * k, e * k, f * k); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(Math.abs(giro) > 0.05 ? camada.girada : camada.normal, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (brilho !== 1) { const quadro = g.getImageData(0, 0, W, H); clarear(quadro.data, brilho); g.putImageData(quadro, 0, 0); }
  if (branco) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); }
}

// Arquivo final de 900 x 1200, que entra em qualquer programa com 3 x 4 cm.
export async function gerarArquivo(camada, ajuste, branco) {
  const tela = new OffscreenCanvas(SAIDA.largura, SAIDA.altura); desenhar(tela.getContext('2d', { willReadFrequently: true }), camada, ajuste, branco);
  const tipo = branco ? 'image/jpeg' : 'image/png', bytes = new Uint8Array(await (await tela.convertToBlob({ type: tipo, quality: 0.95 })).arrayBuffer());
  return (branco ? tamanhoFisicoJpg : tamanhoFisicoPng)(bytes, 762);
}

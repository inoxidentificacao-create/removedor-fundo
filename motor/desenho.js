// Desenha a pessoa recortada no quadro 3x4. A prévia e o arquivo final passam por aqui, então o que se vê é o que se baixa.
import { alturaDeSaida } from './quadro.js';
import { SAIDA, clarear, juntar } from './recorte.js';
import { tamanhoFisicoJpg, tamanhoFisicoPng } from './saida.js';

// Imagem pronta para desenhar: a pessoa recortada ou a própria foto, antes do recorte. "lugar" leva os pontos dela para a foto original.
// A pessoa recortada tem duas versões: a normal e uma com a borda da foto em rampa, usada quando a foto gira (senão o resíduo da borda vira um risco).
export function prepararCamada(imagem, lugar, lados, faixa) { let girada; return { lugar, normal: imagem, get girada() { return girada ??= lados ? comRampa(imagem, lados, faixa) : imagem; } }; }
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

// "onde" é o lugar do quadro na tela: ela inteira na prévia e no arquivo, só o meio na janela de enquadrar.
export function desenhar(g, camada, { matriz, giro, brilho }, branco = false, onde = [0, 0, g.canvas.width, g.canvas.height]) {
  const [x, y, w, h] = onde;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.beginPath(); g.rect(...onde); g.clip(); g.clearRect(...onde);
  g.setTransform(...juntar([w / SAIDA.largura, 0, 0, h / SAIDA.altura, x, y], juntar(matriz, camada.lugar))); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(Math.abs(giro) > 0.05 ? camada.girada : camada.normal, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (brilho !== 1) { const quadro = g.getImageData(...onde); clarear(quadro.data, brilho); g.putImageData(quadro, x, y); }
  if (branco) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(...onde); }
  g.restore();
}

// Arquivo final em 3 x 4 cm. Tem de 900 x 1200 a 1800 x 2400 pontos, conforme o que a foto traz dentro do quadro: nada de nitidez é jogado fora.
// JPG com qualidade 1 porque abaixo disso o navegador guarda só um quarto das cores e borra o contorno do cabelo.
export async function gerarArquivo(camada, ajuste, branco) {
  const altura = alturaDeSaida(ajuste.matriz, 1 / camada.lugar[0]), tela = new OffscreenCanvas(altura * 0.75, altura); desenhar(tela.getContext('2d', { willReadFrequently: true }), camada, ajuste, branco);
  const bytes = new Uint8Array(await (await tela.convertToBlob({ type: branco ? 'image/jpeg' : 'image/png', quality: 1 })).arrayBuffer());
  return (branco ? tamanhoFisicoJpg : tamanhoFisicoPng)(bytes, altura * 0.635);
}

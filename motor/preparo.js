// Primeira etapa, fora da tela para não travar: abre a foto, tira tarjas, acha o rosto e separa a região que vai para o modelo.
import { abrirImagem, TETO } from './arquivos.js';
import { acharRosto, ligar } from './rosto.js';
import { quadroIdeal, redimensionar, regiao } from './recorte.js';
import { semTarjas } from './tarjas.js';

const TRABALHO = 1800; // altura máxima da região: sobra para uma saída de 1200 pontos
const tela = (w, h) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return [c, g]; };

async function preparar({ arquivo, imagem, soMiniatura }) {
  imagem ??= await abrirImagem(arquivo);
  const [mini, m] = tela(...cabe(imagem.width, imagem.height, 480)); m.fillStyle = '#fff'; m.fillRect(0, 0, mini.width, mini.height); m.drawImage(imagem, 0, 0, mini.width, mini.height);
  const antes = await mini.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  if (soMiniatura) { imagem.close(); return { antes }; }
  const k = Math.min(1, TETO / Math.max(imagem.width, imagem.height)), W = Math.max(1, Math.round(imagem.width * k)), H = Math.max(1, Math.round(imagem.height * k)), [foto, g] = tela(W, H);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(imagem, 0, 0, W, H); imagem.close();
  const [bx, by, bx1, by1] = semTarjas(g.getImageData(0, 0, W, H).data, W, H), w = bx1 - bx, h = by1 - by;
  const copiar = (x, y, cw, ch, teto) => { const e = Math.min(1, teto / Math.max(cw, ch)), [c, q] = tela(Math.max(1, Math.round(cw * e)), Math.max(1, Math.round(ch * e))); q.drawImage(foto, bx + x, by + y, cw, ch, 0, 0, c.width, c.height); return c; };

  const r = await acharRosto(copiar, w, h), [x0, y0, x1, y1] = r ? regiao(r, w, h) : [0, 0, w, h], rw = x1 - x0, rh = y1 - y0;
  const e = Math.min(1, TRABALHO / Math.max(rw, rh)), lw = Math.round(rw * e), lh = Math.round(rh * e); let rgba = g.getImageData(bx + x0, by + y0, rw, rh).data;
  if (e < 1) { const canais = [0, 1, 2].map(canal => redimensionar(rgba, rw, rh, lw, lh, { passo: 4, canal })); rgba = new Uint8ClampedArray(4 * lw * lh); for (let i = 0; i < lw * lh; i++) { rgba[4 * i] = canais[0][i]; rgba[4 * i + 1] = canais[1][i]; rgba[4 * i + 2] = canais[2][i]; rgba[4 * i + 3] = 255; } }

  const medidas = { rostoEncontrado: !!r, viradoGraus: 0, pontosPorPolegada: 300, luzDoRosto: 255 };
  if (r) { const q = quadroIdeal(r); Object.assign(medidas, { viradoGraus: r.virado, pontosPorPolegada: Math.min(q[3] - q[1], h) / k / (4 / 2.54), luzDoRosto: luz(copiar, r.caixa, w, h) }); }
  return {
    rgba, w: lw, h: lh, medidas, antes, foto: { x: x0 * e, y: y0 * e, largura: w * e, altura: h * e },
    rosto: r && { olhos: [(r.olhos[0] - x0) * e, (r.olhos[1] - y0) * e], queixo: [(r.queixo[0] - x0) * e, (r.queixo[1] - y0) * e], distOlhos: r.distOlhos * e, giro: r.giro },
  };
}
const cabe = (w, h, teto) => { const e = Math.min(1, teto / Math.max(w, h)); return [Math.max(1, Math.round(w * e)), Math.max(1, Math.round(h * e))]; };

// Luz média no miolo do rosto, de 0 a 255.
function luz(copiar, [x0, y0, x1, y1], w, h) {
  const a = Math.max(0, x0 + 0.2 * (x1 - x0)), b = Math.max(0, y0 + 0.2 * (y1 - y0)), c = copiar(a, b, Math.max(1, Math.min(w, x0 + 0.8 * (x1 - x0)) - a), Math.max(1, Math.min(h, y0 + 0.9 * (y1 - y0)) - b), 128);
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0;
  for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return 4 * s / d.length;
}

let fila = Promise.resolve();
onmessage = ({ data: { pedido, ...dados } }) => { fila = fila.then(async () => {
  try { if (dados.ligar) { await ligar(); postMessage({ pedido, resposta: true }); } else { const resposta = await preparar(dados); postMessage({ pedido, resposta }, resposta.rgba ? [resposta.rgba.buffer] : []); } }
  catch (erro) { postMessage({ pedido, erro: String(erro?.message ?? erro) }); }
}); };

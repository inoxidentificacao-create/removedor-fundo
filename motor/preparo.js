// Fora da tela, para não travar. São dois pedidos por foto:
//   medir    abre a foto, tira tarjas, acha o rosto e sugere o quadro. O fundo continua lá.
//   separar  depois da autorização, volta à foto original e entrega a parte que vai ser recortada, com todos os pontos dela.
// As medidas que entram e saem daqui são sempre em pontos da foto original.
import { abrirImagem, TETO } from './arquivos.js';
import { desenhar, prepararCamada } from './desenho.js';
import { redimensionar } from './filtros.js';
import { area, escalaDaCamada } from './quadro.js';
import { juntar, quadroIdeal, regiao, SAIDA, sugerir } from './recorte.js';
import { acharRosto, ligar as ligarRosto } from './rosto.js';
import { silhueta, ligar as ligarSilhueta } from './silhueta.js';
import { semTarjas } from './tarjas.js';

const TRABALHO = 1800; // tamanho máximo em que a máscara é feita: além disso ela não melhora
function tela(w, h) { const c = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); return [c, g]; }
const caber = (w, h, teto) => Math.min(1, teto / Math.max(w, h));
function miniatura(imagem) { const { width: w, height: h } = imagem, e = caber(w, h, 480), [c, g] = tela(w * e, h * e); g.drawImage(imagem, 0, 0, c.width, c.height); return c.convertToBlob({ type: 'image/jpeg', quality: 0.85 }); }

async function medir(imagem) {
  const { width: L, height: A } = imagem, antes = await miniatura(imagem), k = caber(L, A, TETO), [foto, g] = tela(L * k, A * k);
  g.drawImage(imagem, 0, 0, foto.width, foto.height); imagem.close();
  const [bx, by, bx1, by1] = semTarjas(g.getImageData(0, 0, foto.width, foto.height).data, foto.width, foto.height), w = bx1 - bx, h = by1 - by, util = [Math.ceil(bx / k), Math.ceil(by / k), Math.floor(bx1 / k), Math.floor(by1 / k)];
  const copiar = (x, y, cw, ch, teto) => { const e = caber(cw, ch, teto), [c, q] = tela(cw * e, ch * e); q.drawImage(foto, bx + x, by + y, cw, ch, 0, 0, c.width, c.height); return c; };

  // Quadro sugerido: a silhueta sai da mesma região em volta do rosto que depois vai para o modelo.
  const r = await acharRosto(copiar, w, h), volta = r ? regiao(r, w, h) : [0, 0, w, h], [x0, y0, x1, y1] = volta, perto = copiar(x0, y0, x1 - x0, y1 - y0, 768), e = perto.width / (x1 - x0);
  const s = sugerir(await silhueta(perto), perto.width, perto.height, r && { olhos: [(r.olhos[0] - x0) * e, (r.olhos[1] - y0) * e], queixo: [(r.queixo[0] - x0) * e, (r.queixo[1] - y0) * e], distOlhos: r.distOlhos * e, giro: r.giro }, { x: x0 * e, y: y0 * e, largura: w * e, altura: h * e });
  const matriz = juntar(s.matriz, [e * k, 0, 0, e * k, -(bx + x0) * e, -(by + y0) * e]), doQuadro = area(matriz, util, 1), naFoto = (v, i) => (v + (i % 2 ? by : bx)) / k;
  const sugestao = { matriz, giro: s.giro, area: volta.map((v, i) => i < 2 ? Math.max(util[i], Math.min(doQuadro[i], Math.floor(naFoto(v, i)))) : Math.min(util[i], Math.max(doQuadro[i], Math.ceil(naFoto(v, i))))) };

  // Versão da foto para a janela de enquadrar: nítida no quadro, sem ocupar a memória da foto inteira.
  const alturaNoQuadro = SAIDA.altura / Math.hypot(matriz[0], matriz[1]), ev = Math.min(1, 2600 / Math.max(L, A), Math.max(1600 / Math.max(L, A), 1000 / alturaNoQuadro)), larga = util[2] - util[0], alta = util[3] - util[1];
  const [vista, v] = tela(larga * ev, alta * ev); v.drawImage(foto, bx, by, w, h, 0, 0, vista.width, vista.height);
  const lugar = [larga / vista.width, 0, 0, alta / vista.height, util[0], util[1]], mini = new OffscreenCanvas(450, 600); desenhar(mini.getContext('2d', { willReadFrequently: true }), prepararCamada(vista, lugar), { matriz, giro: s.giro, brilho: 1 }, true);

  const medidas = { rostoEncontrado: !!r, viradoGraus: 0, pontosPorPolegada: 300, luzDoRosto: 255, topoCortado: s.topoCortado, coladaNaCamera: s.colada, inclinacaoRestante: r ? r.giro - s.giro : 0 };
  if (r) { const q = quadroIdeal(r); Object.assign(medidas, { viradoGraus: r.virado, pontosPorPolegada: Math.min(q[3] - q[1], h) / k / (4 / 2.54), luzDoRosto: luz(copiar, r.caixa, w, h) }); }
  const ponto = ([x, y]) => [(x + bx) / k, (y + by) / k];
  return {
    antes, largura: L, altura: A, util, sugestao, medidas, rosto: r && { olhos: ponto(r.olhos), queixo: ponto(r.queixo), distOlhos: r.distOlhos / k, giro: r.giro },
    vista: { imagem: await vista.convertToBlob({ type: 'image/jpeg', quality: 0.92 }), lugar }, noQuadro: await mini.convertToBlob({ type: 'image/webp', quality: 0.9 }),
  };
}

// Luz média no miolo do rosto, de 0 a 255.
function luz(copiar, [x0, y0, x1, y1], w, h) {
  const a = Math.max(0, x0 + 0.2 * (x1 - x0)), b = Math.max(0, y0 + 0.2 * (y1 - y0)), c = copiar(a, b, Math.max(1, Math.min(w, x0 + 0.8 * (x1 - x0)) - a), Math.max(1, Math.min(h, y0 + 0.9 * (y1 - y0)) - b), 128);
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0;
  for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return 4 * s / d.length;
}

function reduzir({ rgba, w, h }, e) {
  const W = Math.round(w * e), H = Math.round(h * e), saida = new Uint8ClampedArray(4 * W * H).fill(255);
  for (let canal = 0; canal < 3; canal++) { const v = redimensionar(rgba, w, h, W, H, { passo: 4, canal }); for (let i = 0; i < v.length; i++) saida[4 * i + canal] = v[i]; }
  return { rgba: saida, w: W, h: H };
}

function separar(imagem, { parte, util, matriz, giro, rosto }) {
  const [x0, y0, x1, y1] = parte, rw = x1 - x0, rh = y1 - y0, [, g] = tela(rw, rh), escala = escalaDaCamada(matriz, parte);
  g.drawImage(imagem, -x0, -y0); imagem.close();
  let grande = { rgba: g.getImageData(0, 0, rw, rh).data, w: rw, h: rh }; if (escala < 1) grande = reduzir(grande, escala);
  const e = caber(grande.w, grande.h, TRABALHO), pequena = e < 1 ? reduzir(grande, e) : grande, ex = pequena.w / rw, ey = pequena.h / rh, ponto = ([x, y]) => [(x - x0) * ex, (y - y0) * ey];
  return {
    ...pequena, grande: e < 1 ? grande : undefined, lugar: [rw / grande.w, 0, 0, rh / grande.h, x0, y0], quadro: { matriz: juntar(matriz, [1 / ex, 0, 0, 1 / ey, x0, y0]), giro },
    foto: { x: (x0 - util[0]) * ex, y: (y0 - util[1]) * ey, largura: (util[2] - util[0]) * ex, altura: (util[3] - util[1]) * ey }, rosto: rosto && { ...rosto, olhos: ponto(rosto.olhos), queixo: ponto(rosto.queixo), distOlhos: rosto.distOlhos * ex },
  };
}

async function atender({ tarefa, arquivo, imagem, ...dados }) {
  if (tarefa === 'ligar') { await ligarRosto(); await ligarSilhueta(); return true; } // um de cada vez: a biblioteca não liga os dois juntos
  imagem ??= await abrirImagem(arquivo);
  if (tarefa === 'miniatura') { const antes = await miniatura(imagem); imagem.close(); return { antes }; }
  return tarefa === 'medir' ? medir(imagem) : separar(imagem, dados);
}

let fila = Promise.resolve();
onmessage = ({ data: { pedido, ...dados } }) => { fila = fila.then(async () => {
  try { const resposta = await atender(dados); postMessage({ pedido, resposta }, [resposta.rgba?.buffer, resposta.grande?.rgba.buffer].filter(Boolean)); }
  catch (erro) { postMessage({ pedido, erro: String(erro?.message ?? erro) }); }
}); };

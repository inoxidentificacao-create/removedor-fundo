// O quadro 3x4 em cima da foto original: onde ele está, que parte da foto vai para o modelo e se o recorte já feito ainda serve.
// A matriz leva pontos da foto para a saída de referência, de 900 x 1200. "util" é a foto sem as tarjas: [x0, y0, x1, y1].
import { aplicar, inverter, juntar, SAIDA } from './recorte.js';

const { largura: L, altura: A } = SAIDA, MAIOR = 2400; // altura do maior arquivo
const limitar = (v, min, max) => Math.min(max, Math.max(min, v)), zoomDe = m => Math.hypot(m[0], m[1]);
export const cantos = matriz => { const volta = inverter(matriz); return [[0, 0], [L, 0], [L, A], [0, A]].map(([x, y]) => aplicar(volta, x, y)); };
const caixa = matriz => { const p = cantos(matriz), xs = p.map(q => q[0]), ys = p.map(q => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };

// Parte da foto que vai para o modelo: o quadro com uma folga em volta, para sobrar foto recortada quando se ajusta depois.
export function area(matriz, util, folga = 1.4) {
  const [x0, y0, x1, y1] = caixa(matriz), dx = (x1 - x0) * (folga - 1) / 2, dy = (y1 - y0) * (folga - 1) / 2;
  return [Math.max(util[0], Math.floor(x0 - dx)), Math.max(util[1], Math.floor(y0 - dy)), Math.min(util[2], Math.ceil(x1 + dx)), Math.min(util[3], Math.ceil(y1 + dy))];
}

// O que está no quadro já foi recortado? Do lado em que a foto acaba não há mais nada para recortar.
export function cobre(feita, matriz, util) {
  const q = caixa(matriz), sobra = 0.004 * A / zoomDe(matriz);
  return [0, 1].every(i => q[i] >= feita[i] - sobra || feita[i] <= util[i]) && [2, 3].every(i => q[i] <= feita[i] + sobra || feita[i] >= util[i]);
}

// Tamanho da camada recortada em relação à foto. Só reduz o que passaria do maior arquivo ou do que a memória aguenta.
export const escalaDaCamada = (matriz, [x0, y0, x1, y1]) => Math.min(1, MAIOR * zoomDe(matriz) / A, 4096 / Math.max(x1 - x0, y1 - y0));

// O arquivo sai no primeiro tamanho em que cabem todos os pontos que a foto tem dentro do quadro.
export const alturaDeSaida = (matriz, escala) => [1200, 1600, 2000].find(h => A / zoomDe(matriz) * escala <= h * 1.05) ?? MAIOR;

// Zoom em relação à matriz dada: vai pelo menos até a metade, e até a foto inteira caber no quadro.
export const zoomMinimo = (matriz, [x0, y0, x1, y1]) => Math.min(0.5, Math.min(L / (x1 - x0), A / (y1 - y0)) / zoomDe(matriz));

// Segura a foto quando ela é arrastada para longe: o centro do quadro fica sempre em cima dela.
export function prender(matriz, [x0, y0, x1, y1]) {
  const [cx, cy] = aplicar(inverter(matriz), L / 2, A / 2), x = limitar(cx, x0, x1), y = limitar(cy, y0, y1);
  if (x === cx && y === cy) return matriz;
  const [px, py] = aplicar(matriz, x, y); return juntar([1, 0, 0, 1, L / 2 - px, A / 2 - py], matriz);
}

// Pessoa desenhada por contas (elipses). Nenhum teste deste repositório usa foto de gente de verdade.
export function pessoa({ w, h, cx, cy, rx, ry, by, bw }) {
  const a = new Float32Array(w * h), bh = h - by + 40;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cabeca = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
    const corpo = ((x - cx) / bw) ** 2 + ((y - (by + bh)) / bh) ** 2 <= 1;
    const pescoco = Math.abs(x - cx) <= rx * 0.45 && y >= cy && y <= by + 30;
    if (cabeca || corpo || pescoco) a[y * w + x] = 1;
  }
  return a;
}
export function rostoDe({ cx, cy, rx, ry }, giro = 0) {
  return { olhos: [cx, cy - ry * 0.05], queixo: [cx, cy + ry * 0.95], distOlhos: rx * 0.85, giro };
}

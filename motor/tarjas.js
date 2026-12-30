// Tarjas lisas em volta da foto: a preta dos prints de tela e a branca das páginas escaneadas.
// Devolve [x0, y0, x1, y1] do que é foto de verdade. Só corta quando a passagem da tarja para a foto é brusca.
export function semTarjas(rgba, w, h) {
  const luz = i => (rgba[4 * i] + rgba[4 * i + 1] + rgba[4 * i + 2]) / 3;
  const tarja = (n, m, posicao) => { // n linhas de m pontos, da borda para dentro
    let maior = 0;
    for (const preta of [true, false]) {
      let k = 0, falhas = 0;
      for (let i = 0; i < Math.trunc(n * 0.45); i++) {
        let lisos = 0; for (let j = 0; j < m; j++) { const v = luz(posicao(i, j)); if (preta ? v < 14 : v > 247) lisos++; }
        if (lisos / m > 0.9) { k = i + 1; falhas = 0; } else if (++falhas > Math.max(2, Math.trunc(0.05 * n))) break; // aceita a barra do celular dentro da tarja
      }
      if (k < 2) continue;
      const a = Math.min(n - 1, k + 3), b = Math.min(n, k + 9); let bruscos = 0;
      for (let j = 0; j < m; j++) { let s = 0; for (let i = a; i < b; i++) s += luz(posicao(i, j)); if (Math.abs(s / (b - a) - (preta ? 0 : 255)) > (preta ? 14 : 9)) bruscos++; }
      if (bruscos / m > 0.55) maior = Math.max(maior, k + 2);
    }
    return maior;
  };
  const topo = tarja(h, w, (i, j) => i * w + j), base = tarja(h, w, (i, j) => (h - 1 - i) * w + j), n = h - topo - base;
  const esquerda = tarja(w, n, (i, j) => (topo + j) * w + i), direita = tarja(w, n, (i, j) => (topo + j) * w + w - 1 - i);
  return [esquerda, topo, w - direita, h - base];
}

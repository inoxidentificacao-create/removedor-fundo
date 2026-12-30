// Borda fina. O modelo entrega o cabelo como um borrão. Onde a cor do cabelo é bem diferente da cor do fundo, a própria foto mostra onde termina cada fio.
// É o filtro guiado (He, Sun e Tang), uma conta clássica sobre as cores da foto: nada é inventado. Roupa, miolo e cabelo em fundo parecido ficam como o modelo entregou.
import { media, redimensionar } from './filtros.js';

const LADO = 900, FOLGA = 1e-4; // a medida é feita na foto reduzida; os fios vêm depois, da foto grande
const subir = (v, a, b) => { const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return t * t * (3 - 2 * t); };

// Em cada ponto: como a cor vira pessoa ou fundo ali em volta (a e b), o quanto confiar nisso (peso) e até onde a máscara crua deixa ir (de, ate).
export function medirBorda(rgba, alfa, w, h) {
  const e = Math.min(1, LADO / Math.max(w, h)), W = Math.max(2, Math.round(w * e)), H = Math.max(2, Math.round(h * e)), n = W * H, maior = Math.max(W, H), raio = Math.max(2, Math.round(maior * 0.0045)), alcance = Math.max(1, Math.round(maior * 0.0022));
  const p = e < 1 ? redimensionar(alfa, w, h, W, H) : alfa, cor = [0, 1, 2].map(canal => { const c = redimensionar(rgba, w, h, W, H, { passo: 4, canal }); for (let i = 0; i < n; i++) c[i] /= 255; return c; });
  const meio = new Float32Array(n), v = new Float32Array(n), borrar = conta => { const saida = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = conta(i); media(v, W, H, raio, saida, meio); return saida; };
  const [R, G, B] = cor, mP = borrar(i => p[i]), mole = borrar(i => 4 * p[i] * (1 - p[i])), [mR, mG, mB] = cor.map(c => borrar(i => c[i])), [pR, pG, pB] = cor.map(c => borrar(i => c[i] * p[i]));
  const [RR, RG, RB, GG, GB, BB] = [[R, R], [R, G], [R, B], [G, G], [G, B], [B, B]].map(([c, d]) => borrar(i => c[i] * d[i])), a = [0, 1, 2, 3].map(() => new Float32Array(n)), peso = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = mR[i], g = mG[i], b = mB[i], q = mP[i], cr = pR[i] - r * q, cg = pG[i] - g * q, cb = pB[i] - b * q;
    const rr = RR[i] - r * r + FOLGA, rg = RG[i] - r * g, rb = RB[i] - r * b, gg = GG[i] - g * g + FOLGA, gb = GB[i] - g * b, bb = BB[i] - b * b + FOLGA;
    const k0 = gg * bb - gb * gb, k1 = rb * gb - rg * bb, k2 = rg * gb - rb * gg, k3 = rr * bb - rb * rb, k4 = rg * rb - rr * gb, k5 = rr * gg - rg * rg, det = rr * k0 + rg * k1 + rb * k2;
    const x = (k0 * cr + k1 * cg + k2 * cb) / det, y = (k1 * cr + k3 * cg + k4 * cb) / det, z = (k2 * cr + k4 * cg + k5 * cb) / det;
    a[0][i] = x; a[1][i] = y; a[2][i] = z; a[3][i] = q - x * r - y * g - z * b;
    const f = 1 / (q + 1e-4), o = 1 / (1 - q + 1e-4), contraste = Math.hypot(pR[i] * f - (r - pR[i]) * o, pG[i] * f - (g - pG[i]) * o, pB[i] * f - (b - pB[i]) * o);
    const limpo = 1 - subir(Math.hypot(x, y, z), 2.5, 4.5); // cor de cabelo quase igual à do fundo exige um ganho alto, e ganho alto transforma o grão da foto em pintas no fio
    peso[i] = Math.max(subir(contraste, 0.12, 0.26), subir(contraste, 0.06, 0.14) * limpo) * subir(mole[i], 0.26, 0.42);
  }
  return { w: W, h: H, mapas: [...a.map(m => borrar(i => m[i])), peso, extremo(p, W, H, alcance, Math.min), extremo(p, W, H, alcance, Math.max)] };
}

// Menor (ou maior) valor numa janela quadrada.
function extremo(p, w, h, r, qual) {
  const lado = new Float32Array(w * h), saida = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = p[y * w + x]; for (let j = Math.max(0, x - r); j <= Math.min(w - 1, x + r); j++) v = qual(v, p[y * w + j]); lado[y * w + x] = v; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = lado[y * w + x]; for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++) v = qual(v, lado[j * w + x]); saida[y * w + x] = v; }
  return saida;
}

export function afinar(rgba, alfa, w, h, { w: W, h: H, mapas: [ar, ag, ab, b, peso, de, ate] } = medirBorda(rgba, alfa, w, h)) {
  const saida = alfa.slice(), coluna = new Int32Array(w), parte = new Float32Array(w), lugar = (i, n, N) => Math.min(N - 1.001, Math.max(0, (i + 0.5) * N / n - 0.5));
  for (let x = 0; x < w; x++) { const u = lugar(x, w, W); coluna[x] = u; parte[x] = u - coluna[x]; }
  for (let y = 0; y < h; y++) {
    const v = lugar(y, h, H), linha = Math.trunc(v), q = v - linha;
    for (let x = 0; x < w; x++) {
      const i = linha * W + coluna[x], p = parte[x], ler = m => (m[i] * (1 - p) + m[i + 1] * p) * (1 - q) + (m[i + W] * (1 - p) + m[i + W + 1] * p) * q, k = ler(peso);
      if (k <= 0) continue;
      const o = y * w + x, j = 4 * o, bruto = (ler(ar) * rgba[j] + ler(ag) * rgba[j + 1] + ler(ab) * rgba[j + 2]) / 255 + ler(b), certo = Math.min(1, Math.max(0, (bruto - 0.06) / 0.88));
      saida[o] = alfa[o] * (1 - k) + Math.min(ler(ate), Math.max(ler(de), 0.95 * subir(alfa[o], 0.75, 1), certo)) * k; // onde o modelo tem certeza, um reflexo no cabelo não abre buraco
    }
  }
  return saida;
}

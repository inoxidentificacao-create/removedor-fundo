// Contas de imagem usadas pelo recorte: mudar de tamanho, suavizar e tirar a média em volta de cada ponto.
// Fora do limite da imagem, a conta usa a própria imagem espelhada.
const refletir = (i, n) => { if (n === 1) return 0; const p = 2 * (n - 1); i = ((i % p) + p) % p; return i < n ? i : p - i; };

function pesos(de, para, cubico) {
  const escala = de / para, largo = Math.max(1, escala), alcance = (cubico ? 2 : 1) * largo, n = Math.ceil(alcance) * 2 + 1;
  const inicio = new Int32Array(para), fim = new Int32Array(para), p = new Float32Array(para * n);
  const curva = cubico ? x => x < 1 ? (1.5 * x - 2.5) * x * x + 1 : x < 2 ? ((2.5 - 0.5 * x) * x - 4) * x + 2 : 0 : x => Math.max(0, 1 - x);
  for (let i = 0; i < para; i++) {
    const c = (i + 0.5) * escala, a = Math.max(0, Math.trunc(c - alcance + 0.5)), b = Math.min(de, Math.trunc(c + alcance + 0.5));
    let soma = 0;
    for (let x = a; x < b; x++) soma += p[i * n + x - a] = curva(Math.abs((x + 0.5 - c) / largo));
    for (let x = a; x < b; x++) p[i * n + x - a] /= soma;
    inicio[i] = a; fim[i] = b;
  }
  return { inicio, fim, p, n };
}

// Muda o tamanho de um canal da imagem levando em conta todos os pixels de origem (reduzir não cria serrilhado).
export function redimensionar(dados, w, h, W, H, { passo = 1, canal = 0, cubico = false } = {}) {
  const px = pesos(w, W, cubico), py = pesos(h, H, cubico), meio = new Float32Array(W * h), saida = new Float32Array(W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
    const a = px.inicio[x], b = px.fim[x], k = x * px.n - a; let s = 0;
    for (let i = a, j = (y * w + a) * passo + canal; i < b; i++, j += passo) s += dados[j] * px.p[k + i];
    meio[y * W + x] = s;
  }
  for (let y = 0; y < H; y++) for (let i = py.inicio[y], k = y * py.n - i; i < py.fim[y]; i++) {
    const p = py.p[k + i];
    for (let x = 0, de = i * W, para = y * W; x < W; x++) saida[para + x] += meio[de + x] * p;
  }
  return saida;
}

export function suavizar(alfa, w, h, sigma) {
  const r = Math.round(sigma * 8 + 1) >> 1, k = new Float32Array(2 * r + 1), meio = new Float32Array(w * h), saida = new Float32Array(w * h), linha = new Float32Array(w + 2 * r);
  let soma = 0;
  for (let i = -r; i <= r; i++) soma += k[i + r] = Math.exp(-i * i / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i] /= soma;
  for (let y = 0; y < h; y++) {
    for (let x = -r; x < w + r; x++) linha[x + r] = alfa[y * w + (x < 0 || x >= w ? refletir(x, w) : x)];
    for (let x = 0; x < w; x++) { let s = 0; for (let i = 0; i < k.length; i++) s += linha[x + i] * k[i]; meio[y * w + x] = s; }
  }
  for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) {
    const de = refletir(y + i, h) * w, p = k[i + r];
    for (let x = 0, para = y * w; x < w; x++) saida[para + x] += meio[de + x] * p;
  }
  return saida;
}

// Média numa janela quadrada de raio r, com soma corrente: o custo não cresce com o tamanho da janela.
export function media(v, w, h, r, saida, meio) {
  const n = 1 / (2 * r + 1), soma = new Float64Array(w), entra = new Int32Array(w), sai = new Int32Array(w);
  for (let x = 0; x < w; x++) { entra[x] = refletir(x + r + 1, w); sai[x] = refletir(x - r, w); }
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let i = -r; i <= r; i++) s += v[o + refletir(i, w)];
    for (let x = 0; x < w; x++) { meio[o + x] = s * n; s += v[o + entra[x]] - v[o + sai[x]]; }
  }
  for (let i = -r; i <= r; i++) for (let x = 0, o = refletir(i, h) * w; x < w; x++) soma[x] += meio[o + x];
  for (let y = 0; y < h; y++) {
    const o = y * w, a = refletir(y + r + 1, h) * w, b = refletir(y - r, h) * w;
    for (let x = 0; x < w; x++) { saida[o + x] = soma[x] * n; soma[x] += meio[a + x] - meio[b + x]; }
  }
}

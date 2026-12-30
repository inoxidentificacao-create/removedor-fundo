// Contas do recorte: só números, sem tela, sem rede e sem modelo, por isso roda igual no navegador e nos testes.
// É a versão em JavaScript do código que gerou as 48 fotos aprovadas no teste de qualidade de 30/12/2026.
//
// Convenções usadas em todo o arquivo:
//   alfa    Float32Array, 0 = fundo, 1 = pessoa
//   rosto   { olhos: [x, y], queixo: [x, y], distOlhos, giro } em pixels da região recortada; null quando nenhum rosto foi achado
//   foto    { x, y, largura, altura }: canto da região dentro da foto e tamanho da foto inteira, para saber quais lados são o limite dela
//   matriz  [a, b, c, d, e, f], a mesma ordem do canvas: x' = a·x + c·y + e   y' = b·x + d·y + f
export const SAIDA = { largura: 900, altura: 1200 };

const limitar = (v, min, max) => v < min ? min : v > max ? max : v;
const refletir = (i, n) => { if (n === 1) return 0; const p = 2 * (n - 1); i = ((i % p) + p) % p; return i < n ? i : p - i; };
export const aplicar = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export const juntar = (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], ...aplicar(p, q[4], q[5])];
export function inverter([a, b, c, d, e, f]) { const k = a * d - b * c; return [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k]; }
export function girarEm(x, y, graus) { const t = graus * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return [c, -s, s, c, x - c * x - s * y, y + s * x - c * y]; }

// ---------- tamanho e suavização ----------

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

function suavizar(alfa, w, h, sigma) {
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
function media(v, w, h, r, saida, meio) {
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

// ---------- máscara ----------

// Mantém só o que está ligado ao rosto principal; pessoa ou objeto solto no fundo sai.
export function manterPessoa(alfa, w, h, rosto) {
  const grupo = new Int32Array(w * h), pilha = new Int32Array(w * h), r = rosto && Math.max(3, Math.trunc(rosto.distOlhos * 0.5));
  const jx0 = rosto ? Math.max(0, Math.trunc(rosto.olhos[0]) - r) : 0, jx1 = rosto ? Math.min(w, Math.trunc(rosto.olhos[0]) + r) : w;
  const jy0 = rosto ? Math.max(0, Math.trunc(rosto.olhos[1]) - r) : 0, jy1 = rosto ? Math.min(h, Math.trunc(rosto.olhos[1]) + r) : h;
  let numero = 0, escolhido = 0, maior = 0;
  const procurar = (x0, y0, x1, y1) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const inicio = y * w + x;
      if (grupo[inicio] || !(alfa[inicio] > 0.35)) continue;
      let topo = 0, dentro = 0; numero++; pilha[topo++] = inicio; grupo[inicio] = numero;
      while (topo) {
        const i = pilha[--topo], X = i % w, Y = (i - X) / w;
        if (X >= x0 && X < x1 && Y >= y0 && Y < y1) dentro++;
        if (X > 0 && !grupo[i - 1] && alfa[i - 1] > 0.35) { grupo[i - 1] = numero; pilha[topo++] = i - 1; }
        if (X < w - 1 && !grupo[i + 1] && alfa[i + 1] > 0.35) { grupo[i + 1] = numero; pilha[topo++] = i + 1; }
        if (Y > 0 && !grupo[i - w] && alfa[i - w] > 0.35) { grupo[i - w] = numero; pilha[topo++] = i - w; }
        if (Y < h - 1 && !grupo[i + w] && alfa[i + w] > 0.35) { grupo[i + w] = numero; pilha[topo++] = i + w; }
      }
      if (dentro > maior) { maior = dentro; escolhido = numero; }
    }
  };
  procurar(jx0, jy0, jx1, jy1);
  if (!escolhido) procurar(0, 0, w, h);
  if (!escolhido) return { alfa: alfa.slice(), removido: 0 };
  const perto = engordar(grupo, escolhido, w, h, Math.max(3, Math.trunc(Math.max(w, h) * 0.012))), saida = new Float32Array(w * h);
  let antes = 0, depois = 0;
  for (let i = 0; i < saida.length; i++) { antes += alfa[i]; if (perto[i]) depois += saida[i] = alfa[i]; }
  return { alfa: saida, removido: (antes - depois) / Math.max(1, antes) };
}

// Marca tudo que está a até r pixels do grupo, para não perder os fios de cabelo em volta dele.
function engordar(grupo, numero, w, h, r) {
  const lado = new Uint8Array(w * h), saida = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0, visto = -1e9; x < w; x++) { if (grupo[o + x] === numero) visto = x; if (x - visto <= r) lado[o + x] = 1; }
    for (let x = w - 1, visto = 1e9; x >= 0; x--) { if (grupo[o + x] === numero) visto = x; if (visto - x <= r) lado[o + x] = 1; }
  }
  const visto = new Int32Array(w).fill(-1e9);
  for (let y = 0; y < h; y++) for (let x = 0, o = y * w; x < w; x++) { if (lado[o + x]) visto[x] = y; if (y - visto[x] <= r) saida[o + x] = 1; }
  visto.fill(1e9);
  for (let y = h - 1; y >= 0; y--) for (let x = 0, o = y * w; x < w; x++) { if (lado[o + x]) visto[x] = y; if (visto[x] - y <= r) saida[o + x] = 1; }
  return saida;
}

// Bem dentro da pessoa não pode haver mancha meio transparente; vãos de verdade, como entre os cachos, continuam.
export function preencherMiolo(alfa, w, h, distOlhos) {
  const d = distanciaAoFundo(alfa, w, h), saida = alfa.slice(), a = 0.06 * distOlhos, b = 0.12 * distOlhos;
  for (let i = 0; i < saida.length; i++) if (alfa[i] > 0.35) saida[i] = Math.max(alfa[i], limitar((Math.sqrt(d[i]) - a) / b, 0, 1));
  return saida;
}

// Distância (ao quadrado) de cada ponto da pessoa até o fundo mais próximo.
function distanciaAoFundo(alfa, w, h) {
  const LONGE = 1e9, d = new Float64Array(w * h), n = Math.max(w, h), base = new Int32Array(n), corte = new Float64Array(n + 1), linha = new Float64Array(n);
  for (let x = 0; x < w; x++) {
    let c = LONGE;
    for (let y = 0; y < h; y++) { const i = y * w + x; c = alfa[i] > 0.35 ? c + 1 : 0; d[i] = c; }
    c = LONGE;
    for (let y = h - 1; y >= 0; y--) { const i = y * w + x; c = alfa[i] > 0.35 ? c + 1 : 0; d[i] = Math.min(d[i], c) ** 2; }
  }
  for (let y = 0; y < h; y++) {
    const o = y * w; let k = 0;
    for (let x = 0; x < w; x++) linha[x] = d[o + x];
    base[0] = 0; corte[0] = -Infinity; corte[1] = Infinity;
    for (let q = 1; q < w; q++) {
      let s;
      do { const v = base[k]; s = (linha[q] + q * q - linha[v] - v * v) / (2 * (q - v)); } while (s <= corte[k] && --k >= 0);
      base[++k] = q; corte[k] = s; corte[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < w; q++) { while (corte[k + 1] < q) k++; d[o + q] = (q - base[k]) ** 2 + linha[base[k]]; }
  }
  return d;
}

// Estima a cor verdadeira da pessoa nas bordas, para o cabelo não carregar o reflexo do fundo antigo.
export function corDaPessoa(rgba, alfa, w, h) {
  const n = w * h, maior = Math.max(w, h), cor = new Float32Array(3 * n), meio = new Float32Array(n), t = new Float32Array(n), A = new Float32Array(n), Fb = new Float32Array(n), Bb = new Float32Array(n), F = new Float32Array(n), B = new Float32Array(n);
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < n; i++) F[i] = B[i] = rgba[4 * i + c];
    for (const r of [Math.max(9, Math.trunc(maior * 0.045)), Math.max(3, Math.trunc(maior * 0.004))]) {
      media(alfa, w, h, r, A, meio);
      for (let i = 0; i < n; i++) t[i] = F[i] * alfa[i];
      media(t, w, h, r, Fb, meio);
      for (let i = 0; i < n; i++) t[i] = B[i] * (1 - alfa[i]);
      media(t, w, h, r, Bb, meio);
      for (let i = 0; i < n; i++) {
        const a = alfa[i], f = Fb[i] / (A[i] + 1e-5), b = Bb[i] / (1 - A[i] + 1e-5);
        F[i] = limitar(f + a * (rgba[4 * i + c] - a * f - (1 - a) * b), 0, 255); B[i] = b;
      }
    }
    for (let i = 0; i < n; i++) cor[3 * i + c] = F[i];
  }
  return cor;
}

// ---------- enquadramento ----------

const medida = r => Math.max(Math.hypot(r.queixo[0] - r.olhos[0], r.queixo[1] - r.olhos[1]), r.distOlhos * 1.05);

// Quadro 3x4 ideal só pelo rosto: olhos a 43% do topo e altura de 3,35 vezes a distância dos olhos ao queixo.
export function quadroIdeal(rosto) {
  const h = 3.35 * medida(rosto), w = h * 0.75, cx = rosto.olhos[0] * 0.6 + rosto.queixo[0] * 0.4, y0 = rosto.olhos[1] - 0.43 * h;
  return [cx - w / 2, y0, cx + w / 2, y0 + h];
}

// Parte da foto que vai para o modelo: o quadro ideal com folga, sem passar dos limites da foto.
export function regiao(rosto, largura, altura, escala = 1.4) {
  const [x0, y0, x1, y1] = quadroIdeal(rosto), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = (x1 - x0) * escala / 2, h = (y1 - y0) * escala / 2;
  return [Math.max(0, cx - w), Math.max(0, cy - h), Math.min(largura, cx + w), Math.min(altura, cy + h)].map(Math.trunc);
}

// Quadro 3x4 final, usando o topo real do cabelo e sem deixar o corpo terminar no ar quando a foto acaba antes.
export function enquadrar(alfa, w, h, rosto, foto) {
  const esq = -foto.x, topoFoto = -foto.y, dir = foto.largura - foto.x; let pe = foto.altura - foto.y;
  if (!rosto) return enquadrarSemRosto(alfa, w, h);
  const [ex, ey] = rosto.olhos, [qx, qy] = rosto.queixo, ec = medida(rosto), tem = (x, y) => alfa[y * w + x] > 0.5;
  const contar = (x0, x1, y0, y1) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (tem(x, y)) n++; return n; };

  const bx0 = Math.trunc(Math.max(0, ex - 1.15 * ec)), bx1 = Math.trunc(Math.min(w, ex + 1.15 * ec)), minimo = Math.max(2, 0.06 * (bx1 - bx0));
  let cabelo = 0; while (cabelo < h && contar(bx0, bx1, cabelo, cabelo + 1) <= minimo) cabelo++;
  if (cabelo === h) cabelo = 0;
  const queixo = Math.max(qy, ey + 0.8 * ec), cabeca = queixo - cabelo, ideal = Math.max(3.2 * ec, cabeca / 0.66), topoCortado = cabelo - topoFoto <= Math.max(2, 0.004 * foto.altura);

  // Centro: meio do rosto com meio da cabeça, para não cortar o volume do cabelo de um lado só.
  const ya = Math.trunc(Math.max(0, cabelo + 0.15 * cabeca)), yb = Math.trunc(Math.min(h, ey + 0.35 * ec)); let cx = 0.55 * ex + 0.45 * qx, c0 = -1, c1 = -1;
  if (yb - ya > 3) for (let x = 0; x < w; x++) if (contar(x, x + 1, ya, yb) / (yb - ya) > 0.35) { if (c0 < 0) c0 = x; c1 = x; }
  if (c0 >= 0) cx += limitar(0.5 * ((c0 + c1) / 2 - cx), -0.35 * ec, 0.35 * ec);

  const encosta = (x0, a, b) => { // a pessoa toca este lado da foto entre as alturas a e b?
    a = Math.trunc(Math.max(0, a)); b = Math.trunc(Math.min(h, b));
    if (b - a < 4) return false;
    let n = 0; for (let y = a; y < b; y++) if (contar(x0, x0 + 3, y, y + 1)) n++;
    return n / (b - a) > 0.03;
  };
  // Pé da foto com tarja ou borda torta: a foto passa a terminar onde o corpo ainda está inteiro.
  const noPe = h >= pe - 1;
  if (noPe) {
    const n = Math.max(6, Math.trunc(0.04 * h)), linhas = Array.from({ length: n }, (_, i) => contar(0, w, h - n + i, h - n + i + 1)), t = linhas.slice(0, Math.max(3, n >> 2)).sort((a, b) => a - b);
    const ref = (t[(t.length - 1) >> 1] + t[t.length >> 1]) / 2;
    if (ref > 0.2 * w && linhas[n - 1] < 0.97 * ref) { let u = n - 1; while (u >= 0 && linhas[u] < 0.99 * ref) u--; if (u >= 0) pe = h - n + u; }
  }
  let nPe = 0; if (noPe) for (let x = 0; x < w; x++) if (contar(x, x + 1, h - 3, h)) nPe++;
  const corpoNoPe = nPe / w > 0.03, alturaUtil = pe - topoFoto;

  const alturas = Array.from({ length: 39 }, (_, i) => ideal * (1 - 0.01 * i)); alturas.push(Math.min(alturaUtil, foto.largura / 0.75)); if (cabeca / alturaUtil > 0.8) alturas.push(alturaUtil);
  let melhor = null;
  for (const H of alturas) {
    const parte = cabeca / H; if (parte > 0.97) continue;
    const W = H * 0.75; let y0 = topoCortado ? topoFoto : cabelo - 0.085 * H * Math.min(1, (1 - parte) / 0.34), falta = 0;
    if (y0 + H > pe && corpoNoPe) { if (!topoCortado && pe - H >= cabelo - 0.16 * H) y0 = pe - H; else falta = y0 + H - pe; }
    const tocaEsq = foto.x <= 1 && encosta(0, y0, y0 + H), tocaDir = w >= dir - 1 && encosta(w - 3, y0, y0 + H);
    for (const dx of [0, .02, -.02, .04, -.04, .06, -.06, .08, -.08, .11, -.11]) {
      const x0 = cx + dx * W - W / 2, x1 = x0 + W; let f = falta;
      if (x0 < esq && tocaEsq) f += esq - x0;
      if (x1 > dir && tocaDir) f += x1 - dir;
      const nota = f / H * 4 + Math.abs(dx) * 0.02 + Math.max(0, 1 - H / ideal) * 0.05 + Math.max(0, parte - 0.8) * 1.5;
      if (!melhor || nota < melhor.nota) melhor = { nota, quadro: [x0, y0, x1, y0 + H], colada: f / H > 0.004 };
    }
  }
  if (!melhor) { const H = cabeca / 0.97, y0 = topoCortado ? topoFoto : cabelo; melhor = { quadro: [cx - H * 0.375, y0, cx + H * 0.375, y0 + H], colada: true }; }
  return { quadro: melhor.quadro, topoCortado, colada: melhor.colada };
}

// Sem rosto para medir: enquadra a pessoa inteira, com uma folga em volta.
function enquadrarSemRosto(alfa, w, h) {
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alfa[y * w + x] > 0.5) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; }
  if (x1 <= x0) { x0 = 0; y0 = 0; x1 = w; y1 = h; }
  const H = 1.1 * Math.max(y1 - y0, (x1 - x0) / 0.75), cx = (x0 + x1) / 2, topo = Math.max(0, y0 - 0.08 * H);
  return { quadro: [cx - H * 0.375, topo, cx + H * 0.375, topo + H], topoCortado: false, colada: false };
}

// Lê um canal através de uma transformação (região para saída), com interpolação; fora da região é zero.
export function projetar(canal, w, h, matriz, W, H) {
  const [a, b, c, d, e, f] = inverter(matriz), saida = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = a * (x + 0.5) + c * (y + 0.5) + e - 0.5, v = b * (x + 0.5) + d * (y + 0.5) + f - 0.5;
    if (u <= -1 || v <= -1 || u >= w || v >= h) continue;
    const x0 = Math.floor(u), y0 = Math.floor(v), p = u - x0, q = v - y0, i = y0 * w + x0;
    const esq = x0 >= 0, dir = x0 < w - 1, cima = y0 >= 0, baixo = y0 < h - 1;
    saida[y * W + x] = (cima ? (esq ? canal[i] * (1 - p) : 0) + (dir ? canal[i + 1] * p : 0) : 0) * (1 - q) + (baixo ? (esq ? canal[i + w] * (1 - p) : 0) + (dir ? canal[i + w + 1] * p : 0) : 0) * q;
  }
  return saida;
}

// Quanto da borda reta da foto original apareceria encostada na pessoa se o quadro ficasse assim (0 = nada).
function corteAparente(alfa, w, h, matriz) {
  const W = 450, H = 600, m = juntar([W / SAIDA.largura, 0, 0, H / SAIDA.altura, 0, 0], matriz), [a, b, c, d, e, f] = inverter(m), pessoa = projetar(alfa, w, h, m, W, H), dentro = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = a * (x + 0.5) + c * (y + 0.5) + e - 0.5, v = b * (x + 0.5) + d * (y + 0.5) + f - 0.5;
    dentro[y * W + x] = x < 4 || y < 4 || x >= W - 4 || y >= H - 4 || (u > -0.02 && v > -0.02 && u < w - 0.98 && v < h - 0.98) ? 1 : 0;
  }
  let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!dentro[y * W + x] || !(pessoa[y * W + x] > 0.5)) continue;
    let borda = false;
    for (let j = Math.max(0, y - 2); j <= Math.min(H - 1, y + 2) && !borda; j++) for (let i = Math.max(0, x - 2); i <= Math.min(W - 1, x + 2); i++) if (!dentro[j * W + i]) { borda = true; break; }
    if (borda) n++;
  }
  return n / 5 / H;
}

// Maior distância até o lado do quadro nos trechos em que o corpo termina num corte reto, paralelo à borda da foto.
function corteReto(f, limite, inclinacao) {
  const n = f.length, q = Math.max(30, Math.trunc(0.05 * n)), meio = (q - 1) / 2; let maior = 0;
  for (let i = 0; i < n - q; i += Math.trunc(q / 3)) {
    let media = 0, xy = 0, yy = 0, topo = 0, serve = true;
    for (let j = 0; j < q; j++) { const v = f[i + j]; if (v <= 0 || v > 0.03 * limite) { serve = false; break; } media += v / q; xy += v * (j - meio); yy += (j - meio) ** 2; if (v > topo) topo = v; }
    if (!serve) continue;
    const k = xy / yy; let erro = 0;
    for (let j = 0; j < q; j++) erro = Math.max(erro, Math.abs(f[i + j] - media - k * (j - meio)));
    if (erro < 1.6 && Math.abs(k - inclinacao) < 0.045) maior = Math.max(maior, topo);
  }
  return maior;
}

// Filete branco de até 3% entre um corte reto e a lateral ou o pé do quadro: aproxima um pouco para ele sair.
function tirarFilete(alfa, w, h, matriz, giro) {
  const { largura: W, altura: H } = SAIDA, t = Math.tan(giro * Math.PI / 180);
  for (let vez = 0; vez < 2; vez++) {
    const a = projetar(alfa, w, h, matriz, W, H), esq = new Int32Array(H).fill(W), dir = new Int32Array(H).fill(W), base = new Int32Array(W).fill(H); let topo = H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[y * W + x] > 0.5) { if (esq[y] === W) esq[y] = x; dir[y] = W - 1 - x; base[x] = H - 1 - y; if (topo === H) topo = y; }
    const folga = (f, limite, k) => { const m = corteReto(f, limite, k); return m ? m + 2 : 0; }, e = folga(esq, W, t), d = folga(dir, W, -t), b = folga(base, H, t);
    if (!e && !d && !b) break;
    if (b && !e && !d && topo >= b + 0.03 * H) { matriz = juntar([1, 0, 0, 1, 0, b], matriz); continue; }
    const corte = Math.max(e + d, b * 0.75), z = W / (W - corte), x0 = e || d ? e + (corte - e - d) / 2 : corte / 2;
    matriz = juntar([z, 0, 0, z, -x0 * z, 0], matriz);
  }
  return matriz;
}

// Ao girar, o resíduo claro colado na borda da foto viraria um risco reto; aqui ele some em rampa.
function apagarBorda(alfa, w, h, lados, n) {
  const saida = alfa.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let k = 1;
    if (lados.esquerda && x < n) k = Math.min(k, x / (n - 1));
    if (lados.direita && w - 1 - x < n) k = Math.min(k, (w - 1 - x) / (n - 1));
    let j = 1;
    if (lados.topo && y < n) j = Math.min(j, y / (n - 1));
    if (lados.base && h - 1 - y < n) j = Math.min(j, (h - 1 - y) / (n - 1));
    if (k < 1 || j < 1) saida[y * w + x] *= k * j;
  }
  return saida;
}

// Escolhe o quadro e o quanto endireitar a cabeça. Gira menos, ou nada, quando girar mostraria o corte reto da foto.
function posicionar(alfa, w, h, rosto, foto, lados, faixa) {
  const giro = rosto ? rosto.giro : 0, partes = Math.abs(giro) >= 4 && Math.abs(giro) <= 40 ? [1, .8, .6, .4, .2, 0] : [0]; let melhor = null;
  for (const parte of partes) {
    const graus = limitar(giro * parte, -25, 25); let q, matriz, visto = alfa;
    if (graus) {
      visto = apagarBorda(alfa, w, h, lados, faixa);
      const sobra = Math.trunc(0.5 * Math.max(w, h)), W = w + 2 * sobra, H = h + 2 * sobra, gira = juntar([1, 0, 0, 1, sobra, sobra], girarEm(...rosto.olhos, graus));
      q = enquadrar(projetar(visto, w, h, gira, W, H), W, H, { olhos: aplicar(gira, ...rosto.olhos), queixo: aplicar(gira, ...rosto.queixo), distOlhos: rosto.distOlhos }, { x: 0, y: 0, largura: W, altura: H });
      matriz = juntar(paraSaida(q.quadro), gira);
    } else { q = enquadrar(alfa, w, h, rosto, foto); matriz = paraSaida(q.quadro); }
    const corte = corteAparente(alfa, w, h, matriz);
    if (!melhor || corte < melhor.corte - 0.01) melhor = { ...q, corte, giro: graus, matriz, alfa: visto };
    if (corte <= 0.012) break;
  }
  return { ...melhor, matriz: tirarFilete(melhor.alfa, w, h, melhor.matriz, melhor.giro) };
}
const paraSaida = ([x0, y0, , y1]) => { const s = SAIDA.altura / (y1 - y0); return [s, 0, 0, s, -x0 * s, -y0 * s]; };

// ---------- tudo junto ----------

export function recortar({ rgba, mascara, w, h, foto, rosto }) {
  const maior = Math.max(w, h), { alfa: solta, removido } = manterPessoa(suavizar(mascara, w, h, Math.max(0.6, 1.1 * maior / 1024)), w, h, rosto);
  for (let i = 0; i < solta.length; i++) solta[i] = limitar((solta[i] - 0.04) / 0.92, 0, 1);
  const alfa = preencherMiolo(solta, w, h, rosto ? rosto.distOlhos : maior / 8), cor = corDaPessoa(rgba, alfa, w, h);
  const lados = { esquerda: foto.x <= 1, topo: foto.y <= 1, direita: foto.x + w >= foto.largura - 1, base: foto.y + h >= foto.altura - 1 }, faixa = Math.max(4, Math.trunc(0.008 * maior));
  const p = posicionar(alfa, w, h, rosto, foto, lados, faixa);
  tirarSobra(alfa, w, h, p, rosto);
  const camada = new Uint8ClampedArray(4 * w * h);
  for (let i = 0; i < alfa.length; i++) if (alfa[i] > 0) { camada[4 * i] = cor[3 * i]; camada[4 * i + 1] = cor[3 * i + 1]; camada[4 * i + 2] = cor[3 * i + 2]; camada[4 * i + 3] = alfa[i] * 255; }
  return { camada, posicao: p.matriz, giro: p.giro, topoCortado: p.topoCortado, colada: p.colada, removido, lados, faixa };
}

// Dentro do quadro pode aparecer algo que só estava ligado à pessoa por fora dele, como o ombro de quem estava ao lado.
function tirarSobra(alfa, w, h, p, rosto) {
  const { largura: W, altura: H } = SAIDA, m = p.matriz, visto = projetar(p.alfa, w, h, m, W, H), esc = Math.hypot(m[0], m[1]);
  const fica = manterPessoa(visto, W, H, rosto && { olhos: aplicar(m, ...rosto.olhos), distOlhos: rosto.distOlhos * esc }).alfa;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!alfa[i]) continue;
    const X = Math.floor(m[0] * (x + 0.5) + m[2] * (y + 0.5) + m[4]), Y = Math.floor(m[1] * (x + 0.5) + m[3] * (y + 0.5) + m[5]);
    if (X >= 0 && Y >= 0 && X < W && Y < H && visto[Y * W + X] > 0 && !fica[Y * W + X]) alfa[i] = 0;
  }
}

// Brilho escolhido à mão: clareia a pessoa como num editor de fotos e segura os tons claros para não estourar.
export function clarear(rgba, brilho) {
  if (brilho === 1) return rgba;
  for (let i = 0; i < rgba.length; i += 4) {
    if (!rgba[i + 3]) continue;
    const luz = Math.max(1e-4, (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 255); let nova = luz * brilho;
    if (nova > 0.8) nova = 0.8 + 0.2 * Math.tanh((nova - 0.8) / 0.2);
    for (let c = 0; c < 3; c++) rgba[i + c] = rgba[i + c] * nova / luz;
  }
  return rgba;
}

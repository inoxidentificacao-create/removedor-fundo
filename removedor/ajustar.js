// Janela de enquadrar, a mesma antes e depois de remover o fundo. A foto inteira fica à vista em volta do quadro, e o que está dentro dele é o que sai no arquivo.
import { desenhar } from '../motor/desenho.js';
import { prender, zoomMinimo } from '../motor/quadro.js';
import { girarEm, juntar, SAIDA } from '../motor/recorte.js';

export function ligarAjuste({ lista, posicao, abrirVista, abrirCamada, semAjuste, recortada, branco, pendente, selo, aoMudar, aoAutorizar, aoAprovar, aoFechar }) {
  const $ = id => document.getElementById(id), janela = $('ajustar'), tela = janela.querySelector('canvas'), palco = tela.parentElement, quadro = tela.nextElementSibling, g = tela.getContext('2d', { willReadFrequently: true });
  const reguas = { zoom: $('zoom'), giro: $('giro'), brilho: $('brilho') }, CX = SAIDA.largura / 2, CY = SAIDA.altura / 2, dedos = new Map();
  let foto, vista, camada, mudou = false, pedido = 0, parado, menor = 0.5;

  // ---------- desenho ----------

  const xadrez = (() => { const c = new OffscreenCanvas(16, 16), q = c.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, 16, 16); q.fillStyle = '#EAE6ED'; q.fillRect(0, 0, 8, 8); q.fillRect(8, 8, 8, 8); return g.createPattern(c, 'repeat'); })();
  function desenharTudo() {
    pedido = 0; if (!vista) return;
    const t = tela.getBoundingClientRect(), q = quadro.getBoundingClientRect(), r = tela.width / t.width, x = Math.floor((q.left - t.left) * r), y = Math.floor((q.top - t.top) * r), pronta = camada && recortada(foto);
    const onde = [x, y, Math.ceil((q.right - t.left) * r) - x, Math.ceil((q.bottom - t.top) * r) - y]; // o quadro em pontos da tela, até encostar na linha branca
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, tela.width, tela.height);
    g.setTransform(...juntar([onde[2] / SAIDA.largura, 0, 0, onde[3] / SAIDA.altura, onde[0], onde[1]], juntar(foto.ajuste.matriz, vista.lugar))); g.drawImage(vista.normal, 0, 0); // a foto inteira, em volta
    desenhar(g, pronta ? camada : vista, foto.ajuste, !pronta || branco(), onde);
    if (pronta && !branco()) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-over'; g.fillStyle = xadrez; g.fillRect(...onde); g.globalCompositeOperation = 'source-over'; }
  }
  const pintar = () => { pedido ||= requestAnimationFrame(desenharTudo); };
  function caber() { const r = Math.max(1, devicePixelRatio), w = Math.round(palco.clientWidth * r), h = Math.round(palco.clientHeight * r); if (!w || tela.width === w && tela.height === h) return; tela.width = w; tela.height = h; if (vista) desenharTudo(); }
  new ResizeObserver(caber).observe(palco);

  // ---------- ajuste ----------

  function mostrarAjuste() {
    const a = foto.ajuste, pronta = recortada(foto); reguas.zoom.value = Math.round(a.zoom * 100); reguas.giro.value = a.extra; reguas.brilho.value = Math.round(a.brilho * 100);
    for (const [nome, sufixo] of [['zoom', '%'], ['giro', '°'], ['brilho', '%']]) reguas[nome].previousElementSibling.textContent = reguas[nome].value.replace('.', ',') + sufixo;
    $('ajustar-aprovar').textContent = pronta ? 'Aprovar' : 'Remover o fundo'; $('ajustar-original').style.visibility = pronta ? '' : 'hidden';
    const { selo: tipo, texto } = selo(foto); $('ajustar-selo').dataset.selo = tipo; $('ajustar-selo').textContent = texto;
  }
  function mexeu() { mudou = true; mostrarAjuste(); pintar(); }
  function mover(m) { foto.ajuste.matriz = prender(juntar(m, foto.ajuste.matriz), foto.util); mexeu(); palco.classList.add('movendo'); clearTimeout(parado); parado = setTimeout(() => palco.classList.remove('movendo'), 700); }
  function aproximar(zoom) { const a = foto.ajuste; zoom = Math.min(2.5, Math.max(menor, zoom)); const k = zoom / a.zoom; a.zoom = zoom; mover([k, 0, 0, k, CX * (1 - k), CY * (1 - k)]); }

  reguas.zoom.oninput = () => aproximar(reguas.zoom.value / 100);
  reguas.giro.oninput = () => { const a = foto.ajuste, dif = +reguas.giro.value - a.extra; a.extra += dif; a.giro -= dif; mover(girarEm(CX, CY, -dif)); };
  reguas.brilho.oninput = () => { foto.ajuste.brilho = reguas.brilho.value / 100; mexeu(); };
  tela.onpointerdown = e => { tela.setPointerCapture(e.pointerId); dedos.set(e.pointerId, e); };
  tela.onpointerup = tela.onpointercancel = e => dedos.delete(e.pointerId);
  tela.onpointermove = e => {
    const antes = dedos.get(e.pointerId); if (!antes || !foto) return;
    const outro = [...dedos.values()].find(d => d !== antes), longe = d => Math.hypot(d.clientX - outro.clientX, d.clientY - outro.clientY), k = SAIDA.largura / quadro.offsetWidth / dedos.size; dedos.set(e.pointerId, e);
    if (outro) aproximar(foto.ajuste.zoom * longe(e) / Math.max(1, longe(antes))); // dois dedos: a distância entre eles é o zoom
    mover([1, 0, 0, 1, (e.clientX - antes.clientX) * k, (e.clientY - antes.clientY) * k]);
  };
  tela.addEventListener('wheel', e => { e.preventDefault(); if (foto) aproximar(foto.ajuste.zoom * Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
  tela.onkeydown = e => { const p = e.shiftKey ? 24 : 4, d = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[e.key]; if (d) { e.preventDefault(); mover([1, 0, 0, 1, ...d]); } };

  // ---------- fotos ----------

  function soltar() { vista?.normal.close(); camada?.normal.close(); vista = camada = null; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, tela.width, tela.height); } // a foto anterior nunca aparece com o nome da nova
  async function guardar() { if (!mudou || !vista) return; mudou = false; await aoMudar(foto, vista, camada); }
  async function mostrar(f) {
    await guardar(); soltar(); foto = f; mudou = false; dedos.clear(); menor = zoomMinimo(f.sugestao.matriz, f.util);
    const todas = lista(), i = todas.indexOf(f);
    $('ajustar-nome').textContent = $('ajustar-nome').title = f.nome; $('ajustar-original').src = f.antes; $('ajustar-original').alt = `Original de ${f.nome}`;
    $('ajustar-anterior').disabled = i <= 0; $('ajustar-proxima').disabled = i >= todas.length - 1; $('ajustar-posicao').textContent = posicao(f); reguas.zoom.min = Math.ceil(menor * 100); mostrarAjuste();
    const [v, c] = await Promise.all([abrirVista(f), f.camada && abrirCamada(f)]);
    if (foto !== f) { v.normal.close(); c?.normal.close(); return; }
    vista = v; camada = c; pintar();
  }
  const vizinha = passo => { const todas = lista(), f = todas[todas.indexOf(foto) + passo]; if (f) mostrar(f); };

  $('ajustar-voltar').onclick = () => { foto.ajuste = semAjuste(foto); mexeu(); };
  $('ajustar-anterior').onclick = () => vizinha(-1); $('ajustar-proxima').onclick = () => vizinha(1);
  $('ajustar-aprovar').onclick = async () => {
    const f = foto, todas = lista(), i = todas.indexOf(f), pronta = recortada(f), seguinte = [...todas.slice(i + 1), ...todas.slice(0, i)].find(pronta ? pendente : x => !recortada(x));
    await guardar(); pronta ? aoAprovar(f) : aoAutorizar(f); seguinte ? mostrar(seguinte) : janela.close();
  };
  $('ajustar-fechar').onclick = () => janela.close();
  janela.onclick = e => { if (e.target === janela) janela.close(); };
  janela.onclose = async () => { await guardar(); if (janela.open) return; soltar(); foto = null; aoFechar(); };
  return { abrir(f) { janela.showModal(); caber(); mostrar(f); $('ajustar-aprovar').focus(); } };
}

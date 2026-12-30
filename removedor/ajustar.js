// Janela de ajuste: arrastar, aproximar, girar e clarear. A prévia usa o mesmo desenho do arquivo final.
import { girarEm, juntar, SAIDA } from '../motor/recorte.js';
import { desenhar } from '../motor/desenho.js';

export function ligarAjuste({ lista, abrirCamada, semAjuste, branco, pendente, selo, aoMudar, aoAprovar, aoFechar }) {
  const $ = id => document.getElementById(id), janela = $('ajustar'), tela = janela.querySelector('canvas'), palco = tela.parentElement, g = tela.getContext('2d', { willReadFrequently: true });
  const reguas = { zoom: $('zoom'), giro: $('giro'), brilho: $('brilho') }, CX = SAIDA.largura / 2, CY = SAIDA.altura / 2;
  let foto, camada, mudou = false, quadro = 0, parado, ultimo;

  const pintar = () => { quadro ||= requestAnimationFrame(() => { quadro = 0; if (camada) desenhar(g, camada, foto.ajuste, branco()); }); };
  const mostrarReguas = () => {
    const a = foto.ajuste; reguas.zoom.value = Math.round(a.zoom * 100); reguas.giro.value = a.extra; reguas.brilho.value = Math.round(a.brilho * 100);
    for (const [nome, sufixo] of [['zoom', '%'], ['giro', '°'], ['brilho', '%']]) reguas[nome].previousElementSibling.textContent = reguas[nome].value.replace('.', ',') + sufixo;
  };
  const mover = m => { foto.ajuste.matriz = juntar(m, foto.ajuste.matriz); mexeu(); };
  function mexeu() { mudou = true; mostrarReguas(); pintar(); palco.classList.add('movendo'); clearTimeout(parado); parado = setTimeout(() => palco.classList.remove('movendo'), 700); }
  function aproximar(zoom) { const a = foto.ajuste; zoom = Math.min(2.5, Math.max(0.5, zoom)); const k = zoom / a.zoom; a.zoom = zoom; mover([k, 0, 0, k, CX * (1 - k), CY * (1 - k)]); }

  reguas.zoom.oninput = () => aproximar(reguas.zoom.value / 100);
  reguas.giro.oninput = () => { const a = foto.ajuste, dif = +reguas.giro.value - a.extra; a.extra += dif; a.giro -= dif; mover(girarEm(CX, CY, -dif)); };
  reguas.brilho.oninput = () => { foto.ajuste.brilho = reguas.brilho.value / 100; mudou = true; mostrarReguas(); pintar(); };
  tela.onpointerdown = e => { tela.setPointerCapture(e.pointerId); ultimo = e; };
  tela.onpointermove = e => { if (!tela.hasPointerCapture(e.pointerId)) return; const k = SAIDA.largura / tela.clientWidth; mover([1, 0, 0, 1, (e.clientX - ultimo.clientX) * k, (e.clientY - ultimo.clientY) * k]); ultimo = e; };
  tela.addEventListener('wheel', e => { e.preventDefault(); aproximar(foto.ajuste.zoom * Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
  tela.onkeydown = e => { const p = e.shiftKey ? 24 : 4, d = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[e.key]; if (d) { e.preventDefault(); mover([1, 0, 0, 1, ...d]); } };

  async function guardar() { if (!mudou || !camada) return; mudou = false; await aoMudar(foto, camada); }
  async function mostrar(f) {
    await guardar(); camada?.normal.close(); foto = f; camada = null; mudou = false;
    const { selo: tipo, texto } = selo(f), todas = lista();
    $('ajustar-nome').textContent = $('ajustar-nome').title = f.nome; $('ajustar-selo').dataset.selo = tipo; $('ajustar-selo').textContent = texto; $('ajustar-original').src = f.antes; $('ajustar-original').alt = `Original de ${f.nome}`;
    $('ajustar-anterior').disabled = todas.indexOf(f) <= 0; $('ajustar-proxima').disabled = todas.indexOf(f) >= todas.length - 1; mostrarReguas();
    const c = await abrirCamada(f); if (foto !== f) return c.normal.close(); camada = c; pintar();
  }
  const vizinha = passo => { const todas = lista(), f = todas[todas.indexOf(foto) + passo]; if (f) mostrar(f); };

  $('ajustar-voltar').onclick = () => { foto.ajuste = semAjuste(foto); mudou = true; mostrarReguas(); pintar(); };
  $('ajustar-anterior').onclick = () => vizinha(-1); $('ajustar-proxima').onclick = () => vizinha(1);
  $('ajustar-aprovar').onclick = async () => {
    const todas = lista(), i = todas.indexOf(foto), seguinte = [...todas.slice(i + 1), ...todas.slice(0, i)].find(pendente);
    await guardar(); aoAprovar(foto); seguinte ? mostrar(seguinte) : janela.close();
  };
  $('ajustar-fechar').onclick = () => janela.close();
  janela.onclick = e => { if (e.target === janela) janela.close(); };
  janela.onclose = async () => { await guardar(); if (janela.open) return; camada?.normal.close(); foto = camada = null; aoFechar(); };
  return { abrir(f) { janela.showModal(); const r = Math.max(1, devicePixelRatio); tela.width = Math.round(tela.clientWidth * r); tela.height = Math.round(tela.clientHeight * r); mostrar(f); $('ajustar-aprovar').focus(); } };
}

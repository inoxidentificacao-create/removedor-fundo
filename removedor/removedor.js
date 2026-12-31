// Removedor de fundo: tela e fila de trabalho. As fotos ficam só na memória desta janela: nada é gravado nem enviado.
import { garantir } from '../motor/baixa.js';
import { abrirPdf, ehPdf } from '../motor/arquivos.js';
import { avaliar, SELOS } from '../motor/avisos.js';
import { desenhar, gerarArquivo, prepararCamada } from '../motor/desenho.js';
import { area, cantos, cobre } from '../motor/quadro.js';
import { nomeDeSaida, nomesUnicos, zip } from '../motor/saida.js';
import { ligarAjuste } from './ajustar.js';
import { janela, ligarPausa } from '../tela.js?removedor'; // cópia própria: veja REMOVEDOR em sw.js
import { segurar, trocando, vigiar } from '../versao.js?removedor';

const VERSAO = '2.4.0';
const $ = id => document.getElementById(id), criar = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const ABAS = { todas: 'Todas', prontas: 'Prontas', revisar: 'Revisar', outra: 'Pedir outra' };
let fotos = [], aba = 'todas', numero = 0, aberto = false, programaPronto = false, abrindo = false, andando = false, guardado = false;

// Caminho de cada foto: "abrindo", "quadro" (espera a autorização), "esperando" (autorizada, na fila), "recortando" e "pronta". "erro" pode entrar no lugar de qualquer uma.
const feita = f => f.estado === 'pronta', noQuadro = f => f.estado === 'quadro', naFila = f => f.estado === 'esperando' || f.estado === 'recortando';
const grupo = f => f.estado === 'erro' ? 'outra' : !feita(f) ? null : f.conferida || f.selo === 'pronta' ? 'prontas' : f.selo;
const naAba = f => aba === 'todas' || grupo(f) === aba;
const branco = () => document.querySelector('[name=fundo]:checked').value === 'branco';

// O quadro ("ajuste") é guardado em pontos da foto original. O recorte vale enquanto o quadro estiver na parte da foto que já foi recortada.
const semAjuste = f => ({ matriz: f.sugestao.matriz, giro: f.sugestao.giro, zoom: 1, extra: 0, brilho: 1 }), mexido = f => f.ajuste.matriz !== f.sugestao.matriz;
const recortada = f => !!f.camada && cobre(f.camada.parte, f.ajuste.matriz, f.util);

// ---------- situação ----------

function situar(texto, parte = 0) { $('situacao').textContent = texto; $('fio').style.cssText = parte ? `transform: scaleX(${parte})` : 'transition: none'; }
const tempos = [];
const contagem = (n, uma, varias) => `${n} ${n === 1 ? uma : varias}`;
function andamento() {
  if (!programaPronto) return;
  const autorizadas = fotos.filter(f => naFila(f) || feita(f) || f.estado === 'erro'), total = autorizadas.length, feitas = autorizadas.filter(f => !naFila(f)).length, porAbrir = fotos.filter(f => f.estado === 'abrindo').length;
  document.title = 'Removedor de fundo | Identifica+';
  if (feitas < total) {
    const s = tempos.reduce((s, t) => s + t, 0) / tempos.length * (total - feitas), resta = !tempos.length ? '' : s < 55 ? `, cerca de ${Math.max(5, Math.round(s / 5) * 5)} s` : `, cerca de ${Math.round(s / 60)} min`;
    situar(`Recortando ${feitas + 1} de ${total}${resta}`, (feitas + 0.5) / total); document.title = `(${feitas + 1} de ${total}) ${document.title}`;
  } else if (porAbrir) situar(`Abrindo ${fotos.length - porAbrir + 1} de ${fotos.length}`, (fotos.length - porAbrir + 0.5) / fotos.length);
  else if (fotos.length) {
    const prontas = fotos.filter(feita), conferir = prontas.filter(f => grupo(f) !== 'prontas').length, esperam = fotos.filter(noQuadro).length, falhas = total - prontas.length;
    situar([prontas.length && `${contagem(prontas.length, 'foto recortada', 'fotos recortadas')}.`, conferir && `${contagem(conferir, 'pede', 'pedem')} a sua conferência.`, esperam && `${contagem(esperam, 'foto espera', 'fotos esperam')} a sua autorização.`, falhas && `${falhas} não ${falhas === 1 ? 'deu' : 'deram'} certo.`].filter(Boolean).join(' '));
  } else situar(`Pronto para usar${guardado ? ', mesmo sem internet' : ''}.${crossOriginIsolated ? '' : ' Neste navegador cada foto demora mais.'}`);
}

// ---------- fila ----------

function operario(arquivo) { // um ajudante fora da tela: cada pedido recebe uma resposta
  const w = new Worker(new URL(arquivo, import.meta.url), { type: 'module' }), abertos = new Map(); let n = 0;
  w.onmessage = ({ data: { pedido, resposta, erro } }) => { const [sim, nao] = abertos.get(pedido); abertos.delete(pedido); erro === undefined ? sim(resposta) : nao(new Error(erro)); };
  w.onerror = e => { for (const [, nao] of abertos.values()) nao(new Error(e.message || 'O programa parou')); abertos.clear(); };
  return { pedir: (dados, levar = []) => new Promise((sim, nao) => { abertos.set(++n, [sim, nao]); w.postMessage({ pedido: n, ...dados }, levar); }), encerrar: () => w.terminate() };
}
let preparo, modelo, descanso, nucleos;
const usarPreparo = () => preparo ??= operario('../motor/preparo.js');
function usarModelo() { if (!modelo) { modelo = operario('../motor/modelo.js'); modelo.pedir({ ligar: true }).then(r => { nucleos = r.nucleos; }, () => {}); } return modelo; }
function soltarModelo() { modelo?.encerrar(); modelo = null; } // devolve a memória, cerca de 2 GB
function descansar() { clearTimeout(descanso); descanso = setTimeout(soltarModelo, 180000); }

async function abrir(f, pedido) {
  if (f.arquivo instanceof File) f.arquivo = new Blob([await f.arquivo.arrayBuffer()], { type: f.arquivo.type }); // cópia na memória: até a autorização, a foto pode sair da pasta ou o pendrive ser retirado
  const { imagem, paginas = 1 } = await ehPdf(f.arquivo) ? await abrirPdf(f.arquivo) : {};
  f.paginas = paginas;
  return usarPreparo().pedir({ arquivo: f.arquivo, imagem, ...pedido }, imagem ? [imagem] : []);
}
function trocar(f, qual, blob) { if (f[qual]) URL.revokeObjectURL(f[qual]); f[qual] = URL.createObjectURL(blob); }

function adicionar(arquivos) {
  const novas = [...arquivos].map(a => ({ id: ++numero, nome: a.name, arquivo: a, estado: 'abrindo', motivos: [] }));
  if (!novas.length) return;
  fotos.push(...novas); aba = 'todas'; mostrar(); andamento();
  if (programaPronto) abrirFotos(); else for (const f of novas) abrir(f, { tarefa: 'miniatura' }).then(({ antes }) => { f.antes ??= URL.createObjectURL(antes); pintar(f); }, () => {}); // na primeira vez, as fotos aparecem enquanto o programa baixa
}

// Primeira etapa: abre uma foto por vez e sugere o quadro. Nada é removido antes da autorização.
async function abrirFotos() {
  if (abrindo || !programaPronto) return;
  abrindo = true;
  for (let f; (f = fotos.find(x => x.estado === 'abrindo')); ) {
    andamento();
    try {
      const { antes, noQuadro, medidas, ...resto } = await abrir(f, { tarefa: 'medir' });
      Object.assign(f, resto, avaliar(medidas), { estado: 'quadro' }); f.ajuste = semAjuste(f); trocar(f, 'antes', antes); trocar(f, 'noQuadro', noQuadro);
      if (f.paginas > 1) f.motivos.push(`PDF com ${f.paginas} páginas: usei só a primeira`);
    } catch (erro) { console.warn(erro.message); Object.assign(f, { estado: 'erro', motivos: ['Não consegui abrir este arquivo'] }); }
    pintar(f); contar();
  }
  abrindo = false; andamento();
  if (!andando && fotos.some(noQuadro)) { usarModelo(); descansar(); } // o modelo vai carregando enquanto a pessoa confere os quadros
}

// Segunda etapa: só as fotos autorizadas entram na fila do recorte.
function autorizar(lista) { for (const f of lista) { f.estado = 'esperando'; pintar(f); } contar(); andar(); andamento(); }

async function andar() {
  if (andando || !programaPronto) return;
  andando = true; clearTimeout(descanso);
  for (let f; (f = fotos.find(x => x.estado === 'esperando')); ) { f.estado = 'recortando'; pintar(f); andamento(); await recortar(f); pintar(f); contar(); }
  andando = false; andamento(); descansar();
}

async function recortar(f) {
  const { matriz, giro } = f.ajuste, parte = mexido(f) ? area(matriz, f.util) : f.sugestao.area;
  for (let vez = 1; ; vez++) try {
    const p = await abrir(f, { tarefa: 'separar', parte, util: f.util, matriz, giro, rosto: f.rosto }), r = await usarModelo().pedir({ ...p, ajuste: f.ajuste }, [p.rgba.buffer, p.grande?.rgba.buffer].filter(Boolean));
    tempos.push((r.tempos.modelo + r.tempos.recorte) / 1000); f.camada = { ...r.camada, parte }; f.estado = 'pronta'; trocar(f, 'depois', r.noQuadro); return;
  } catch (erro) {
    console.warn('Falha no recorte:', erro.message); soltarModelo();
    if (vez === 2) { Object.assign(f, { estado: 'erro', falha: /memory|alloc/i.test(erro.message) ? 'Faltou memória. Feche outros programas e tente de novo' : 'O recorte falhou nesta foto' }); return; }
  }
}

// ---------- grade ----------

$('abas').append(...Object.keys(ABAS).map(chave => { const b = criar('button', { role: 'tab', onclick: () => { aba = chave; mostrar(); } }); b.dataset.chave = chave; return b; }));

const NS = 'http://www.w3.org/2000/svg', traco = classe => { const e = document.createElementNS(NS, 'path'); e.setAttribute('class', classe); return e; };
function montar(f) {
  const botao = (nome, acao) => criar('button', { className: 'texto', textContent: nome, onclick: acao });
  f.pecas = {
    antes: criar('div', { className: 'antes' }), depois: criar('div', { className: 'depois' }), recado: criar('span', {}), marca: document.createElementNS(NS, 'svg'), fora: traco('fora'), linha: traco('linha'),
    nome: criar('h2', { textContent: f.nome, title: f.nome }), selo: criar('p', { className: 'selo' }), motivo: criar('p', { className: 'estado' }),
    ajustar: botao('Enquadrar', () => ajuste.abrir(f)), baixar: botao('Baixar', e => baixar([f], e.currentTarget)), repetir: botao('Tentar de novo', () => { f.falha = ''; autorizar([f]); }), tirar: botao('Tirar da lista', () => tirar([f])),
  };
  const q = f.pecas; q.marca.append(q.fora, q.linha); q.marca.setAttribute('aria-hidden', true); q.depois.append(q.recado);
  f.el = criar('li', { className: 'foto' }, criar('div', { className: 'par', onclick: () => ajustavel(f) && ajuste.abrir(f) }, q.antes, q.depois), q.nome, criar('div', {}, q.selo, q.motivo), criar('div', { className: 'acoes' }, q.ajustar, q.baixar, q.repetir, q.tirar));
}
const ajustavel = f => noQuadro(f) || feita(f), ANDANDO = { abrindo: 'Abrindo', esperando: 'Na fila', recortando: 'Recortando' };
const selo = f => feita(f) ? { selo: f.conferida ? 'pronta' : f.selo, texto: f.conferida ? 'Conferida' : SELOS[f.selo] } : noQuadro(f) ? { selo: f.selo === 'pronta' ? 'quadro' : f.selo, texto: mexido(f) ? 'Quadro ajustado' : 'Quadro sugerido' } : f.estado === 'erro' ? { selo: 'outra', texto: 'Não deu certo' } : { selo: f.estado, texto: ANDANDO[f.estado] };
const motivos = f => f.falha ? [f.falha] : naFila(f) || f.conferida ? [] : f.motivos;
function pintar(f) {
  if (!f.el) montar(f);
  const q = f.pecas, { selo: tipo, texto } = selo(f);
  const foto = (onde, classe, url, alt) => { let i = onde.querySelector('.' + classe); if (!url) return i?.remove(); if (!i) onde.append(i = criar('img', { className: classe, decoding: 'async' })); i.alt = alt; if (i.src !== url) i.src = url; };
  f.el.dataset.estado = f.estado; foto(q.antes, 'original', f.antes, `Original de ${f.nome}`); foto(q.depois, 'enquadrada', f.noQuadro, feita(f) ? '' : `${f.nome} no quadro`); foto(q.depois, 'recorte', feita(f) && f.depois, `Recorte de ${f.nome}`);
  if (f.ajuste) { // o quadro desenhado em cima da foto original
    const c = `M${cantos(f.ajuste.matriz).map(p => p.map(Math.round).join(' ')).join('L')}Z`; q.marca.setAttribute('viewBox', `0 0 ${f.largura} ${f.altura}`); q.fora.setAttribute('d', `M0 0H${f.largura}V${f.altura}H0Z${c}`); q.linha.setAttribute('d', c); q.antes.append(q.marca);
  }
  q.recado.textContent = f.noQuadro ? '' : f.estado === 'erro' ? 'Sem foto' : 'Abrindo'; q.selo.dataset.selo = tipo; q.selo.textContent = texto + (feita(f) && f.baixada ? ', já baixada' : ''); q.motivo.textContent = motivos(f).join('. ');
  q.ajustar.hidden = !ajustavel(f); q.ajustar.textContent = feita(f) ? 'Ajustar' : 'Enquadrar'; q.baixar.hidden = !feita(f); q.repetir.hidden = !f.falha; f.el.hidden = !naAba(f);
}
function contar() {
  const n = { todas: fotos.length, prontas: 0, revisar: 0, outra: 0 }; for (const f of fotos) { const g = grupo(f); if (g) n[g]++; }
  for (const b of $('abas').children) { const { chave } = b.dataset; b.textContent = `${ABAS[chave]} ${n[chave]}`; b.tabIndex = chave === aba ? 0 : -1; b.setAttribute('aria-selected', chave === aba); }
  const baixaveis = fotos.filter(f => feita(f) && naAba(f)).length, b = $('baixar-todas');
  if (!b.dataset.ocupado) { b.disabled = !baixaveis; b.textContent = baixaveis ? `Baixar ${baixaveis} ${baixaveis === 1 ? 'foto' : 'fotos'}` : 'Baixar'; }
  const esperam = fotos.filter(noQuadro).length, porAbrir = fotos.filter(f => f.estado === 'abrindo').length, r = $('remover-fundo'); r.disabled = !esperam || !!porAbrir; r.textContent = porAbrir ? 'Abrindo as fotos' : esperam ? `Remover o fundo de ${contagem(esperam, 'foto', 'fotos')}` : 'Remover o fundo';
  $('barra').dataset.etapa = !esperam && !porAbrir ? 'recorte' : fotos.some(f => feita(f) || naFila(f)) ? 'mista' : 'quadro'; b.className = esperam || porAbrir ? 'contorno' : 'principal';
  const vazio = fotos.length && !fotos.some(naAba); $('vazio').hidden = !vazio; if (vazio) $('vazio').textContent = 'Nenhuma foto nesta lista.';
}
function mostrar() {
  $('inicio').hidden = fotos.length > 0; $('trabalho').hidden = !fotos.length; segurar(fotos.length > 0);
  for (const f of fotos) pintar(f);
  const lista = fotos.map(f => f.el), atual = [...$('grade').children]; if (lista.length !== atual.length || lista.some((el, i) => el !== atual[i])) $('grade').replaceChildren(...lista);
  contar();
}

// ---------- baixar ----------

const abrirCamada = async ({ camada: c }) => prepararCamada(await createImageBitmap(c.imagem), c.lugar, c.lados, c.faixa), abrirVista = async ({ vista: v }) => prepararCamada(await createImageBitmap(v.imagem), v.lugar);
function salvar(nome, blob) { const url = URL.createObjectURL(blob), a = criar('a', { href: url, download: nome }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }

async function baixar(lista, botao) {
  const emBranco = branco(), rotulo = botao.textContent, prontos = [], nomes = nomesUnicos(lista.map(f => nomeDeSaida(f.nome, emBranco ? 'jpg' : 'png')));
  botao.dataset.ocupado = 1; botao.disabled = true;
  try {
    for (const [i, f] of lista.entries()) {
      if (lista.length > 1) botao.textContent = `Preparando ${i + 1} de ${lista.length}`;
      const c = await abrirCamada(f); prontos.push({ nome: nomes[i], dados: await gerarArquivo(c, f.ajuste, emBranco) }); c.normal.close();
    }
    const agora = new Date(), dois = n => String(n).padStart(2, '0');
    if (prontos.length === 1) salvar(prontos[0].nome, new Blob([prontos[0].dados], { type: emBranco ? 'image/jpeg' : 'image/png' }));
    else salvar(`fotos-cracha-${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}-${dois(agora.getHours())}h${dois(agora.getMinutes())}.zip`, zip(prontos));
    for (const f of lista) { f.baixada = true; pintar(f); }
  } catch (erro) { console.warn(erro); avisar('Não consegui montar o arquivo. Tente baixar menos fotos por vez.'); }
  finally { delete botao.dataset.ocupado; botao.disabled = false; botao.textContent = rotulo; contar(); }
}

// ---------- tirar da lista e desfazer ----------

let relogioAviso, desfazer, esquecer;
function avisar(texto, voltar, aoEsquecer) {
  clearTimeout(relogioAviso); esquecer?.(); esquecer = aoEsquecer; const caixa = $('aviso'); caixa.firstElementChild.textContent = texto; caixa.lastElementChild.hidden = !voltar; desfazer = voltar; caixa.hidden = false;
  relogioAviso = setTimeout(() => { caixa.hidden = true; esquecer?.(); desfazer = esquecer = null; }, 8000);
}
$('aviso').lastElementChild.onclick = () => { clearTimeout(relogioAviso); $('aviso').hidden = true; desfazer?.(); desfazer = esquecer = null; };
function tirar(saem) {
  const antes = fotos; fotos = fotos.filter(f => !saem.includes(f)); if (!fotos.length) aba = 'todas';
  mostrar(); andamento();
  avisar(saem.length === 1 ? 'Foto tirada da lista.' : `${saem.length} fotos tiradas da lista.`, () => { fotos = [...antes, ...fotos.filter(f => !antes.includes(f))]; mostrar(); abrirFotos(); andar(); andamento(); }, () => { for (const f of saem) for (const qual of ['antes', 'noQuadro', 'depois']) URL.revokeObjectURL(f[qual]); });
}

// ---------- janelas ----------

const ajuste = ligarAjuste({
  lista: () => fotos.filter(f => ajustavel(f) && naAba(f)), posicao: f => { const todas = fotos.filter(naAba); return `${todas.indexOf(f) + 1} de ${todas.length}`; }, selo: f => { const s = feita(f) && !recortada(f) ? { selo: 'quadro', texto: 'O quadro passou da parte recortada. Autorize de novo para remover o fundo' } : selo(f); return { ...s, texto: [s.texto, ...motivos(f)].join('. ') }; },
  abrirVista, abrirCamada, semAjuste, recortada, branco, pendente: f => ['revisar', 'outra'].includes(grupo(f)),
  async aoMudar(f, vista, camada) {
    const pronta = recortada(f), c = new OffscreenCanvas(450, 600); f.estado = pronta ? 'pronta' : 'quadro'; f.baixada = false;
    desenhar(c.getContext('2d', { willReadFrequently: true }), pronta ? camada : vista, f.ajuste, !pronta); trocar(f, pronta ? 'depois' : 'noQuadro', await c.convertToBlob({ type: 'image/webp', quality: 0.9 })); pintar(f); contar();
  },
  aoAutorizar: f => autorizar([f]), aoAprovar(f) { f.conferida = true; pintar(f); contar(); andamento(); }, aoFechar() { mostrar(); andamento(); },
});

const diagnostico = () => [
  ['Versão', VERSAO], ['Núcleos do processador', `${navigator.hardwareConcurrency}${nucleos ? ` (${nucleos} em uso)` : ''}`], ['Vários núcleos liberados', crossOriginIsolated ? 'sim' : 'não'],
  ['Memória', navigator.deviceMemory ? `${navigator.deviceMemory} GB ou mais` : 'não informada'], ['Tempo médio', tempos.length ? `${(tempos.reduce((s, t) => s + t, 0) / tempos.length).toFixed(1).replace('.', ',')} segundos por foto` : 'aparece depois da primeira foto (segundos por foto)'],
  ['Navegador', navigator.userAgentData?.brands.filter(b => !/not/i.test(b.brand)).map(b => `${b.brand} ${b.version}`).join(', ') || navigator.userAgent],
];
$('abrir-sobre').onclick = () => { $('diagnostico').replaceChildren(...diagnostico().flatMap(([k, v]) => [criar('dt', { textContent: k }), criar('dd', { textContent: v })])); $('sobre').showModal(); };
$('sobre-fechar').onclick = () => $('sobre').close();
$('sobre').onclick = e => { if (e.target === $('sobre')) $('sobre').close(); };
$('copiar').onclick = async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(diagnostico().map(l => l.join(': ')).join('\n')); b.textContent = 'Copiado'; } catch { b.textContent = 'Não consegui copiar'; } setTimeout(() => { b.textContent = 'Copiar diagnóstico'; }, 2000); };

// ---------- entrada ----------

// Clique duplo vale por um, e tecla presa também. Sem isso, dois cliques na foto abririam e fechariam o ajuste, "Tirar da lista" levaria a foto seguinte e "Aprovar" aprovaria outra sem ninguém ver.
let ultimo = { hora: -1e9 };
addEventListener('click', e => {
  if (!e.detail || e.target.closest('label, input, a')) return;
  if (e.timeStamp - ultimo.hora < 400 && Math.hypot(e.clientX - ultimo.x, e.clientY - ultimo.y) < 8) { e.stopImmediatePropagation(); e.preventDefault(); }
  else ultimo = { hora: e.timeStamp, x: e.clientX, y: e.clientY };
}, true);
addEventListener('keydown', e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); });
for (const b of document.querySelectorAll('[data-escolher]')) b.onclick = () => $('arquivos').click();
$('arquivos').onchange = e => { adicionar(e.target.files); e.target.value = ''; };
$('limpar').onclick = () => tirar(fotos);
$('remover-fundo').onclick = () => autorizar(fotos.filter(noQuadro));
$('baixar-todas').onclick = e => baixar(fotos.filter(f => feita(f) && naAba(f)), e.currentTarget);
$('abas').onkeydown = e => { const lado = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!lado) return; const chaves = Object.keys(ABAS); aba = chaves[(chaves.indexOf(aba) + lado + chaves.length) % chaves.length]; mostrar(); $('abas').querySelector('[aria-selected=true]').focus(); };
for (const r of document.querySelectorAll('[name=fundo]')) r.onchange = () => { document.body.dataset.fundo = branco() ? 'branco' : 'transparente'; };
let dentro = 0; const temArquivo = e => e.dataTransfer?.types.includes('Files'), cobrir = sim => $('solte').classList.toggle('ativo', sim);
addEventListener('dragenter', e => { if (temArquivo(e)) { dentro++; cobrir(true); } });
addEventListener('dragleave', e => { if (temArquivo(e) && --dentro <= 0) { dentro = 0; cobrir(false); } });
addEventListener('dragover', e => { if (temArquivo(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!temArquivo(e)) return; e.preventDefault(); dentro = 0; cobrir(false); if (aberto && !document.querySelector('dialog[open]')) adicionar(e.dataTransfer.files); });
addEventListener('beforeunload', e => { if (!trocando && fotos.some(f => naFila(f) || feita(f) && !f.baixada || noQuadro(f) && mexido(f))) e.preventDefault(); });

// ---------- abertura ----------

// Atualizar recarrega a página, e as fotos só existem nesta janela.
function confirmarTroca() {
  const n = fotos.filter(f => !f.baixada && f.estado !== 'erro').length; if (!n) return true;
  return new Promise(responder => {
    let sim = false; const d = janela('Baixe as fotos antes de atualizar', criar('p', { textContent: `${contagem(n, 'foto ainda não foi baixada', 'fotos ainda não foram baixadas')}. Ao atualizar, ${n === 1 ? 'ela some' : 'elas somem'} daqui.` }),
      criar('div', { className: 'botoes' }, criar('button', { className: 'principal', textContent: 'Voltar às fotos', onclick: () => d.close() }), criar('button', { className: 'contorno', textContent: 'Atualizar mesmo assim', onclick() { sim = true; d.close(); } })));
    d.addEventListener('close', () => responder(sim));
  });
}

// O service worker guarda o app para abrir sem internet e libera os vários núcleos. Na primeira visita é preciso recarregar uma vez.
async function instalar() {
  if (!navigator.serviceWorker) return;
  const registro = await navigator.serviceWorker.register('../sw.js', { updateViaCache: 'none' });
  vigiar(registro, { versao: VERSAO, ocupada: () => fotos.length > 0, confirmar: confirmarTroca });
  if (crossOriginIsolated) return;
  await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 15000))]);
  if (registro.active && Date.now() - (+sessionStorage.recarregou || 0) > 20000) { sessionStorage.recarregou = Date.now(); location.reload(); await new Promise(() => {}); }
}

async function ligar() {
  $('repetir').hidden = true;
  const mb = n => Math.round(n / 1e6);
  try {
    const r = await garantir((feito, total) => situar(`Preparando o programa: ${mb(feito)} de ${mb(total)} MB. Só acontece uma vez.`, feito / total));
    programaPronto = true; guardado = r.guardou && !!navigator.serviceWorker?.controller; andamento(); usarPreparo().pedir({ tarefa: 'ligar' }).catch(() => {}); abrirFotos(); andar();
  } catch (erro) { console.warn(erro); situar('A preparação parou no meio, talvez por falta de internet. O que já baixou está guardado.'); $('repetir').hidden = false; }
}
$('repetir').onclick = ligar;

// Só entra quem a tela inicial conferiu no banco. Esta página não fala com servidor nenhum, para que nenhuma foto tenha como sair,
// então a conferência é feita lá e chega aqui como um prazo. O programa em si é público e não contém dado de ninguém.
if (!(+localStorage.getItem('identifica.passe') > Date.now())) { location.replace('../#removedor'); await new Promise(() => {}); }

ligarPausa(); situar('Abrindo');
await instalar().catch(erro => console.warn('Sem service worker:', erro.message)); // sem ele o app funciona, só que mais devagar e com internet
aberto = true; for (const b of document.querySelectorAll('[data-escolher]')) b.disabled = false;
await ligar();

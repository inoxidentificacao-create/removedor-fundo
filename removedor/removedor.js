// Removedor de fundo: tela e fila de trabalho. As fotos ficam só na memória desta janela: nada é gravado nem enviado.
import { garantir } from '../motor/baixa.js';
import { abrirPdf, ehPdf } from '../motor/arquivos.js';
import { avaliar, SELOS } from '../motor/avisos.js';
import { desenhar, gerarArquivo, prepararCamada } from '../motor/desenho.js';
import { nomeDeSaida, nomesUnicos, zip } from '../motor/saida.js';
import { ligarAjuste } from './ajustar.js';
import { ligarPausa } from '../tela.js';

const VERSAO = '2.2.0';
const $ = id => document.getElementById(id), criar = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const ABAS = { todas: 'Todas', prontas: 'Prontas', revisar: 'Revisar', outra: 'Pedir outra' };
let fotos = [], aba = 'todas', numero = 0, aberto = false, programaPronto = false, andando = false, guardado = false, emUso;

const feita = f => f.estado === 'pronta', esperando = f => f.estado === 'esperando' || f.estado === 'recortando';
const grupo = f => f.estado === 'erro' ? 'outra' : !feita(f) ? null : f.conferida || f.selo === 'pronta' ? 'prontas' : f.selo;
const naAba = f => aba === 'todas' || grupo(f) === aba;
const branco = () => document.querySelector('[name=fundo]:checked').value === 'branco';

// ---------- situação ----------

function situar(texto, parte = 0) { $('situacao').textContent = texto; $('fio').style.cssText = parte ? `transform: scaleX(${parte})` : 'transition: none'; }
const tempos = [];
function andamento() {
  if (!programaPronto) return;
  const total = fotos.length, feitas = fotos.filter(f => !esperando(f)).length, media = tempos.reduce((s, t) => s + t, 0) / tempos.length;
  if (andando && feitas < total) {
    const s = media * (total - feitas), resta = !tempos.length ? '' : s < 55 ? `, cerca de ${Math.max(5, Math.round(s / 5) * 5)} s` : `, cerca de ${Math.round(s / 60)} min`;
    situar(`Recortando ${feitas + 1} de ${total}${resta}`, (feitas + 0.5) / total); document.title = `(${feitas + 1} de ${total}) Removedor de fundo | Identifica+`;
  } else {
    document.title = 'Removedor de fundo | Identifica+';
    const prontas = fotos.filter(feita), conferir = prontas.filter(f => grupo(f) !== 'prontas').length, falhas = total - prontas.length;
    if (total) situar([prontas.length === 1 ? '1 foto recortada.' : `${prontas.length || 'Nenhuma'} ${prontas.length ? 'fotos recortadas' : 'foto recortada'}.`, conferir && `${conferir === 1 ? '1 pede' : `${conferir} pedem`} a sua conferência.`, falhas && `${falhas} não ${falhas === 1 ? 'deu' : 'deram'} certo.`].filter(Boolean).join(' '));
    else situar(`Pronto para usar${guardado ? ', mesmo sem internet' : ''}.${crossOriginIsolated ? '' : ' Neste navegador cada foto demora mais.'}`);
  }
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

async function abrir(f, extra) {
  const { imagem, paginas = 1 } = await ehPdf(f.arquivo) ? await abrirPdf(f.arquivo) : {};
  f.paginas = paginas;
  return usarPreparo().pedir({ arquivo: f.arquivo, imagem, ...extra }, imagem ? [imagem] : []);
}

async function recortar(f) {
  let p;
  try { p = await abrir(f); } catch { Object.assign(f, { estado: 'erro', motivos: ['Não consegui abrir este arquivo'] }); return; }
  f.antes ??= URL.createObjectURL(p.antes); pintar(f);
  for (let vez = 1; ; vez++) try {
    const r = await usarModelo().pedir(p, [p.rgba.buffer]);
    tempos.push((r.tempos.modelo + r.tempos.recorte) / 1000);
    const { selo, motivos } = avaliar({ ...p.medidas, topoCortado: r.topoCortado, coladaNaCamera: r.colada, inclinacaoRestante: p.rosto ? p.rosto.giro - r.giro : 0 });
    if (f.paginas > 1) motivos.push(`PDF com ${f.paginas} páginas: usei só a primeira`);
    Object.assign(f, { estado: 'pronta', camada: r.camada, lados: r.lados, faixa: r.faixa, automatico: { matriz: r.matriz, giro: r.giro }, selo, motivos });
    f.ajuste = semAjuste(f); trocarMiniatura(f, r.depois); return;
  } catch (erro) {
    console.warn('Falha no recorte:', erro.message); soltarModelo();
    if (vez === 2) { Object.assign(f, { estado: 'erro', motivos: [/memory|alloc/i.test(erro.message) ? 'Faltou memória. Feche outros programas e tente de novo' : 'O recorte falhou nesta foto'], repetir: true }); return; }
    p = await abrir(f);
  }
}
const semAjuste = f => ({ ...f.automatico, zoom: 1, extra: 0, brilho: 1 });
function trocarMiniatura(f, blob) { if (f.depois) URL.revokeObjectURL(f.depois); f.depois = URL.createObjectURL(blob); }

async function andar() {
  if (andando || !programaPronto) return;
  andando = true; clearTimeout(descanso);
  for (let f; (f = fotos.find(x => x.estado === 'esperando')); ) { f.estado = 'recortando'; pintar(f); andamento(); await recortar(f).catch(erro => { console.warn(erro.message); Object.assign(f, { estado: 'erro', motivos: ['Algo deu errado nesta foto'], repetir: true }); }); pintar(f); contar(); }
  andando = false; andamento(); descanso = setTimeout(soltarModelo, 180000);
}

function adicionar(arquivos) {
  const novas = [...arquivos].map(a => ({ id: ++numero, nome: a.name, arquivo: a, estado: 'esperando', motivos: [] }));
  if (!novas.length) return;
  emUso ??= navigator.locks?.request('identifica.fotos', { mode: 'shared' }, () => new Promise(() => {})); // enquanto houver trabalho aqui, a tela inicial não troca a versão do programa
  fotos.push(...novas); aba = 'todas'; mostrar(); andar(); andamento(); adiantarMiniaturas();
}
// Mostra as fotos originais logo, antes de chegar a vez de cada uma.
function adiantarMiniaturas() { for (const f of fotos) if (f.estado === 'esperando' && !f.antes) abrir(f, { soMiniatura: true }).then(({ antes }) => { f.antes ??= URL.createObjectURL(antes); pintar(f); }, () => {}); }

// ---------- grade ----------

$('abas').append(...Object.keys(ABAS).map(chave => { const b = criar('button', { role: 'tab', onclick: () => { aba = chave; mostrar(); } }); b.dataset.chave = chave; return b; }));

function montar(f) {
  const img = classe => criar('div', { className: classe }), botao = (nome, acao) => criar('button', { className: 'texto', textContent: nome, onclick: acao });
  f.pecas = {
    antes: img('antes'), depois: img('depois'), nome: criar('h3', { textContent: f.nome, title: f.nome }), selo: criar('p', { className: 'selo' }), motivo: criar('p', { className: 'estado' }),
    ajustar: botao('Ajustar', () => ajuste.abrir(f)), baixar: botao('Baixar', e => baixar([f], e.currentTarget)), repetir: botao('Tentar de novo', () => { Object.assign(f, { estado: 'esperando', motivos: [], repetir: false }); pintar(f); contar(); andar(); }), remover: botao('Remover', () => remover([f])),
  };
  const q = f.pecas, par = criar('div', { className: 'par', onclick: () => feita(f) && ajuste.abrir(f) }, q.antes, q.depois);
  f.el = criar('li', { className: 'foto' }, par, q.nome, criar('div', {}, q.selo, q.motivo), criar('div', { className: 'acoes' }, q.ajustar, q.baixar, q.repetir, q.remover));
}
function pintar(f) {
  if (!f.el) montar(f);
  const q = f.pecas, foto = (onde, url, alt) => { if (!url) return; const i = onde.querySelector('img') ?? onde.appendChild(criar('img', { alt, decoding: 'async' })); if (i.src !== url) i.src = url; };
  f.el.dataset.estado = f.estado; foto(q.antes, f.antes, `Original de ${f.nome}`);
  if (feita(f)) { q.depois.textContent === '' || (q.depois.textContent = ''); foto(q.depois, f.depois, `Recorte de ${f.nome}`); }
  else q.depois.textContent = { esperando: 'Na fila', recortando: 'Recortando', erro: 'Sem recorte' }[f.estado];
  q.selo.hidden = esperando(f); q.selo.dataset.selo = f.conferida ? 'pronta' : f.estado === 'erro' ? 'outra' : f.selo; q.selo.textContent = (f.estado === 'erro' ? 'Não deu certo' : f.conferida ? 'Conferida' : SELOS[f.selo]) + (f.baixada ? ', já baixada' : '');
  q.motivo.textContent = f.conferida ? '' : f.motivos.join('. '); q.ajustar.hidden = q.baixar.hidden = !feita(f); q.repetir.hidden = !f.repetir; f.el.hidden = !naAba(f);
}
function contar() {
  const n = { todas: fotos.length, prontas: 0, revisar: 0, outra: 0 }; for (const f of fotos) { const g = grupo(f); if (g) n[g]++; }
  for (const b of $('abas').children) { const { chave } = b.dataset; b.textContent = `${ABAS[chave]} ${n[chave]}`; b.tabIndex = chave === aba ? 0 : -1; b.setAttribute('aria-selected', chave === aba); }
  const baixaveis = fotos.filter(f => feita(f) && naAba(f)).length, b = $('baixar-todas');
  if (!b.dataset.ocupado) { b.disabled = !baixaveis; b.textContent = baixaveis ? `Baixar ${baixaveis} ${baixaveis === 1 ? 'foto' : 'fotos'}` : 'Baixar'; }
  const vazio = fotos.length && !fotos.some(naAba); $('vazio').hidden = !vazio; if (vazio) $('vazio').textContent = 'Nenhuma foto nesta lista.';
}
function mostrar() {
  $('inicio').hidden = fotos.length > 0; $('trabalho').hidden = !fotos.length;
  for (const f of fotos) pintar(f);
  const lista = fotos.map(f => f.el), atual = [...$('grade').children]; if (lista.length !== atual.length || lista.some((el, i) => el !== atual[i])) $('grade').replaceChildren(...lista);
  contar();
}

// ---------- baixar ----------

const abrirCamada = async f => prepararCamada(await createImageBitmap(f.camada), f.lados, f.faixa);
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

// ---------- remover e desfazer ----------

let relogioAviso, desfazer, esquecer;
function avisar(texto, voltar, aoEsquecer) {
  clearTimeout(relogioAviso); esquecer?.(); esquecer = aoEsquecer; const caixa = $('aviso'); caixa.firstElementChild.textContent = texto; caixa.lastElementChild.hidden = !voltar; desfazer = voltar; caixa.hidden = false;
  relogioAviso = setTimeout(() => { caixa.hidden = true; esquecer?.(); desfazer = esquecer = null; }, 8000);
}
$('aviso').lastElementChild.onclick = () => { clearTimeout(relogioAviso); $('aviso').hidden = true; desfazer?.(); desfazer = esquecer = null; };
function remover(saem) {
  const antes = fotos; fotos = fotos.filter(f => !saem.includes(f)); if (!fotos.length) aba = 'todas';
  mostrar(); andamento();
  avisar(saem.length === 1 ? 'Foto removida.' : `${saem.length} fotos removidas.`, () => { fotos = [...antes, ...fotos.filter(f => !antes.includes(f))]; mostrar(); andar(); andamento(); }, () => { for (const f of saem) { URL.revokeObjectURL(f.antes); URL.revokeObjectURL(f.depois); } });
}

// ---------- janelas ----------

const ajuste = ligarAjuste({
  lista: () => fotos.filter(f => feita(f) && naAba(f)), abrirCamada, semAjuste, branco, pendente: f => ['revisar', 'outra'].includes(grupo(f)),
  selo: f => ({ selo: f.conferida ? 'pronta' : f.selo, texto: f.conferida ? 'Conferida' : [SELOS[f.selo], ...f.motivos].join('. ') }),
  async aoMudar(f, camada) { const c = new OffscreenCanvas(450, 600); desenhar(c.getContext('2d', { willReadFrequently: true }), camada, f.ajuste); f.baixada = false; trocarMiniatura(f, await c.convertToBlob({ type: 'image/webp', quality: 0.9 })); pintar(f); contar(); },
  aoAprovar(f) { f.conferida = true; pintar(f); contar(); andamento(); }, aoFechar: mostrar,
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

// Clique duplo vale por um, e tecla presa também. Sem isso, dois cliques na foto abririam e fechariam o ajuste, "Remover" levaria a foto seguinte e "Aprovar" aprovaria outra sem ninguém ver.
let ultimo = { hora: -1e9 };
addEventListener('click', e => {
  if (!e.detail || e.target.closest('label, input, a')) return;
  if (e.timeStamp - ultimo.hora < 400 && Math.hypot(e.clientX - ultimo.x, e.clientY - ultimo.y) < 8) { e.stopImmediatePropagation(); e.preventDefault(); }
  else ultimo = { hora: e.timeStamp, x: e.clientX, y: e.clientY };
}, true);
addEventListener('keydown', e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); });
for (const b of document.querySelectorAll('[data-escolher]')) b.onclick = () => $('arquivos').click();
$('arquivos').onchange = e => { adicionar(e.target.files); e.target.value = ''; };
$('limpar').onclick = () => remover(fotos);
$('baixar-todas').onclick = e => baixar(fotos.filter(f => feita(f) && naAba(f)), e.currentTarget);
$('abas').onkeydown = e => { const lado = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!lado) return; const chaves = Object.keys(ABAS); aba = chaves[(chaves.indexOf(aba) + lado + chaves.length) % chaves.length]; mostrar(); $('abas').querySelector('[aria-selected=true]').focus(); };
for (const r of document.querySelectorAll('[name=fundo]')) r.onchange = () => { document.body.dataset.fundo = branco() ? 'branco' : 'transparente'; };
let dentro = 0; const temArquivo = e => e.dataTransfer?.types.includes('Files'), cobrir = sim => $('solte').classList.toggle('ativo', sim);
addEventListener('dragenter', e => { if (temArquivo(e)) { dentro++; cobrir(true); } });
addEventListener('dragleave', e => { if (temArquivo(e) && --dentro <= 0) { dentro = 0; cobrir(false); } });
addEventListener('dragover', e => { if (temArquivo(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!temArquivo(e)) return; e.preventDefault(); dentro = 0; cobrir(false); if (aberto && !document.querySelector('dialog[open]')) adicionar(e.dataTransfer.files); });
addEventListener('beforeunload', e => { if (fotos.some(f => esperando(f) || feita(f) && !f.baixada)) e.preventDefault(); });

// ---------- abertura ----------

// O service worker guarda o app para abrir sem internet e libera os vários núcleos. Na primeira visita é preciso recarregar uma vez.
async function instalar() {
  if (!navigator.serviceWorker) return;
  let atualizando = false;
  const registro = await navigator.serviceWorker.register('../sw.js', { updateViaCache: 'none' });
  const trocar = () => { atualizando = true; registro.waiting?.postMessage('atualizar'); }, novidade = () => { if (registro.waiting && navigator.serviceWorker.controller) fotos.length ? $('atualizar').hidden = false : trocar(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (atualizando) location.reload(); });
  registro.addEventListener('updatefound', () => { const novo = registro.installing; novo?.addEventListener('statechange', () => { if (novo.state === 'installed') novidade(); }); });
  $('atualizar').onclick = trocar; novidade();
  if (crossOriginIsolated) return;
  await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 15000))]);
  if (registro.active && Date.now() - (+sessionStorage.recarregou || 0) > 20000) { sessionStorage.recarregou = Date.now(); location.reload(); await new Promise(() => {}); }
}

async function ligar() {
  $('repetir').hidden = true;
  const mb = n => Math.round(n / 1e6);
  try {
    const r = await garantir((feito, total) => situar(`Preparando o programa: ${mb(feito)} de ${mb(total)} MB. Só acontece uma vez.`, feito / total));
    programaPronto = true; guardado = r.guardou && !!navigator.serviceWorker?.controller; andamento(); usarPreparo().pedir({ ligar: true }).catch(() => {}); andar();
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

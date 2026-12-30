// Identifica+: entrada, ativação do acesso, caixinhas e caminho para cada área.
// Esconder uma caixinha é só conforto. A permissão de verdade é conferida pelo banco a cada pedido.
import { ativar, chamar, entrar, sair, temSessao } from './banco.js';
import { $, campo, criar, formulario, mostrar } from './tela.js';

const VERSAO = '2.0.0', EU = 'identifica.eu', PASSE = 'identifica.passe', HORA = 36e5;

// Uma linha por área. `para` diz quais papéis veem. Sem `ir`, a área ainda não existe e aparece em "Em breve".
// `desenho` é o nome do template (área pronta) ou do símbolo (em breve) no fim de index.html.
const AREAS = [
  { nome: 'Removedor de fundo', texto: 'Foto do crachá pronta, em 3x4.', desenho: 'd-removedor', ir: 'removedor/', para: ['identificacao', 'gestor'] },
  { nome: 'Gestão', texto: 'Quem pode entrar e o histórico.', desenho: 'd-gestao', ir: '#gestao', para: ['gestor'] },
  { nome: 'Agendamento', desenho: 'i-agenda' },
  { nome: 'Entrada de veículo', desenho: 'i-veiculo' },
  { nome: 'Avaliação', desenho: 'i-estrela' },
  { nome: 'Reclamações', desenho: 'i-balao' },
];

// ---------- quem está usando ----------

const eu = () => { try { return temSessao() ? JSON.parse(localStorage.getItem(EU)) : null; } catch { return null; } };
const pode = (area, papel = eu()?.papel) => !!area.ir && area.para.includes(papel), usaRemovedor = papel => pode(AREAS.find(a => a.ir === 'removedor/'), papel);
const liberar = ate => localStorage.setItem(PASSE, ate), liberado = () => +localStorage.getItem(PASSE) > Date.now(); // até quando o removedor abre direto, sem passar por aqui

function esquecer(aviso = '', encerrada = !!aviso) { localStorage.removeItem(EU); localStorage.removeItem(PASSE); recado = aviso; sair(encerrada); }

// Confere no banco se o acesso continua valendo. Sem resposta do servidor ninguém é expulso: vale a última conferência, por até 7 dias.
// Quem acabou de entrar ainda não tem conferência nenhuma; aí a falha volta para a tela explicar.
async function conferir() {
  const antes = eu()?.papel;
  try {
    const novo = await chamar('meu_acesso'); if (!novo) { esquecer('Sua sessão terminou. Entre de novo.'); return rota(); }
    localStorage.setItem(EU, JSON.stringify({ ...novo, conferido: Date.now() })); usaRemovedor(novo.papel) ? liberar(Date.now() + 12 * HORA) : localStorage.removeItem(PASSE);
    if (antes && antes !== novo.papel) rota();
  } catch (e) {
    if (e.status === 401) { esquecer(e.message); return rota(); }
    if (!eu()) throw e;
    const limite = eu().conferido + 7 * 24 * HORA; if (usaRemovedor() && Date.now() < limite) liberar(Math.min(Date.now() + HORA, limite));
  }
}

// ---------- telas ----------

let recado = '', ativando = false;
const porta = (titulo, apoio, ...resto) => criar('section', { className: 'porta' }, criar('h1', { textContent: titulo }), ...(apoio ? [criar('p', { className: 'apoio' }, ...[apoio].flat())] : []), ...resto);

function telaEntrar(email = '') {
  const f = formulario({ botao: 'Entrar', ocupado: 'Entrando', async enviar(d) { await entrar(d.email, d.senha); recado = ''; await conferir(); if (eu()) rota(); } },
    campo('E-mail', { name: 'email', type: 'email', autocomplete: 'username', inputMode: 'email', value: email }), campo('Senha', { name: 'senha', type: 'password', autocomplete: 'current-password' }));
  const aviso = criar('p', { className: 'recado', textContent: recado, hidden: !recado }); aviso.setAttribute('role', 'status');
  mostrar('', porta('Entre com seu e-mail', '', aviso, f, criar('p', { className: 'nota', textContent: 'Primeiro acesso ou senha esquecida? Peça um link à gestão.' })));
  if (matchMedia('(pointer: fine)').matches) f.elements[email ? 'senha' : 'email'].focus();
}

async function telaAtivar(codigo) {
  ativando = true;
  mostrar('', porta('Crie a sua senha', 'Conferindo o link'));
  let convite; try { convite = await ativar(codigo); } catch (e) {
    const usado = e.status === 410 || e.status === 400;
    return mostrar('', porta(usado ? 'Este link não vale mais' : 'Não deu para abrir o link', e.message, criar('button', { className: 'principal', textContent: !usado ? 'Tentar de novo' : eu() ? 'Ir para o início' : 'Ir para a entrada', onclick: () => usado ? rota() : telaAtivar(codigo) })));
  }
  const f = formulario({ botao: 'Criar senha e entrar', ocupado: 'Criando', async enviar({ senha }) {
    await ativar(codigo, senha);
    try { esquecer('', eu()?.email === convite.email); await entrar(convite.email, senha); await conferir(); rota(); } catch { recado = 'Senha criada. Entre com ela.'; telaEntrar(convite.email); }
  } }, criar('input', { type: 'email', name: 'email', autocomplete: 'username', value: convite.email, hidden: true, readOnly: true }), campo('Senha', { name: 'senha', type: 'password', autocomplete: 'new-password' }),
  criar('p', { className: 'nota', textContent: 'Pelo menos 10 caracteres. Uma frase curta funciona bem: fácil de lembrar e difícil de adivinhar.' }));
  mostrar('', porta('Crie a sua senha', [criar('strong', { textContent: convite.nome }), convite.email], f)); if (matchMedia('(pointer: fine)').matches) f.elements.senha.focus();
}

function telaInicio() {
  const abertas = AREAS.filter(a => pode(a)), breve = AREAS.filter(a => !a.ir);
  mostrar('', criar('section', { className: 'inicio' }, criar('h1', { textContent: 'Do que você precisa?' }),
    criar('ul', { className: 'caixas' }, ...abertas.map(a => criar('li', {}, criar('a', { href: a.ir }, criar('div', { className: 'desenho' }, $(a.desenho).content.cloneNode(true)), criar('div', {}, criar('h2', { textContent: a.nome }), criar('p', { textContent: a.texto })))))),
    criar('h2', { className: 'breve', textContent: 'Em breve' }),
    criar('ul', { className: 'futuras' }, ...breve.map(a => criar('li', {}, simbolo(a.desenho), criar('h3', { textContent: a.nome }))))));
}
function simbolo(id) { const [svg, uso] = ['svg', 'use'].map(t => document.createElementNS('http://www.w3.org/2000/svg', t)); uso.setAttribute('href', `#${id}`); svg.ariaHidden = 'true'; svg.append(uso); return svg; }

async function telaGestao() { try { (await import('./gestao.js')).abrir({ eu: eu(), conferir }); } catch { semResposta('a gestão', telaGestao); } }

async function irAoRemovedor() {
  if (!liberado()) { mostrar('', porta('Abrindo o removedor', 'Conferindo o seu acesso')); await conferir(); }
  if (liberado()) location.replace('removedor/'); else if (eu()) semResposta('o removedor', irAoRemovedor);
}

const semResposta = (oque, denovo) => mostrar('', porta(`Não deu para abrir ${oque}`, 'O servidor não respondeu. Confira a internet e tente de novo.', criar('button', { className: 'principal', textContent: 'Tentar de novo', onclick: denovo })));

// ---------- caminho ----------

function rota() {
  const [nome, codigo] = location.hash.slice(1).split('='), pessoa = eu(); ativando = false;
  $('conta').hidden = !pessoa; $('inicio').hidden = !(nome === 'gestao' && pessoa?.papel === 'gestor'); $('quem').textContent = pessoa?.nome ?? '';
  if (nome === 'ativar') { history.replaceState(null, '', location.pathname); return telaAtivar(codigo); } // o código não fica no endereço nem no histórico do navegador
  if (!pessoa) return telaEntrar();
  if (nome === 'removedor' && usaRemovedor()) return irAoRemovedor();
  if (nome === 'gestao' && pessoa.papel === 'gestor') return telaGestao();
  telaInicio();
}

$('sair').onclick = () => { esquecer(); history.replaceState(null, '', location.pathname); rota(); };
$('versao').textContent = VERSAO;

// Quem não quer movimento para o desenho, e a escolha fica valendo neste computador.
const PARADA = 'identifica.parada', parar = sim => { document.documentElement.toggleAttribute('data-parada', sim); $('pausar').ariaLabel = sim ? 'Continuar a animação' : 'Pausar a animação'; };
parar(!!localStorage.getItem(PARADA));
$('pausar').onclick = () => { const sim = !localStorage.getItem(PARADA); sim ? localStorage.setItem(PARADA, 1) : localStorage.removeItem(PARADA); parar(sim); };

$('abrir-privacidade').onclick = () => $('privacidade').showModal();
$('fechar-privacidade').onclick = () => $('privacidade').close();
// Clique fora fecha a janela, menos a que tem algo para copiar ou preencher.
addEventListener('click', e => { const d = e.target; if (d.tagName !== 'DIALOG' || d.querySelector('input')) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); });
addEventListener('hashchange', rota);
addEventListener('storage', e => { const papel = x => JSON.parse(x ?? 'null')?.papel; if (e.key === EU && !ativando && papel(e.oldValue) !== papel(e.newValue)) rota(); }); // entrou ou saiu em outra janela

// Guarda o programa para abrir rápido e sem internet, e troca de versão quando ninguém perde nada com isso.
async function instalar() {
  if (!navigator.serviceWorker) return;
  const endereco = globalThis.trustedTypes?.createPolicy('identifica', { createScriptURL: () => 'sw.js' }).createScriptURL('') ?? 'sw.js', registro = await navigator.serviceWorker.register(endereco, { updateViaCache: 'none' });
  let trocando = false; const trocar = () => { trocando = true; registro.waiting?.postMessage('atualizar'); };
  const novidade = async () => {
    if (!registro.waiting || !navigator.serviceWorker.controller) return;
    const fotosAbertas = (await navigator.locks.query()).held.some(l => l.name === 'identifica.fotos'), digitando = ativando || document.querySelector('dialog[open]') || [...document.querySelectorAll('input')].some(i => !i.readOnly && i.value);
    fotosAbertas || digitando ? $('atualizar').hidden = false : trocar();
  };
  $('atualizar').onclick = trocar; navigator.serviceWorker.addEventListener('controllerchange', () => { if (trocando) location.reload(); });
  registro.addEventListener('updatefound', () => { const novo = registro.installing; novo?.addEventListener('statechange', () => { if (novo.state === 'installed') novidade(); }); }); novidade();
}

if (self === top) { rota(); if (eu() && !ativando && location.hash !== '#removedor') conferir(); instalar().catch(e => console.warn('Sem service worker:', e.message)); }
else document.body.replaceChildren(criar('p', { className: 'fora', textContent: 'Abra o Identifica+ em uma janela própria.' })); // dentro de outro site, a tela de entrada poderia ser uma armadilha

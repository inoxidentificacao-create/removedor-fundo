// Aviso de versão nova. O navegador traz o programa novo em segundo plano e, quando ele já está inteiro neste computador, uma faixa no alto diz que a tela é da versão anterior.
// A troca só acontece quando a pessoa clica em Atualizar ou quando todas as janelas são fechadas. Este arquivo não importa nenhum outro: veja REMOVEDOR em sw.js.
const CADA = 10 * 60e3, FOTOS = 'identifica.fotos';
export let trocando = false;

// Com fotos em uma janela do removedor, nenhuma outra troca a versão por baixo dela: a tela antiga buscaria peças da nova e o trabalho se perderia.
let soltar = null;
export function segurar(temFotos) {
  if (temFotos === !!soltar) return;
  if (soltar) { soltar(); soltar = null; return; }
  const ate = new Promise(r => { soltar = r; }); navigator.locks?.request(FOTOS, { mode: 'shared' }, () => ate);
}
const fotosEmOutraJanela = async () => ((await navigator.locks?.query())?.held ?? []).filter(l => l.name === FOTOS).length > (soltar ? 1 : 0);

// `versao` é a desta página. `ocupada` diz se ela perderia algo ao recarregar sem ninguém pedir; `confirmar`, se pode recarregar depois do clique.
export function vigiar(registro, { versao, ocupada, confirmar = () => true }) {
  const navegador = navigator.serviceWorker, faixa = document.getElementById('faixa'), frase = document.createElement('p'), botao = document.createElement('button');
  frase.textContent = 'Você está vendo uma versão anterior do Identifica+.'; botao.textContent = 'Atualizar';
  const avisar = () => { if (faixa.hasChildNodes()) return; const dentro = document.createElement('div'); dentro.append(frase, botao); faixa.append(dentro); };

  // Pergunta a versão ao programa guardado no navegador (sw.js) e segue só se ela for mais nova que a desta página.
  const seMaisNovo = (programa, seguir) => { if (!programa) return; const { port1, port2 } = new MessageChannel(); port1.onmessage = e => { if (e.data.localeCompare(versao, 'pt-BR', { numeric: true }) > 0) seguir(); }; programa.postMessage('versao', [port2]); };
  const ficouParaTras = () => { // a troca já aconteceu, quase sempre por outra janela: esta vai junto, a menos que a pessoa esteja no meio de alguma coisa
    if (ocupada() || Date.now() - sessionStorage.trocou < 20000) return avisar();
    sessionStorage.trocou = Date.now(); location.reload();
  };
  const conferir = () => { seMaisNovo(navegador.controller, ficouParaTras); seMaisNovo(registro.waiting, avisar); };
  const acompanhar = novo => novo?.addEventListener('statechange', () => { if (novo.state === 'installed') conferir(); });
  acompanhar(registro.installing); registro.addEventListener('updatefound', () => acompanhar(registro.installing));
  navegador.addEventListener('controllerchange', () => trocando ? location.reload() : conferir()); conferir();

  botao.onclick = async () => {
    if (await fotosEmOutraJanela()) { frase.textContent = 'Há fotos abertas em outra janela. Termine por lá antes de atualizar.'; return; }
    if (!await confirmar()) return;
    trocando = true; botao.disabled = true; botao.textContent = 'Atualizando';
    setTimeout(() => location.reload(), registro.waiting ? 5000 : 0); registro.waiting?.postMessage('atualizar'); // a troca leva menos de um segundo; a espera só vence se o programa antigo ainda estiver baixando algo grande
  };

  let ultima = Date.now(); // abrir a página já confere se há versão nova
  const procurar = () => { if (document.hidden || Date.now() - ultima < CADA) return; ultima = Date.now(); registro.update().catch(() => {}); conferir(); };
  setInterval(procurar, 60e3); document.addEventListener('visibilitychange', procurar);
}

// Peças pequenas usadas por todas as telas. Texto entra sempre como texto, nunca como código.
export const $ = id => document.getElementById(id);
export const criar = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };

// A classe da primeira parte (porta, inicio ou gestao) também arruma a moldura em volta: veja data-tela em estilo.css.
export function mostrar(titulo, ...partes) {
  $('tela').replaceChildren(...partes); document.body.dataset.tela = partes[0].className; document.title = titulo ? `${titulo} | Identifica+` : 'Identifica+'; scrollTo(0, 0);
  const h = $('tela').querySelector('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}

// O botão que para o desenho da capa. A escolha vale para todas as telas neste computador.
export function ligarPausa() {
  const PARADA = 'identifica.parada', b = $('pausar'), parar = sim => { document.documentElement.toggleAttribute('data-parada', sim); b.ariaLabel = sim ? 'Continuar a animação' : 'Pausar a animação'; };
  parar(!!localStorage.getItem(PARADA));
  b.onclick = () => { const sim = !localStorage.getItem(PARADA); sim ? localStorage.setItem(PARADA, 1) : localStorage.removeItem(PARADA); parar(sim); };
}

// O botão responde na hora, não aceita o segundo clique e volta ao normal no fim, dando certo ou não.
export async function ocupar(botao, texto, tarefa) {
  if (botao.disabled) return;
  const antes = botao.textContent; botao.style.minWidth = `${botao.offsetWidth}px`; botao.disabled = true; botao.ariaBusy = 'true'; botao.textContent = texto;
  try { return await tarefa(); } finally { botao.disabled = false; botao.ariaBusy = null; botao.textContent = antes; botao.style.minWidth = ''; }
}

export function campo(nome, props) {
  const id = `campo-${props.name}`, entrada = criar('input', { id, required: true, spellcheck: false, autocapitalize: 'none', ...props }), e = criar('div', { className: 'campo' }, criar('label', { htmlFor: id, textContent: nome }), entrada);
  if (props.type === 'password') { const ver = criar('button', { type: 'button', className: 'texto', textContent: 'Mostrar', onclick: () => { const escondida = entrada.type === 'password'; entrada.type = escondida ? 'text' : 'password'; ver.textContent = escondida ? 'Esconder' : 'Mostrar'; entrada.focus(); } }); e.append(ver); }
  return e;
}

// Formulário com uma ação só. O erro aparece junto do botão e o que foi digitado não se perde.
export function formulario({ botao, ocupado, enviar, classe = 'formulario' }, ...partes) {
  const erro = criar('p', { className: 'erro' }), acao = criar('button', { className: 'principal', textContent: botao }); erro.setAttribute('role', 'alert');
  const f = criar('form', { className: classe, noValidate: true, async onsubmit(e) {
    e.preventDefault(); if (acao.disabled) return; erro.textContent = '';
    const vazio = [...f.elements].find(x => x.required && !x.value.trim()); if (vazio) { erro.textContent = `Preencha o campo ${f.querySelector(`[for=${vazio.id}]`).textContent}.`; vazio.focus(); return; }
    await ocupar(acao, ocupado, async () => { try { await enviar(Object.fromEntries(new FormData(f)), f); } catch (x) { erro.textContent = x.message; } });
  } }, ...partes, erro, acao);
  return f;
}

export function janela(titulo, ...partes) {
  const fechar = criar('button', { className: 'texto', textContent: 'Fechar', onclick: () => d.close() }), h = criar('h2', { id: 'janela-titulo', textContent: titulo });
  const d = criar('dialog', { className: 'janela', onclose: () => d.remove() }, criar('div', { className: 'painel-topo' }, h, fechar), ...partes); d.setAttribute('aria-labelledby', h.id); document.body.append(d); d.showModal(); return d;
}

const DATA = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export const quando = d => DATA.format(new Date(d)).replace(',', '');

// Gestão: quem pode entrar, os links de acesso e o que já foi feito. Só chega ao computador de quem administra,
// e mesmo assim cada ação é conferida pelo banco.
import { chamar } from './banco.js';
import { campo, criar, formulario, janela, mostrar, ocupar, quando } from './tela.js';

export function abrir({ eu, conferir }) {
  const recado = criar('p', { className: 'recado', hidden: true }); recado.setAttribute('role', 'status');
  const dizer = texto => { recado.textContent = texto; recado.hidden = !texto; };
  const lista = criar('tbody'), tabela = criar('table', { className: 'pessoas' }, criar('thead', {}, criar('tr', {}, ...['Nome', 'Situação'].map(t => criar('th', { scope: 'col', textContent: t })), criar('td'))), lista), carregando = () => criar('p', { className: 'apoio', textContent: 'Carregando' }), ondePessoas = criar('div', { className: 'espera' });
  const historico = criar('ol', { className: 'historico' }), mais = criar('button', { className: 'texto', textContent: 'Ver mais antigos', hidden: true }), ondeHistorico = criar('div', { className: 'espera' });

  mostrar('Gestão', criar('section', { className: 'gestao' }, criar('h1', { textContent: 'Gestão' }),
    criar('section', {}, criar('h2', { textContent: 'Autorizar e-mail' }), criar('p', { className: 'apoio', textContent: 'A pessoa passa a usar o removedor de fundo. Ela mesma cria a senha, pelo link que aparece em seguida.' }),
      formulario({ botao: 'Autorizar', ocupado: 'Autorizando', classe: 'formulario deitado', async enviar({ nome, email }, f) { dizer(''); const id = await pedir('autorizar', { nome, email }); f.reset(); await gerarLink({ id, nome: nome.trim(), email: email.trim().toLowerCase(), ativa: false }); } },
        campo('Nome', { name: 'nome', maxLength: 80, autocomplete: 'off', autocapitalize: 'words' }), campo('E-mail', { name: 'email', type: 'email', maxLength: 254, autocomplete: 'off' }))),
    criar('section', {}, criar('h2', { textContent: 'Pessoas' }), recado, ondePessoas), criar('section', {}, criar('h2', { textContent: 'Histórico' }), ondeHistorico)));

  // Acesso vencido no meio do uso: a entrada aparece no lugar de uma mensagem sem saída.
  async function pedir(...x) { try { return await chamar(...x); } catch (e) { if (e.status === 401 || e.status === 403) await conferir(); throw e; } }
  const falhou = (onde, erro, denovo) => onde.replaceChildren(criar('p', { className: 'erro', textContent: erro.message }), criar('button', { className: 'contorno', textContent: 'Tentar de novo', onclick: denovo }));

  // ---------- pessoas ----------

  let vez = 0; // resposta atrasada não desenha por cima da mais nova
  async function carregarPessoas() { const minha = ++vez; try { const p = await pedir('pessoas'); if (minha === vez) { lista.replaceChildren(...p.map(linha)); ondePessoas.replaceChildren(tabela); } } catch (e) { if (minha === vez) falhou(ondePessoas, e, comecar); } }
  function situacao(p) {
    if (!p.ativa) return p.link_ate ? `Falta criar a senha. O link vale até ${quando(p.link_ate)}.` : 'Falta criar a senha. Gere um link.';
    return [p.ultimo_acesso ? `Último acesso em ${quando(p.ultimo_acesso)}.` : 'Ainda não entrou.', p.link_ate && `Link para trocar a senha até ${quando(p.link_ate)}.`].filter(Boolean).join(' ');
  }
  function linha(p) {
    const botao = (nome, onclick) => { const b = criar('button', { className: 'texto', textContent: nome, onclick }); b.setAttribute('aria-label', `${nome}: ${p.nome}`); return b; };
    const link = botao(p.ativa ? 'Trocar senha' : 'Gerar link', () => ocupar(link, 'Gerando', async () => { dizer(''); try { await gerarLink(p); } catch (e) { dizer(e.message); } })), acoes = criar('td', { className: 'acoes' }, link);
    if (p.papel !== 'gestor') acoes.append(botao('Remover', () => { dizer(''); confirmarRemocao(p); }));
    return criar('tr', {}, criar('td', {}, criar('strong', { textContent: p.nome }), criar('span', { className: 'email', textContent: p.email })), criar('td', {}, ...(p.papel === 'gestor' ? [criar('span', { className: 'papel', textContent: 'Administra o sistema. ' })] : []), situacao(p)), acoes);
  }

  // ---------- link ----------

  async function gerarLink(p) {
    const { codigo, vence_em } = await pedir('novo_link', { id: p.id }); carregarPessoas(); carregarHistorico();
    if (p.email === eu.email) { location.hash = `ativar=${codigo}`; return; } // a própria senha: não há para quem enviar
    const link = new URL(`./#ativar=${codigo}`, location.href).href, texto = `Olá, ${p.nome}.\r\n\r\nAbra o link abaixo para criar a sua senha do Identifica+:\r\n\r\n${link}\r\n\r\nEle vale até ${quando(vence_em)} e serve uma vez só. Não repasse: quem abrir cria a senha no seu lugar.`;
    const copiar = criar('button', { className: 'contorno', textContent: 'Copiar link', async onclick() { try { await navigator.clipboard.writeText(link); copiar.textContent = 'Copiado'; } catch { endereco.select(); copiar.textContent = 'Use Ctrl+C'; } setTimeout(() => { copiar.textContent = 'Copiar link'; }, 2500); } }), endereco = criar('input', { type: 'text', readOnly: true, value: link, onfocus: () => endereco.select() }); endereco.setAttribute('aria-label', 'Link de acesso');
    janela(`Link de ${p.nome}`, criar('p', { textContent: `Envie só para a própria pessoa: quem abrir o link cria a senha. Vale até ${quando(vence_em)}, uma vez só${p.ativa ? ', e a senha atual continua valendo até lá' : ''}.` }), criar('div', { className: 'campo' }, endereco),
      criar('div', { className: 'botoes' }, criar('a', { className: 'principal', textContent: 'Enviar por e-mail', href: `mailto:${p.email}?subject=${encodeURIComponent('Seu acesso ao Identifica+')}&body=${encodeURIComponent(texto)}` }), copiar));
  }

  // ---------- remover ----------

  function confirmarRemocao(p) {
    const erro = criar('p', { className: 'erro' }), sim = criar('button', { className: 'perigo', textContent: 'Remover acesso', onclick: () => ocupar(sim, 'Removendo', async () => { try { await pedir('remover', { id: p.id }); d.close(); dizer(`${p.nome} não entra mais.`); carregarPessoas(); carregarHistorico(); } catch (e) { erro.textContent = e.message; } }) }); erro.setAttribute('role', 'alert');
    const d = janela('Remover acesso', criar('p', { textContent: `${p.nome} deixa de entrar agora, mesmo que esteja com o Identifica+ aberto. A conta e a senha são apagadas.` }), erro, criar('div', { className: 'botoes' }, sim, criar('button', { className: 'contorno', textContent: 'Cancelar', onclick: () => d.close() })));
  }

  // ---------- histórico ----------

  let ultimo = null;
  const ato = r => criar('li', {}, criar('time', { dateTime: r.quando, textContent: quando(r.quando) }), criar('span', {}, `${r.quem} ${r.fez}${r.com ? ` ${r.com}` : ''}`));
  async function carregarHistorico() { try { const r = await pedir('historico'); historico.replaceChildren(...r.map(ato)); ondeHistorico.replaceChildren(historico, mais); seguir(r); if (!r.length) ondeHistorico.replaceChildren(criar('p', { className: 'apoio', textContent: 'Nada registrado ainda.' })); } catch (e) { falhou(ondeHistorico, e, carregarHistorico); } }
  const seguir = r => { ultimo = r.at(-1)?.id; mais.hidden = r.length < 50; };
  mais.onclick = () => ocupar(mais, 'Carregando', async () => { try { const r = await pedir('historico', { antes: ultimo }); historico.append(...r.map(ato)); seguir(r); } catch (e) { dizer(e.message); } });

  // Um aviso só quando falta internet: o histórico espera a lista chegar.
  async function comecar() { ondePessoas.replaceChildren(carregando()); await carregarPessoas(); if (tabela.isConnected) carregarHistorico(); }
  comecar();
}

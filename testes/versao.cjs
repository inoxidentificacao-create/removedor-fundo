// O aviso de versão nova, no Chrome. Publica por cima desta uma versão de mentira e confere a faixa, o clique em Atualizar e quem tem foto aberta.
// Sobe o próprio servidor: não precisa de internet, de banco nem de foto.
//   node testes/versao.cjs [parte]...        sem nada, roda todas; "baixadas" usa o modelo de verdade e leva perto de 40 s
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const REPO = path.join(__dirname, '..'), ler = n => fs.readFileSync(path.join(REPO, n), 'utf8'), ATUAL = ler('sw.js').match(/VERSAO = '([\d.]+)'/)[1], NOVA = '99.0.0';
const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', wasm: 'application/wasm', webmanifest: 'application/manifest+json' };

// Serve o repositório como o GitHub Pages. `publicar` põe a versão nova no ar; `mais` acrescenta outras diferenças a ela.
async function servir({ modelo = false } = {}) {
  let trocados = {}; const presos = new Set();
  const s = http.createServer((q, r) => {
    const { pathname } = new URL(q.url, 'http://x'), nome = pathname.replace('/removedor-fundo/', '') + (pathname.endsWith('/') ? 'index.html' : ''), arquivo = path.join(REPO, path.normalize(nome));
    if (nome === 'modelo/preso.bin') { presos.add(r); return r.writeHead(200).write('começo'); } // resposta que nunca termina
    if (!(nome in trocados) && (!modelo && nome.startsWith('modelo/') || !fs.existsSync(arquivo))) return r.writeHead(404).end();
    const corpo = trocados[nome] ?? fs.readFileSync(arquivo); r.writeHead(200, { 'Content-Type': TIPOS[nome.split('.').pop()] ?? 'application/octet-stream', 'Cache-Control': 'max-age=600', 'Content-Length': Buffer.byteLength(corpo) }).end(corpo);
  });
  await new Promise(r => s.listen(0, 'localhost', r));
  return { endereco: `http://localhost:${s.address().port}/removedor-fundo/`, publicar(mais = {}) { for (const n of ['app.js', 'sw.js', 'removedor/removedor.js']) trocados[n] = ler(n).replace(`VERSAO = '${ATUAL}'`, `VERSAO = '${NOVA}'`); for (const [n, f] of Object.entries(mais)) trocados[n] = f(trocados[n] ?? ler(n)); }, fechar() { for (const r of presos) r.destroy(); s.closeAllConnections(); s.close(); } };
}

const FRASE = 'Você está vendo uma versão anterior', faixa = p => p.getByRole('status').filter({ hasText: FRASE }), botao = (p, name) => p.getByRole('button', { name, exact: true }), atualizar = p => botao(p, 'Atualizar').click();
const pronta = p => p.waitForFunction(() => navigator.serviceWorker.controller); // o programa já está guardado neste computador
const naVersao = async (p, v) => { await p.waitForFunction(x => document.getElementById('versao')?.textContent === x, v, { timeout: 12000 }); }, versao = p => p.evaluate(() => document.getElementById('versao').textContent);
const noRemovedor = async p => { await p.waitForFunction(() => document.querySelector('[data-escolher]:not(:disabled)')); await botao(p, 'Sobre').click(); const v = await p.locator('#diagnostico dd').first().textContent(); await botao(p, 'Fechar').click(); return v; };
const removedorEm = async (p, v) => { for (let i = 0; i < 4; i++) { if (await noRemovedor(p).catch(() => '') === v) return; await p.waitForTimeout(700); } assert.fail(`o removedor não chegou na versão ${v}`); }; // a janela pode recarregar no meio da pergunta
const fotos = p => p.locator('.foto').count(), quadrado = async (p, name) => ({ name, mimeType: 'image/png', buffer: Buffer.from(await p.evaluate(async () => { const c = new OffscreenCanvas(300, 400), g = c.getContext('2d'); g.fillStyle = '#8aa'; g.fillRect(0, 0, 300, 400); g.fillStyle = '#c33'; g.fillRect(90, 120, 120, 200); return [...new Uint8Array(await (await c.convertToBlob()).arrayBuffer())]; })) });
const anexar = async (p, ...nomes) => { await p.waitForFunction(() => document.querySelector('[data-escolher]:not(:disabled)')); await p.setInputFiles('input[type=file]', await Promise.all(nomes.map(n => quadrado(p, n)))); await p.locator('.foto').nth(nomes.length - 1).waitFor(); };

const PARTES = {
  // O pedido: a pessoa fica sabendo que está na versão anterior, e nada troca antes de ela clicar.
  async aviso({ nova, site, contexto }) {
    const p = await nova(); await p.goto(site.endereco); await pronta(p); await p.waitForTimeout(300); assert.equal(await faixa(p).count(), 0, 'na primeira visita não há o que avisar');
    site.publicar(); await p.reload(); await faixa(p).waitFor(); await p.waitForTimeout(1200); assert.equal(await versao(p), ATUAL, 'não troca sozinha');
    await atualizar(p); await naVersao(p, NOVA); await p.waitForTimeout(1200); assert.equal(await faixa(p).count(), 0, 'o aviso some'); assert.deepEqual(await p.evaluate(() => caches.keys()), [`identifica-${NOVA}`], 'a versão anterior sai do computador');
    await contexto.setOffline(true); await p.reload(); await naVersao(p, NOVA);
  },
  async aberta({ nova, site }) { // janela que fica aberta o dia inteiro
    const p = await nova(); await p.clock.install(); await p.goto(site.endereco); await pronta(p); site.publicar(); await p.clock.fastForward('05:00'); await p.waitForTimeout(800); assert.equal(await faixa(p).count(), 0); await p.clock.fastForward('06:00'); await faixa(p).waitFor(); assert.equal(await versao(p), ATUAL);
  },
  async fechar({ nova, site }) { // quem não clica recebe a nova quando fecha tudo e abre de novo
    const p = await nova(); await p.goto(site.endereco); await pronta(p); site.publicar(); await p.reload(); await faixa(p).waitFor(); await p.close(); await new Promise(r => setTimeout(r, 500)); const q = await nova(); await q.goto(site.endereco); await naVersao(q, NOVA); await q.waitForTimeout(800); assert.equal(await faixa(q).count(), 0);
  },
  async janelas({ nova, site }) { // um clique vale para todas as janelas, menos aquela em que a pessoa está escrevendo
    const [p, q, r] = [await nova(), await nova(), await nova()]; for (const x of [p, q, r]) { await x.goto(site.endereco); await pronta(x); } site.publicar(); await p.reload(); for (const x of [p, q, r]) await faixa(x).waitFor();
    await r.getByLabel('E-mail').fill('fulana@exemplo.com'); await atualizar(p); await naVersao(p, NOVA); await naVersao(q, NOVA); await r.waitForTimeout(500); assert.equal(await versao(r), ATUAL); assert.equal(await r.getByLabel('E-mail').inputValue(), 'fulana@exemplo.com', 'o que estava escrito continua lá'); await atualizar(r); await naVersao(r, NOVA);
  },
  async semrede({ nova, site, contexto }) { const p = await nova(); await p.goto(site.endereco); await pronta(p); site.publicar(); await p.reload(); await faixa(p).waitFor(); await contexto.setOffline(true); await atualizar(p); await naVersao(p, NOVA); }, // o programa novo já chegou antes do aviso
  async ativacao({ nova, site, contexto }) { // quem está criando a senha não perde o link, que só vale uma vez e já saiu do endereço
    await contexto.route('**/functions/v1/ativar', r => r.fulfill({ json: { nome: 'Fulana', email: 'fulana@exemplo.com' }, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } }));
    const p = await nova(), criar = p.getByRole('heading', { name: 'Crie a sua senha' }); await p.goto(site.endereco); await pronta(p); site.publicar(); await p.goto('about:blank'); await p.goto(`${site.endereco}#ativar=${'A'.repeat(43)}`); await criar.waitFor(); await faixa(p).waitFor();
    const r = await nova(); await r.goto(`${site.endereco}removedor/`); await anexar(r, 'a.png'); await p.bringToFront(); await atualizar(p); await p.getByRole('status').filter({ hasText: 'fotos abertas em outra janela' }).waitFor(); assert.ok(!p.url().includes('ativar'), 'barrada, a troca não deixa o código no endereço'); await r.close();
    await atualizar(p); await naVersao(p, NOVA); await criar.waitFor(); await p.getByText('fulana@exemplo.com').waitFor(); assert.ok(!p.url().includes('ativar'), 'o código sai do endereço');
  },
  async removedor({ nova, site }) { const p = await nova(); await p.goto(`${site.endereco}removedor/`); await pronta(p); assert.equal(await noRemovedor(p), ATUAL); site.publicar(); await p.reload(); await faixa(p).waitFor(); assert.equal(await noRemovedor(p), ATUAL); await atualizar(p); await faixa(p).waitFor({ state: 'detached' }); await removedorEm(p, NOVA); assert.equal(await p.evaluate(() => crossOriginIsolated), true); },
  async fotos({ nova, site }) { // ninguém perde foto sem saber: nem por esta janela, nem por outra
    const p = await nova(), inicio = await nova(); await p.goto(`${site.endereco}removedor/`); await pronta(p); await anexar(p, 'a.png', 'b.png'); await inicio.goto(site.endereco); site.publicar(); await inicio.reload(); await faixa(inicio).waitFor(); await faixa(p).waitFor();
    await atualizar(inicio); await inicio.getByRole('status').filter({ hasText: 'fotos abertas em outra janela' }).waitFor(); await p.waitForTimeout(800); assert.equal(await versao(inicio), ATUAL); assert.equal(await fotos(p), 2, 'as fotos continuam na outra janela'); assert.ok(await botao(inicio, 'Atualizar').isEnabled(), 'dá para tentar de novo');
    const d = p.getByRole('dialog', { name: 'Baixe as fotos antes de atualizar' }); await atualizar(p); await d.getByText('2 fotos ainda não foram baixadas. Ao atualizar, elas somem daqui.').waitFor(); await d.getByRole('button', { name: 'Voltar às fotos' }).click(); await d.waitFor({ state: 'hidden' }); await p.waitForTimeout(500); assert.equal(await fotos(p), 2); assert.equal(await versao(inicio), ATUAL);
    await atualizar(p); await d.waitFor(); await p.keyboard.press('Escape'); await d.waitFor({ state: 'hidden' }); await p.waitForTimeout(500); assert.equal(await fotos(p), 2, 'Esc não atualiza');
    await atualizar(p); await d.getByRole('button', { name: 'Atualizar mesmo assim' }).click(); await naVersao(inicio, NOVA); await removedorEm(p, NOVA); assert.equal(await fotos(p), 0);
  },
  async limpar({ nova, site }) { // tiradas as fotos, a outra janela já pode atualizar, e o removedor vai junto
    const p = await nova(), inicio = await nova(); await p.goto(`${site.endereco}removedor/`); await pronta(p); await anexar(p, 'a.png'); await inicio.goto(site.endereco); site.publicar(); await inicio.reload(); await faixa(inicio).waitFor(); await botao(p, 'Limpar').click(); await atualizar(inicio); await naVersao(inicio, NOVA); await removedorEm(p, NOVA);
  },
  async primeira({ nova, site }) { // abrir o removedor pela primeira vez, com versão nova esperando: as peças das duas não podem se misturar
    const p = await nova(); await p.goto(site.endereco); await pronta(p); const [, endereco] = ler('removedor/removedor.js').match(/from '(\.\.\/tela\.js[^']*)'/); site.publicar({ 'tela.js': c => `${c}\nexport const NOVIDADE = 1;\n`, 'removedor/removedor.js': c => `import { NOVIDADE } from '${endereco}';\n${c}` });
    await p.reload(); await faixa(p).waitFor(); await p.goto(`${site.endereco}removedor/`); await removedorEm(p, NOVA); await p.reload(); await removedorEm(p, NOVA); await p.waitForTimeout(800); assert.equal(await faixa(p).count(), 0, 'o removedor já é o novo: não diz que é o anterior'); await p.goto(site.endereco); await p.waitForTimeout(300); assert.equal(await versao(p), ATUAL, 'a tela inicial continua inteira na versão anterior');
  },
  async ocupado({ nova, site }) { // o programa antigo ainda baixando um arquivo grande não prende o botão
    const p = await nova(); await p.goto(`${site.endereco}removedor/`); await noRemovedor(p); site.publicar(); await p.reload(); await faixa(p).waitFor(); await p.evaluate(() => { fetch('../modelo/preso.bin').then(r => r.arrayBuffer()).catch(() => {}); }); await p.waitForTimeout(300); await atualizar(p); for (let i = 0; i < 60 && (await p.evaluate(() => caches.keys()).catch(() => [`identifica-${ATUAL}`])).includes(`identifica-${ATUAL}`); i++) await p.waitForTimeout(250); await removedorEm(p, NOVA); assert.equal(await faixa(p).count(), 0);
  },
  async larguras({ nova, site }) { // cabe em qualquer tela, no alto da página, com botão fácil de acertar
    const telas = [['entrada', ''], ['removedor', 'removedor/']]; for (const t of telas) { t.push(await nova()); await t[2].goto(site.endereco + t[1]); await pronta(t[2]); if (t[1]) await noRemovedor(t[2]); } site.publicar();
    for (const [onde, , p] of telas) { await p.reload(); await faixa(p).waitFor(); await p.waitForTimeout(600);
      for (const width of [320, 360, 412, 600, 768, 1024, 1366, 1920]) { await p.setViewportSize({ width, height: 800 }); await p.waitForTimeout(60);
        const r = await p.evaluate(() => { const f = document.querySelector('.faixa'), b = f.querySelector('button').getBoundingClientRect(), t = f.querySelector('p').getBoundingClientRect(), { top, width, height } = f.getBoundingClientRect(); return { top, inteira: Math.abs(width - document.documentElement.clientWidth) < 1, height, cabe: document.documentElement.scrollWidth <= document.documentElement.clientWidth, botao: b.height, dentro: b.right <= innerWidth - 12 && t.left >= 12 && t.right <= b.left && t.bottom <= top + height && b.bottom <= top + height }; });
        assert.ok(r.top === 0 && r.inteira && r.cabe && r.dentro && r.botao >= 40 && r.height <= 72, `${onde}, ${width} px: ${JSON.stringify(r)}`); } }
  },
  async baixadas({ nova, site }) { // tudo baixado: atualiza direto, sem pergunta
    const p = await nova(); await p.goto(`${site.endereco}removedor/`); await p.getByText('Pronto para usar').waitFor({ timeout: 60000 }); await anexar(p, 'a.png'); await botao(p, 'Remover o fundo de 1 foto').click({ timeout: 60000 }); await p.locator('[data-estado=pronta]').waitFor({ timeout: 100000 }); await Promise.all([p.waitForEvent('download'), p.locator('.foto').getByRole('button', { name: 'Baixar' }).click()]); await p.getByText('já baixada').waitFor();
    site.publicar(); await p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }); await faixa(p).waitFor(); await atualizar(p); await faixa(p).waitFor({ state: 'detached' }); await removedorEm(p, NOVA);
  },
};

(async () => {
  const pedidas = process.argv.slice(2), navegador = await chromium.launch({ args: ['--no-sandbox', '--proxy-server=direct://'] });
  await Promise.all(Object.entries(PARTES).filter(([nome]) => !pedidas.length || pedidas.includes(nome)).map(async ([nome, parte]) => {
    const inicio = Date.now(), site = await servir({ modelo: nome === 'baixadas' }), contexto = await navegador.newContext({ locale: 'pt-BR', viewport: { width: 1366, height: 768 } }), problemas = []; contexto.setDefaultTimeout(8000); await contexto.addInitScript(() => { try { localStorage.setItem('identifica.passe', Date.now() + 864e5); } catch { /* about:blank */ } });
    const nova = async () => { const p = await contexto.newPage(); p.on('pageerror', e => problemas.push(e.message)); p.on('dialog', d => { problemas.push(`pergunta do navegador: ${d.type()}`); d.accept().catch(() => {}); }); return p; };
    try { await parte({ nova, site, contexto }); assert.deepEqual(problemas, []); console.log(`ok ${nome} (${((Date.now() - inicio) / 1000).toFixed(1)} s)`); }
    catch (e) { process.exitCode = 1; console.log(`FALHOU ${nome}: ${e.message.split('\n').slice(0, 6).join(' | ')} ${problemas.slice(0, 3)}\n   ${e.stack.split('\n').find(l => l.includes('versao.cjs'))?.trim()}`); for (const [i, p] of contexto.pages().entries()) await p.screenshot({ path: `/tmp/falha-versao-${nome}-${i}.png` }).catch(() => {}); }
    await contexto.close(); site.fechar();
  }));
  await navegador.close();
})();

// Teste do removedor de fundo inteiro no Chrome, do primeiro acesso ao arquivo baixado. Entra com o passe que a tela inicial daria.
// As fotos ficam FORA do repositório e entram pelo caminho da pasta:
//   node testes/navegador.cjs <endereço do app> <pasta com pelo menos 3 fotos> [fluxo|ajuste|semrede|erros]
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert/strict');
const [endereco, pasta, so] = process.argv.slice(2), fotos = fs.readdirSync(pasta).filter(f => !f.startsWith('.')).sort().slice(0, 3).map(f => path.join(pasta, f)), nomes = fotos.map(f => path.basename(f));
const semExt = n => n.replace(/\.[^.]+$/, ''), lerJpg = b => { let i = 2; while (!(b[i] === 0xFF && b[i + 1] >= 0xC0 && b[i + 1] <= 0xC2)) i += 2 + b.readUInt16BE(i + 2); return { largura: b.readUInt16BE(i + 7), altura: b.readUInt16BE(i + 5), ppp: b.readUInt16BE(14), unidade: b[13] }; };
const lerPng = b => ({ largura: b.readUInt32BE(16), altura: b.readUInt32BE(20), transparente: b[25] === 6, porMetro: b.readUInt32BE(41) });

async function abrir() {
  const navegador = await chromium.launch({ args: ['--no-sandbox'] }), contexto = await navegador.newContext({ viewport: { width: 1366, height: 768 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await contexto.newPage(), problemas = [], fora = [];
  p.on('pageerror', e => problemas.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/XNNPACK/.test(m.text())) problemas.push(m.text()); });
  contexto.on('request', r => { if (!r.url().startsWith(new URL(endereco).origin) && !/^(blob|data):/.test(r.url())) fora.push(r.url()); });
  await contexto.addInitScript(() => localStorage.setItem('identifica.passe', Date.now() + 864e5)); await p.goto(new URL('removedor/', endereco).href); await p.getByText('Pronto para usar').waitFor({ timeout: 60000 });
  return { navegador, contexto, p, problemas, fora };
}
const botao = (p, name) => p.getByRole('button', { name }), item = (p, nome) => p.getByRole('listitem').filter({ hasText: nome });
const anexar = (p, lista) => p.setInputFiles('input[type=file]', lista);
const esperar = (p, n) => p.getByRole('tab', { name: `Todas ${n}` }).waitFor().then(() => p.waitForFunction(() => !document.querySelector('[data-estado=esperando],[data-estado=recortando]'), null, { timeout: 100000 }));
const semRosto = async p => ({ name: 'sem-rosto.png', mimeType: 'image/png', buffer: Buffer.from(await p.evaluate(async () => { const c = new OffscreenCanvas(300, 400), g = c.getContext('2d'); g.fillStyle = '#8aa'; g.fillRect(0, 0, 300, 400); g.fillStyle = '#c33'; g.beginPath(); g.arc(150, 200, 90, 0, 7); g.fill(); return [...new Uint8Array(await (await c.convertToBlob()).arrayBuffer())]; })) });
const baixar = async (p, clicar) => { const [d] = await Promise.all([p.waitForEvent('download'), clicar()]); return { nome: d.suggestedFilename(), dados: fs.readFileSync(await d.path()) }; };

const PARTES = {
  async fluxo({ p }) {
    assert.ok(await p.getByText('nenhuma foto é enviada pela internet', { exact: false }).isVisible(), 'a promessa de privacidade aparece na abertura');
    assert.equal(await p.evaluate(() => crossOriginIsolated), true, 'vários núcleos liberados');
    await anexar(p, fotos); await esperar(p, 3);
    for (const n of nomes) assert.ok(await item(p, n).getByRole('img', { name: `Recorte de ${n}` }).isVisible(), `aparece o recorte de ${n}`);
    const uma = await baixar(p, () => item(p, nomes[0]).getByRole('button', { name: 'Baixar' }).click());
    assert.equal(uma.nome, semExt(nomes[0]) + '.jpg'); assert.deepEqual(lerJpg(uma.dados), { largura: 900, altura: 1200, ppp: 762, unidade: 1 });
    await p.getByRole('radio', { name: 'Transparente' }).check({ force: true });
    const png = await baixar(p, () => item(p, nomes[1]).getByRole('button', { name: 'Baixar' }).click());
    assert.equal(png.nome, semExt(nomes[1]) + '.png'); assert.deepEqual(lerPng(png.dados), { largura: 900, altura: 1200, transparente: true, porMetro: 30000 });
    await p.getByRole('radio', { name: 'Branco' }).check({ force: true });
    const todas = await baixar(p, () => botao(p, 'Baixar 3 fotos').click()), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-')); fs.writeFileSync(path.join(dir, 't.zip'), todas.dados);
    assert.match(todas.nome, /^fotos-cracha-.*\.zip$/);
    const lista = require('child_process').execFileSync('unzip', ['-Z1', path.join(dir, 't.zip')]).toString().trim().split('\n').sort(); fs.rmSync(dir, { recursive: true });
    assert.deepEqual(lista, nomes.map(n => semExt(n) + '.jpg').sort());
    await item(p, nomes[0]).getByRole('button', { name: 'Remover' }).dblclick(); await p.waitForTimeout(300); assert.ok(await p.getByRole('tab', { name: 'Todas 2' }).isVisible(), 'clique duplo tira só uma foto');
    await botao(p, 'Desfazer').click(); await p.getByRole('tab', { name: 'Todas 3' }).waitFor();
    await botao(p, 'Limpar').click(); await botao(p, 'Escolher fotos').waitFor();
  },
  async ajuste({ p }) {
    await anexar(p, [{ name: nomes[0], mimeType: 'image/jpeg', buffer: fs.readFileSync(fotos[0]) }, await semRosto(p)]); await esperar(p, 2); const quadro = item(p, nomes[0]).getByRole('img', { name: /Recorte/ }), antes = await quadro.getAttribute('src');
    await item(p, nomes[0]).getByRole('img', { name: /Original/ }).dblclick(); const d = p.getByRole('dialog'); await p.waitForTimeout(300); assert.ok(await d.isVisible(), 'clique duplo na foto abre o ajuste, sem fechar em seguida');
    const ler = () => d.locator('canvas').evaluate(async c => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); const u = c.toDataURL(); return u.length + ':' + u.slice(-400); });
    const desenhada = () => p.waitForFunction(() => document.querySelector('dialog canvas').getContext('2d').getImageData(200, 500, 1, 1).data[3] > 0); await desenhada(); const inicio = await ler();
    await d.getByLabel('Zoom').fill('130'); const comZoom = await ler(); assert.notEqual(comZoom, inicio, 'o zoom muda a prévia');
    await d.getByLabel('Giro').fill('5'); await d.getByLabel('Brilho').fill('150'); assert.notEqual(await ler(), comZoom);
    const caixa = await d.locator('canvas').boundingBox(); await p.mouse.move(caixa.x + 200, caixa.y + 300); await p.mouse.down(); await p.mouse.move(caixa.x + 230, caixa.y + 260, { steps: 4 }); await p.mouse.up();
    await d.getByRole('button', { name: 'Voltar ao automático' }).click(); assert.equal(await ler(), inicio, 'volta exatamente ao recorte automático');
    await d.getByLabel('Zoom').fill('120'); await d.getByRole('button', { name: 'Aprovar' }).dblclick(); await p.waitForTimeout(500);
    assert.equal(await p.getByText('Conferida').count(), 1, 'clique duplo aprova só a foto que estava na tela'); assert.ok(await d.getByRole('heading', { name: 'sem-rosto.png' }).isVisible(), 'a próxima por conferir abre sozinha'); await d.getByRole('button', { name: 'Fechar' }).click(); await d.waitFor({ state: 'hidden' });
    await item(p, nomes[0]).getByText('Conferida').waitFor(); assert.notEqual(await quadro.getAttribute('src'), antes, 'a miniatura mostra o ajuste');
    await item(p, nomes[0]).getByRole('button', { name: 'Ajustar' }).click(); assert.equal(await d.getByLabel('Zoom').inputValue(), '120', 'o ajuste fica guardado');
    await desenhada(); await d.getByLabel('Zoom').fill('140'); await p.evaluate(() => new Promise(pronto => { const abrir = [...document.querySelectorAll('.acoes button')].find(b => b.textContent === 'Ajustar'); document.querySelector('#ajustar').addEventListener('close', () => setTimeout(() => { abrir.click(); pronto(); }), { once: true }); document.querySelector('#ajustar-fechar').click(); }));
    await p.waitForTimeout(500); const reaberta = await ler(); await d.getByLabel('Zoom').fill('120'); assert.notEqual(await ler(), reaberta, 'fechar e reabrir na mesma hora não deixa a janela sem foto'); await p.keyboard.press('Escape'); await d.waitFor({ state: 'hidden' });
    await botao(p, 'Sobre').click(); await p.getByText('Built with DINOv3').waitFor(); await botao(p, 'Copiar diagnóstico').click(); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /segundos por foto/);
  },
  async semrede({ p, contexto }) {
    await contexto.setOffline(true); await p.reload(); await p.getByText('Pronto para usar').waitFor({ timeout: 20000 });
    await anexar(p, fotos.slice(0, 1)); await esperar(p, 1); assert.ok(await item(p, nomes[0]).getByRole('img', { name: /Recorte/ }).isVisible(), 'recorta sem internet'); await contexto.setOffline(false);
  },
  async erros({ p }) {
    await anexar(p, [{ name: 'quebrada.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('isto não é uma foto') }]); await esperar(p, 1);
    await item(p, 'quebrada.jpg').getByText('Não consegui abrir este arquivo').waitFor(); assert.equal(await item(p, 'quebrada.jpg').getByRole('button', { name: 'Baixar' }).count(), 0, 'não oferece baixar o que não existe');
    const lisa = [...(await semRosto(p)).buffer];
    await p.evaluate(bytes => { const d = new DataTransfer(); d.items.add(new File([new Uint8Array(bytes)], 'sem-rosto.png', { type: 'image/png' })); for (const e of ['dragenter', 'dragover', 'drop']) document.body.dispatchEvent(new DragEvent(e, { bubbles: true, cancelable: true, dataTransfer: d })); }, lisa); await esperar(p, 2); // arrastada para a janela
    await item(p, 'sem-rosto.png').getByText('Não encontrei o rosto', { exact: false }).waitFor();
  },
};

(async () => {
  for (const [nome, parte] of Object.entries(PARTES)) {
    if (so && so !== nome) continue;
    const inicio = Date.now(); let t = {}, falha = null;
    try { t = await abrir(); await parte(t); if (nome !== 'erros') assert.deepEqual(t.problemas, [], 'sem erro no console'); assert.deepEqual(t.fora, [], 'nenhum pedido para fora deste endereço'); } catch (e) { falha = e; await t.p?.screenshot({ path: path.join(os.tmpdir(), `falha-${nome}.png`) })?.catch(() => {}); }
    console.log(falha ? `FALHOU ${nome}: ${falha.message.split('\n').slice(0, 6).join(' | ')} ${(t.problemas ?? []).slice(0, 3)}` : `ok ${nome} (${Math.round((Date.now() - inicio) / 1000)} s)`); if (falha) process.exitCode = 1; await t.navegador?.close();
  }
})();

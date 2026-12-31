// Teste do removedor de fundo inteiro no Chrome, do primeiro acesso ao arquivo baixado. Entra com o passe que a tela inicial daria.
// As fotos ficam FORA do repositório e entram pelo caminho da pasta:
//   node testes/navegador.cjs <endereço do app> <pasta com pelo menos 3 fotos> [quadro|depois|fluxo|semrede|erros]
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
const todos = (p, n, estados) => p.waitForFunction(([n, estados]) => { const l = [...document.querySelectorAll('.foto')]; return l.length === n && l.every(e => estados.includes(e.dataset.estado)); }, [n, estados], { timeout: 100000 });
const abertas = (p, n) => todos(p, n, ['quadro', 'erro']), recortadas = (p, n) => todos(p, n, ['pronta', 'erro']), autorizar = (p, n) => botao(p, `Remover o fundo de ${n} foto${n > 1 ? 's' : ''}`).click();
const recorte = (p, nome) => item(p, nome).getByRole('img', { name: /^Recorte de/ }), janela = p => p.getByRole('dialog');
// O que está no quadro da janela, reduzido a 9 x 12 pontos: serve para saber se a imagem mudou, e quanto.
const noPalco = p => p.evaluate(async () => {
  for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  const c = document.querySelector('#ajustar canvas'), q = document.querySelector('.quadro'), r = c.width / c.clientWidth, dentro = new OffscreenCanvas(Math.floor(q.offsetWidth * r) || 1, Math.floor(q.offsetHeight * r) || 1), m = new OffscreenCanvas(9, 12), g = m.getContext('2d'); g.imageSmoothingQuality = 'high';
  dentro.getContext('2d').drawImage(c, -Math.ceil(q.offsetLeft * r), -Math.ceil(q.offsetTop * r)); // copia o quadro antes de reduzir: a redução direta mistura no canto um pouco da foto em volta, e um fundo escuro reprovava um recorte perfeito
  g.drawImage(dentro, 0, 0, 9, 12); return [...g.getImageData(0, 0, 9, 12).data];
});
const diferenca = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length, desenhada = async p => { for (let i = 0; i < 100; i++) { const v = await noPalco(p); if (v.some(x => x)) return v; await p.waitForTimeout(50); } throw new Error('a janela ficou sem foto'); };
const cantoBranco = v => [0, 1, 2].every(c => v[c] > 250); // canto de cima do quadro: branco só depois que o fundo sai
const semRosto = async p => ({ name: 'sem-rosto.png', mimeType: 'image/png', buffer: Buffer.from(await p.evaluate(async () => { const c = new OffscreenCanvas(300, 400), g = c.getContext('2d'); g.fillStyle = '#8aa'; g.fillRect(0, 0, 300, 400); g.fillStyle = '#c33'; g.beginPath(); g.arc(150, 200, 90, 0, 7); g.fill(); return [...new Uint8Array(await (await c.convertToBlob()).arrayBuffer())]; })) });
const baixar = async (p, clicar) => { const [d] = await Promise.all([p.waitForEvent('download'), clicar()]); return { nome: d.suggestedFilename(), dados: fs.readFileSync(await d.path()) }; };

const PARTES = {
  // O pedido que deu origem a esta tela: enquadrar com a foto inteira à vista, autorizar, e só então remover o fundo.
  async quadro({ p }) {
    await anexar(p, fotos.slice(0, 2)); await abertas(p, 2); await p.waitForTimeout(1500);
    assert.equal(await p.getByRole('img', { name: /^Recorte de/ }).count(), 0, 'nada é recortado antes da autorização'); assert.ok(await p.getByText('2 fotos esperam a sua autorização').isVisible()); assert.equal(await botao(p, /^Baixar/).count(), 0, 'não oferece baixar antes do recorte');
    assert.deepEqual(await p.evaluate(() => { const i = document.querySelector('.foto .original'), s = document.querySelector('.foto svg'), r = e => { const { x, y, width, height } = e.getBoundingClientRect(); return [x, y, width, height]; }; return [r(i), getComputedStyle(i).objectPosition]; }), await p.evaluate(() => { const { x, y, width, height } = document.querySelector('.foto svg').getBoundingClientRect(); return [[x, y, width, height], '50% 50%']; }), 'na lista, o quadro fica em cima do lugar certo da foto');
    await item(p, nomes[0]).getByRole('button', { name: 'Enquadrar' }).click(); const d = janela(p), sugerido = await desenhada(p), zoom = d.getByLabel('Zoom');
    assert.equal(await zoom.inputValue(), '100'); const menor = +await zoom.getAttribute('min'); assert.ok(menor <= 50, `o zoom diminui até ${menor}%`);
    await zoom.fill(String(menor)); const longe = await noPalco(p); assert.ok(diferenca(sugerido, longe) > 8, 'o zoom menor mostra mais foto');
    const inteira = await p.evaluate(() => { const { x, y, width, height } = document.querySelector('.foto svg').viewBox.baseVal; return [x, y, width, height]; }); assert.ok(inteira[2] > 0 && inteira[3] > 0);
    await d.getByRole('button', { name: 'Voltar ao automático' }).click(); assert.deepEqual(await noPalco(p), sugerido, 'volta exatamente ao quadro sugerido');
    await zoom.fill('80'); const caixa = await d.locator('.quadro').boundingBox(); await p.mouse.move(caixa.x + 200, caixa.y + 300); await p.mouse.down(); await p.mouse.move(caixa.x + 216, caixa.y + 310, { steps: 4 }); await p.mouse.up(); const escolhido = await noPalco(p);
    await d.getByRole('button', { name: 'Remover o fundo' }).dblclick(); await d.getByRole('heading', { name: nomes[1] }).waitFor(); await p.waitForTimeout(500); assert.ok(await d.isVisible(), 'clique duplo autoriza uma foto só e abre a próxima');
    assert.equal(await p.locator('[data-estado=quadro]').count(), 1); await d.getByRole('button', { name: 'Remover o fundo' }).click(); await d.waitFor({ state: 'hidden' }); await recortadas(p, 2);
    await item(p, nomes[0]).getByRole('button', { name: 'Ajustar' }).click(); assert.equal(await zoom.inputValue(), '80', 'o quadro autorizado não muda depois do recorte'); const depois = await desenhada(p);
    const rosto = v => v.filter((_, i) => { const n = i >> 2, x = n % 9, y = Math.trunc(n / 9); return x === 4 && y > 3 && y < 7; }); assert.ok(diferenca(rosto(escolhido), rosto(depois)) < 6, 'a pessoa sai no mesmo lugar em que estava ao autorizar');
  },
  async depois({ p }) {
    await anexar(p, [{ name: nomes[0], mimeType: 'image/jpeg', buffer: fs.readFileSync(fotos[0]) }, await semRosto(p)]); await abertas(p, 2); await autorizar(p, 2); await recortadas(p, 2); const antes = await recorte(p, nomes[0]).getAttribute('src');
    await item(p, nomes[0]).getByRole('img', { name: /Original/ }).dblclick(); const d = janela(p), zoom = d.getByLabel('Zoom'), acao = nome => d.getByRole('button', { name: nome, exact: true }); await p.waitForTimeout(300); assert.ok(await d.isVisible(), 'clique duplo na foto abre a janela, sem fechar em seguida');
    const inicio = await desenhada(p); assert.ok(cantoBranco(inicio), 'o fundo saiu'); await zoom.fill('130'); const perto = await noPalco(p); assert.ok(diferenca(inicio, perto) > 2, 'o zoom muda a imagem');
    await d.getByLabel('Giro').fill('5'); await d.getByLabel('Brilho').fill('150'); assert.ok(diferenca(perto, await noPalco(p)) > 2); await acao('Voltar ao automático').click(); assert.deepEqual(await noPalco(p), inicio, 'volta exatamente ao recorte automático');
    // Diminuir o zoom depois do recorte: a parte da foto que não tinha sido recortada volta, e o programa pede nova autorização.
    await zoom.fill(await zoom.getAttribute('min')); assert.ok(await acao('Remover o fundo').isVisible(), 'quadro maior que o recorte pede nova autorização'); assert.ok(await d.getByText('Autorize de novo', { exact: false }).isVisible(), 'e explica por que o fundo voltou'); await zoom.fill('100'); assert.ok(await acao('Aprovar').isVisible(), 'voltando para dentro, o recorte continua valendo'); assert.equal(await d.getByText('Autorize de novo', { exact: false }).count(), 0);
    await zoom.fill(await zoom.getAttribute('min')); await acao('Fechar').click(); await item(p, nomes[0]).getByText('Quadro ajustado').waitFor(); assert.equal(await recorte(p, nomes[0]).count(), 0); await autorizar(p, 1); await recortadas(p, 2); assert.ok(await recorte(p, nomes[0]).isVisible(), 'recorta de novo, agora com a foto inteira');
    await item(p, nomes[0]).getByRole('button', { name: 'Ajustar' }).click(); await desenhada(p); assert.ok(await acao('Aprovar').isVisible()); await zoom.fill('120'); await acao('Aprovar').dblclick(); await p.waitForTimeout(500);
    assert.equal(await p.getByText('Conferida').count(), 1, 'clique duplo aprova só a foto que estava na tela'); assert.ok(await d.getByRole('heading', { name: 'sem-rosto.png' }).isVisible(), 'a próxima por conferir abre sozinha'); await acao('Fechar').click(); await d.waitFor({ state: 'hidden' });
    await item(p, nomes[0]).getByText('Conferida').waitFor(); assert.notEqual(await recorte(p, nomes[0]).getAttribute('src'), antes, 'a miniatura mostra o ajuste'); await item(p, nomes[0]).getByRole('button', { name: 'Ajustar' }).click(); assert.equal(await zoom.inputValue(), '120', 'o ajuste fica guardado');
    await desenhada(p); await zoom.fill('140'); await p.evaluate(() => new Promise(pronto => { const abrir = [...document.querySelectorAll('.acoes button')].find(b => b.textContent === 'Ajustar'); document.querySelector('#ajustar').addEventListener('close', () => setTimeout(() => { abrir.click(); pronto(); }), { once: true }); document.querySelector('#ajustar-fechar').click(); }));
    await p.waitForTimeout(500); const reaberta = await desenhada(p); await zoom.fill('120'); assert.ok(diferenca(await noPalco(p), reaberta) > 1, 'fechar e reabrir na mesma hora não deixa a janela sem foto'); await p.keyboard.press('Escape'); await d.waitFor({ state: 'hidden' });
    await botao(p, 'Sobre').click(); await p.getByText('Built with DINOv3').waitFor(); await botao(p, 'Copiar diagnóstico').click(); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /segundos por foto/);
  },
  async fluxo({ p }) {
    assert.ok(await p.getByText('nenhuma foto é enviada pela internet', { exact: false }).isVisible(), 'a promessa de privacidade aparece na abertura');
    assert.equal(await p.evaluate(() => crossOriginIsolated), true, 'vários núcleos liberados');
    // A terceira foto é ampliada até passar do maior arquivo: assim o teste cobre a saída de 1800 x 2400.
    const grande = { name: nomes[2], mimeType: 'image/jpeg', buffer: Buffer.from(await p.evaluate(async b64 => { const i = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob()), e = 5000 / Math.max(i.width, i.height), c = new OffscreenCanvas(i.width * e, i.height * e); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); const d = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg' })).arrayBuffer()); let t = ''; for (let k = 0; k < d.length; k += 8192) t += String.fromCharCode(...d.subarray(k, k + 8192)); return btoa(t); }, fs.readFileSync(fotos[2]).toString('base64')), 'base64') };
    await anexar(p, [{ name: nomes[0], mimeType: 'image/jpeg', buffer: fs.readFileSync(fotos[0]) }, { name: nomes[1], mimeType: 'image/jpeg', buffer: fs.readFileSync(fotos[1]) }, grande]); await abertas(p, 3); await autorizar(p, 3); await recortadas(p, 3);
    for (const n of nomes) assert.ok(await recorte(p, n).isVisible(), `aparece o recorte de ${n}`);
    const tamanhoCerto = (t, ppp) => { assert.ok([1200, 1600, 2000, 2400].includes(t.altura), `altura ${t.altura}`); assert.equal(t.largura, t.altura * 0.75); assert.ok(Math.abs(t.altura / ppp * 2.54 - 4) < 0.01, `${t.altura} pontos a ${ppp} por polegada: 4 cm`); };
    const uma = await baixar(p, () => item(p, nomes[0]).getByRole('button', { name: 'Baixar' }).click()), jpg = lerJpg(uma.dados); assert.equal(uma.nome, semExt(nomes[0]) + '.jpg'); assert.equal(jpg.unidade, 1); tamanhoCerto(jpg, jpg.ppp);
    const maior = lerJpg((await baixar(p, () => item(p, nomes[2]).getByRole('button', { name: 'Baixar' }).click())).dados); assert.equal(maior.altura, 2400, 'foto grande sai com 1800 x 2400'); tamanhoCerto(maior, maior.ppp);
    await p.getByRole('radio', { name: 'Transparente' }).check({ force: true });
    const png = await baixar(p, () => item(p, nomes[1]).getByRole('button', { name: 'Baixar' }).click()), l = lerPng(png.dados); assert.equal(png.nome, semExt(nomes[1]) + '.png'); assert.equal(l.transparente, true); tamanhoCerto(l, l.porMetro * 0.0254);
    await p.getByRole('radio', { name: 'Branco' }).check({ force: true });
    const todas = await baixar(p, () => botao(p, 'Baixar 3 fotos').click()), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-')); fs.writeFileSync(path.join(dir, 't.zip'), todas.dados);
    assert.match(todas.nome, /^fotos-cracha-.*\.zip$/);
    const lista = require('child_process').execFileSync('unzip', ['-Z1', path.join(dir, 't.zip')]).toString().trim().split('\n').sort(); fs.rmSync(dir, { recursive: true });
    assert.deepEqual(lista, nomes.map(n => semExt(n) + '.jpg').sort());
    await item(p, nomes[0]).getByRole('button', { name: 'Tirar da lista' }).dblclick(); await p.waitForTimeout(300); assert.ok(await p.getByRole('tab', { name: 'Todas 2' }).isVisible(), 'clique duplo tira só uma foto');
    await botao(p, 'Desfazer').click(); await p.getByRole('tab', { name: 'Todas 3' }).waitFor();
    await botao(p, 'Limpar').click(); await botao(p, 'Escolher fotos').waitFor();
  },
  async semrede({ p, contexto }) {
    await contexto.setOffline(true); await p.reload(); await p.getByText('Pronto para usar').waitFor({ timeout: 20000 });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pasta-')), copia = path.join(dir, nomes[0]); fs.copyFileSync(fotos[0], copia); await anexar(p, [copia]); await abertas(p, 1); fs.rmSync(dir, { recursive: true }); // a foto sai da pasta antes da autorização, como num pendrive retirado
    await autorizar(p, 1); await recortadas(p, 1); assert.ok(await recorte(p, nomes[0]).isVisible(), 'enquadra e recorta sem internet, mesmo que a foto já não esteja na pasta'); await contexto.setOffline(false);
  },
  async erros({ p }) {
    await anexar(p, [{ name: 'quebrada.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('isto não é uma foto') }]); await abertas(p, 1);
    await item(p, 'quebrada.jpg').getByText('Não consegui abrir este arquivo').waitFor(); for (const nome of ['Baixar', 'Enquadrar', 'Tentar de novo']) assert.equal(await item(p, 'quebrada.jpg').getByRole('button', { name: nome }).count(), 0, `não oferece ${nome}`);
    const lisa = [...(await semRosto(p)).buffer];
    await p.evaluate(bytes => { const d = new DataTransfer(); d.items.add(new File([new Uint8Array(bytes)], 'sem-rosto.png', { type: 'image/png' })); for (const e of ['dragenter', 'dragover', 'drop']) document.body.dispatchEvent(new DragEvent(e, { bubbles: true, cancelable: true, dataTransfer: d })); }, lisa); await abertas(p, 2); // arrastada para a janela
    await item(p, 'sem-rosto.png').getByText('Não encontrei o rosto', { exact: false }).waitFor(); await autorizar(p, 1); await recortadas(p, 2); // o aviso chega antes da autorização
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

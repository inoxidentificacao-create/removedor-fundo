// A conversa com o banco: renovar a sessão sem repetir, não expulsar ninguém por causa da internet e dizer o que houve.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const guarda = new Map(); let respostas, pedidos, fila;
globalThis.localStorage = { getItem: k => guarda.get(k) ?? null, setItem: (k, v) => guarda.set(k, String(v)), removeItem: k => guarda.delete(k) };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true, locks: { request: (_, f) => (fila = fila.then(f, f)) } } });
globalThis.fetch = async (url, o) => { const caminho = new URL(url).pathname + new URL(url).search; pedidos.push({ caminho, corpo: o.body && JSON.parse(o.body), chave: o.headers.Authorization }); await new Promise(r => setTimeout(r, 5)); const r = respostas(caminho, o); if (r instanceof Error) throw r; return new Response(r.corpo === undefined ? null : JSON.stringify(r.corpo), { status: r.status ?? 200 }); };
const { chamar, entrar, sair, temSessao } = await import('../banco.js');
const credencial = (n, expires_in = 3600) => ({ corpo: { access_token: `acesso-${n}`, refresh_token: `renovar-${n}`, expires_in } }), renovou = () => pedidos.filter(p => p.caminho.includes('refresh_token')).length;
beforeEach(() => { guarda.clear(); pedidos = []; fila = Promise.resolve(); navigator.onLine = true; respostas = () => ({ corpo: null }); });
const dentro = async expira => { respostas = () => credencial(1, expira); await entrar(' Fulano@Exemplo.com ', 'x'); pedidos = []; };

test('entrar arruma o e-mail e guarda a sessão', async () => { respostas = () => credencial(1); await entrar(' Fulano@Exemplo.com ', 'x'); assert.deepEqual(pedidos[0].corpo, { email: 'fulano@exemplo.com', password: 'x' }); assert.equal(temSessao(), true); });

test('senha errada tem uma mensagem só, que não revela se o e-mail existe', async () => { respostas = () => ({ status: 400, corpo: { error_code: 'invalid_credentials', msg: 'Invalid login credentials' } }); await assert.rejects(entrar('a@exemplo.com', 'x'), { message: 'E-mail ou senha não conferem.', status: 400 }); assert.equal(temSessao(), false); });

test('cinco pedidos com a sessão vencida renovam uma vez só', async () => {
  await dentro(1); respostas = c => c.includes('refresh_token') ? credencial(2) : { corpo: 'ok' }; const r = await Promise.all(Array.from({ length: 5 }, () => chamar('meu_acesso')));
  assert.deepEqual(r, Array(5).fill('ok')); assert.equal(renovou(), 1); assert.ok(pedidos.filter(p => p.caminho.includes('rpc')).every(p => p.chave === 'Bearer acesso-2'));
});

test('sessão encerrada no servidor sai deste computador e pede para entrar de novo', async () => { await dentro(1); respostas = () => ({ status: 400, corpo: { error_code: 'refresh_token_not_found' } }); await assert.rejects(chamar('meu_acesso'), { status: 401 }); assert.equal(temSessao(), false); });

test('internet caída ou servidor com problema não expulsa ninguém', async () => {
  await dentro(1); for (const r of [new TypeError('Failed to fetch'), { status: 503 }, { status: 429, corpo: {} }]) { respostas = () => r; await assert.rejects(chamar('meu_acesso'), e => e.status !== 401 && /não respondeu|Muitas tentativas/.test(e.message)); assert.equal(temSessao(), true); }
  navigator.onLine = false; respostas = () => new TypeError('Failed to fetch'); await assert.rejects(chamar('meu_acesso'), /Sem internet/);
});

test('credencial recusada antes da hora é renovada uma vez e o pedido se repete', async () => {
  await dentro(); respostas = (c, o) => c.includes('refresh_token') ? credencial(2) : o.headers.Authorization === 'Bearer acesso-2' ? { corpo: 'ok' } : { status: 401, corpo: { code: 'PGRST303', message: 'JWT expired' } };
  assert.equal(await chamar('meu_acesso'), 'ok'); assert.equal(renovou(), 1);
});

test('recusa do banco chega com a mensagem que ele escreveu', async () => { await dentro(); respostas = () => ({ status: 409, corpo: { message: 'Este e-mail já está autorizado.' } }); await assert.rejects(chamar('autorizar', {}), { message: 'Este e-mail já está autorizado.', status: 409 }); });

test('mensagem técnica do servidor, em inglês, não chega à pessoa', async () => {
  await dentro(); for (const [status, corpo] of [[503, { code: 'PGRST002', message: 'Could not query the database' }], [404, { code: 'PGRST202', message: 'Could not find the function' }], [403, { code: '42501', message: 'permission denied' }]]) { respostas = () => ({ status, corpo }); await assert.rejects(chamar('meu_acesso'), e => e.status === status && /servidor não respondeu|não foi aceito/.test(e.message)); }
  respostas = () => ({ status: 500, corpo: { message: 'Não consegui concluir agora.' } }); await assert.rejects(chamar('x'), { message: 'Não consegui concluir agora.' });
});

test('sair encerra no servidor e limpa este computador, mesmo sem internet', async () => { await dentro(); await sair(); assert.match(pedidos[0].caminho, /logout\?scope=local/); assert.equal(pedidos[0].chave, 'Bearer acesso-1'); assert.equal(temSessao(), false); await dentro(); respostas = () => new TypeError('x'); await sair(); assert.equal(temSessao(), false); });

test('sessão que o servidor já encerrou só é apagada daqui, sem pedir de novo', async () => { await dentro(); await sair(true); assert.deepEqual(pedidos, []); assert.equal(temSessao(), false); });

test('a senha nunca é guardada', async () => { respostas = () => credencial(1); await entrar('a@exemplo.com', 'frase secreta 123'); assert.ok(![...guarda.values()].join().includes('frase secreta')); });

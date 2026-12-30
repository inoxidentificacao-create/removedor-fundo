// Baixa uma única vez os arquivos grandes e guarda no navegador, um por um: se a internet cair, continua de onde parou.
import { PESADOS, endereco } from './pesados.js';

const GAVETA = 'removedor-pesados', ESPERA = 45000, TIPO = { wasm: 'application/wasm', mjs: 'text/javascript' };
export const TOTAL = Object.values(PESADOS).reduce((s, [bytes]) => s + bytes, 0);

export async function garantir(aoProgredir) {
  const gaveta = await caches.open(GAVETA), lista = Object.keys(PESADOS), guardados = new Set((await gaveta.keys()).map(r => r.url));
  const faltam = lista.filter(n => !guardados.has(endereco(n))); let feito = TOTAL - faltam.reduce((s, n) => s + PESADOS[n][0], 0), guardou = true;
  if (faltam.length) { aoProgredir(feito, TOTAL); navigator.storage?.persist?.().catch(() => {}); }
  for (const nome of faltam) {
    const dados = await insistir(() => baixar(nome, parcial => aoProgredir(feito + parcial, TOTAL)));
    try { await gaveta.put(endereco(nome), new Response(dados, { headers: { 'Content-Type': TIPO[nome.split('.').pop()] ?? 'application/octet-stream' } })); } catch { guardou = false; } // sem espaço: funciona, mas baixa de novo na próxima vez
    feito += dados.byteLength; aoProgredir(feito, TOTAL);
  }
  const atuais = new Set(lista.map(endereco));
  for (const url of guardados) if (!atuais.has(url)) await gaveta.delete(url);
  return { baixou: faltam.length > 0, guardou };
}

async function insistir(tarefa) {
  for (let vez = 1; ; vez++) try { return await tarefa(); } catch (erro) { if (vez === 3) throw erro; await new Promise(r => setTimeout(r, 1500 * vez)); }
}

async function baixar(nome, aoReceber) {
  const [bytes, sha] = PESADOS[nome], dados = new Uint8Array(bytes), controle = new AbortController(); let n = 0, relogio;
  const vigiar = () => { clearTimeout(relogio); relogio = setTimeout(() => controle.abort(), ESPERA); }; // conexão parada não pode prender a tela para sempre
  try {
    vigiar();
    const r = await fetch(endereco(nome), { signal: controle.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(`${nome}: ${r.status}`);
    for (const leitor = r.body.getReader(); ;) { const { done, value } = await leitor.read(); if (done) break; vigiar(); if (n + value.length > bytes) throw new Error(`${nome}: tamanho errado`); dados.set(value, n); n += value.length; aoReceber(n); }
  } finally { clearTimeout(relogio); }
  const soma = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', dados)), b => b.toString(16).padStart(2, '0')).join('');
  if (soma !== sha) throw new Error(`${nome}: arquivo chegou incompleto`);
  return dados;
}

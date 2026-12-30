// A conversa com o banco de dados. A chave abaixo é pública de propósito: sozinha não abre nada,
// porque quem decide o que cada pessoa vê e faz é o próprio banco. Chave secreta nunca entra neste repositório.
const BASE = 'https://bosioymvbsomjeerilka.supabase.co', CHAVE = 'sb_publishable_N8E6ouDwPl_lXBFZ3dTzfA_-b-6hit5', GUARDA = 'identifica.sessao';

export class Falha extends Error { constructor(mensagem, status = 0) { super(mensagem); this.status = status; } }

const ler = () => { try { return JSON.parse(localStorage.getItem(GUARDA)); } catch { return null; } };
const guardar = s => localStorage.setItem(GUARDA, JSON.stringify({ acesso: s.access_token, renovar: s.refresh_token, ate: Date.now() + (s.expires_in - 60) * 1000 }));
const esquecer = () => localStorage.removeItem(GUARDA);
export const temSessao = () => !!ler();

async function pedir(caminho, corpo = {}, acesso, keepalive = false) {
  let r, dados;
  try {
    r = await fetch(BASE + caminho, { method: 'POST', headers: { apikey: CHAVE, 'Content-Type': 'application/json', ...(acesso && { Authorization: `Bearer ${acesso}` }) }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(15000), credentials: 'omit', cache: 'no-store', keepalive });
    dados = JSON.parse(await r.text() || 'null');
  } catch { if (!r || r.ok) throw new Falha(navigator.onLine ? 'O servidor não respondeu. Tente de novo em instantes.' : 'Sem internet. Confira a conexão e tente de novo.'); }
  if (r.ok) return dados;
  if (r.status === 429) throw new Falha('Muitas tentativas seguidas. Espere alguns minutos e tente de novo.', 429);
  const nossa = dados?.message && (!dados.code || /^PT/.test(dados.code)); // as recusas escritas por nós vêm em português; as do próprio servidor, em inglês
  throw new Falha(nossa ? dados.message : r.status >= 500 ? 'O servidor não respondeu. Tente de novo em instantes.' : 'O pedido não foi aceito. Recarregue a página e tente de novo.', r.status);
}

// A credencial vale uma hora. Várias janelas abertas renovam uma de cada vez: a segunda já encontra a nova.
async function acesso(recusado) {
  const vale = s => s && s.acesso !== recusado && Date.now() < s.ate; let s = ler(); if (vale(s)) return s.acesso;
  return navigator.locks.request(GUARDA, async () => {
    s = ler(); if (vale(s)) return s.acesso; if (!s) throw new Falha('Entre de novo.', 401);
    try { guardar(await pedir('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.renovar })); }
    catch (e) { if (e.status >= 400 && e.status < 429) { esquecer(); throw new Falha('Sua sessão terminou. Entre de novo.', 401); } throw e; }
    return ler().acesso;
  });
}

export async function chamar(funcao, dados) {
  const a = await acesso(), caminho = `/rest/v1/rpc/${funcao}`;
  try { return await pedir(caminho, dados, a); } catch (e) { if (e.status !== 401) throw e; return pedir(caminho, dados, await acesso(a)); }
}

export async function entrar(email, senha) {
  try { guardar(await pedir('/auth/v1/token?grant_type=password', { email: email.trim().toLowerCase(), password: senha })); }
  catch (e) { throw e.status === 400 ? new Falha('E-mail ou senha não conferem.', 400) : e; }
}

// `encerrada`: o servidor já terminou esta sessão, basta limpar este computador.
export async function sair(encerrada = false) { const s = ler(); esquecer(); if (s && !encerrada) await pedir('/auth/v1/logout?scope=local', {}, s.acesso, true).catch(() => {}); } // keepalive: o pedido chega mesmo que a janela feche em seguida

export const ativar = (codigo, senha) => pedir('/functions/v1/ativar', { codigo, senha });

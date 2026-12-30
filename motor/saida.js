// Arquivos de saída: tamanho físico gravado no JPG e no PNG, nomes e ZIP.
const TABELA_CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABELA_CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

// O navegador grava 96 pontos por polegada; com 762, uma foto de 900 x 1200 entra em Word, Corel ou no programa do crachá com 3 x 4 cm.
export function tamanhoFisicoJpg(bytes, ppp) {
  const r = bytes.slice();
  if (r[2] === 0xFF && r[3] === 0xE0 && r[6] === 0x4A && r[7] === 0x46) { r[13] = 1; r[14] = r[16] = ppp >> 8; r[15] = r[17] = ppp & 255; }
  return r;
}
export function tamanhoFisicoPng(bytes, ppp) {
  const bloco = new Uint8Array(21), v = new DataView(bloco.buffer), porMetro = Math.round(ppp / 0.0254);
  v.setUint32(0, 9); bloco.set([0x70, 0x48, 0x59, 0x73], 4); v.setUint32(8, porMetro); v.setUint32(12, porMetro); bloco[16] = 1;
  v.setUint32(17, crc32(bloco.subarray(4, 17)));
  const r = new Uint8Array(bytes.length + 21); // o bloco entra logo depois do cabeçalho IHDR, que termina no byte 33
  r.set(bytes.subarray(0, 33)); r.set(bloco, 33); r.set(bytes.subarray(33), 54);
  return r;
}

export function nomeDeSaida(nome, extensao) { return nome.replace(/\.[a-z0-9]{2,5}$/i, '') + '.' + extensao; }
export function nomesUnicos(nomes) {
  const vistos = new Map();
  return nomes.map(n => {
    const chave = n.toLowerCase(), vez = (vistos.get(chave) || 0) + 1; vistos.set(chave, vez);
    return vez === 1 ? n : n.replace(/(\.[^.]+)$/, ` (${vez})$1`);
  });
}

// ZIP sem compressão: JPG e PNG já são comprimidos, então só junta os arquivos.
export function zip(arquivos) {
  const enc = new TextEncoder(), partes = [], indice = []; let pos = 0;
  const agora = new Date(), hora = agora.getHours() << 11 | agora.getMinutes() << 5 | agora.getSeconds() >> 1;
  const data = (agora.getFullYear() - 1980) << 9 | (agora.getMonth() + 1) << 5 | agora.getDate();
  for (const { nome, dados } of arquivos) {
    const n = enc.encode(nome), crc = crc32(dados), comum = new DataView(new ArrayBuffer(26));
    comum.setUint16(0, 20, true); comum.setUint16(2, 0x0800, true); comum.setUint16(6, hora, true); comum.setUint16(8, data, true);
    comum.setUint32(10, crc, true); comum.setUint32(14, dados.length, true); comum.setUint32(18, dados.length, true); comum.setUint16(22, n.length, true);
    const meio = new Uint8Array(comum.buffer), central = new Uint8Array(46), vc = new DataView(central.buffer);
    vc.setUint32(0, 0x02014B50, true); vc.setUint16(4, 20, true); central.set(meio, 6); vc.setUint32(42, pos, true);
    partes.push(Uint8Array.of(0x50, 0x4B, 3, 4), meio, n, dados); indice.push(central, n); pos += 30 + n.length + dados.length;
  }
  const tamanho = indice.reduce((s, b) => s + b.length, 0), fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054B50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true); fim.setUint32(12, tamanho, true); fim.setUint32(16, pos, true);
  return new Blob([...partes, ...indice, fim.buffer], { type: 'application/zip' });
}

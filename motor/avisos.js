// Selos: medidas simples que ajudam quem confere. São só aviso; nada é bloqueado nem corrigido sozinho.
// Os limites foram ajustados nas 48 fotos do teste de qualidade de dezembro de 2026.
export const SELOS = { pronta: 'Pronta', revisar: 'Revisar', outra: 'Pedir outra' };

export function avaliar(m) {
  const outra = [], revisar = [];
  if (!m.rostoEncontrado) return { selo: 'revisar', motivos: ['Não encontrei o rosto: confira o enquadramento'] };
  const virado = Math.abs(m.viradoGraus);
  if (virado > 30) outra.push('Rosto de lado'); else if (virado >= 20) revisar.push('Rosto um pouco virado');
  if (m.pontosPorPolegada < 150) outra.push('Arquivo muito pequeno, sai sem nitidez');
  if (m.coladaNaCamera) outra.push('Colada na câmera, cabelo ou rosto cortado');
  if (m.topoCortado) revisar.push('Topo da cabeça já veio cortado');
  if (Math.abs(m.inclinacaoRestante) > 12) revisar.push('Cabeça inclinada, sem espaço para endireitar');
  if (m.luzDoRosto < 90) revisar.push('Parece escura: ajuste o brilho se precisar');
  return { selo: outra.length ? 'outra' : revisar.length ? 'revisar' : 'pronta', motivos: [...outra, ...revisar] };
}

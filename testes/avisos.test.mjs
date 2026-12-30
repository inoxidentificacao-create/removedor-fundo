import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliar } from '../motor/avisos.js';

const boa = { viradoGraus: 4, pontosPorPolegada: 600, luzDoRosto: 140, topoCortado: false, coladaNaCamera: false, inclinacaoRestante: 1, rostoEncontrado: true };
const com = (x) => avaliar({ ...boa, ...x });

test('foto boa sai pronta, sem motivo', () => assert.deepEqual(com({}), { selo: 'pronta', motivos: [] }));
test('rosto de lado pede outra foto', () => assert.equal(com({ viradoGraus: -32 }).selo, 'outra'));
test('rosto um pouco virado pede revisão', () => assert.equal(com({ viradoGraus: 26 }).selo, 'revisar'));
test('arquivo minúsculo pede outra foto', () => assert.equal(com({ pontosPorPolegada: 114 }).selo, 'outra'));
test('foto colada na câmera pede outra foto', () => assert.equal(com({ coladaNaCamera: true, topoCortado: true }).selo, 'outra'));
test('topo cortado pede revisão', () => assert.equal(com({ topoCortado: true }).selo, 'revisar'));
test('cabeça que continuou inclinada pede revisão', () => assert.equal(com({ inclinacaoRestante: -14 }).selo, 'revisar'));
test('foto escura pede revisão e sugere o brilho, nunca bloqueia', () => {
  const r = com({ luzDoRosto: 71 }); assert.equal(r.selo, 'revisar'); assert.match(r.motivos[0], /brilho/i);
});
test('sem rosto encontrado pede revisão', () => assert.equal(com({ rostoEncontrado: false }).selo, 'revisar'));
test('o motivo mais grave vem primeiro', () => assert.match(com({ topoCortado: true, viradoGraus: 40 }).motivos[0], /lado/i));

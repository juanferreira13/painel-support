import test from 'node:test';
import assert from 'node:assert/strict';
import { ehAbaDeVistoria, organizarVistorias, nomeCompleto } from '../api/_vistorias.js';

const CAB = ['TIPO', 'NOME', 'PLACA', 'ANALISTA', 'REGULADOR', 'DATA AGENDADO', 'DATA REALIZADA', 'MÊS REFERENCIA', 'OBS'];
const l = (nome, analista, regulador, data) => ['ASSOCIADO', nome, 'AAA-1111', analista, regulador, data, data, '', ''];

test('abas de vistoria: entram as do mês, ficam fora as cópias e as demais', () => {
  for (const t of ['VISTORIA PRESENCIAL ', 'NOVEMBRO VISTORIA PRESENCIAL ', 'vistorias Fevereiro']) assert.equal(ehAbaDeVistoria(t), true, t);
  for (const t of ['Cópia de VISTORIA PRESENCIAL', 'COMISSÃO NOVEMBRO', 'VIDROS 10/11']) assert.equal(ehAbaDeVistoria(t), false, t);
});
test('conta só a linha com data realizada no mês da aba', () => {
  const m = organizarVistorias([
    { titulo: 'VISTORIA PRESENCIAL ', linhas: [CAB, l('A', 'VICTOR', 'LUCAS', '04/12/2026'), l('B', 'VICTOR', 'LUCAS', '05/12/2026'), l('C', 'HELOÁ', '', '12H'), l('D', 'HELOÁ', 'LUCAS', '30/11/2026')] },
    { titulo: 'NOVEMBRO VISTORIA PRESENCIAL ', linhas: [CAB, l('E', 'HELOÁ', 'JÚLIO', '03/11/2026'), l('F', 'HELOÁ', '', '30/10/2026')] }]);
  assert.deepEqual([...m.keys()].sort(), ['2026-11', '2026-12']);
  assert.deepEqual(m.get('2026-12').linhas.map((v) => v.nome), ['A', 'B']);
  assert.deepEqual([m.get('2026-12').semData.length, m.get('2026-12').foraDoMes.length], [1, 1]);
  assert.deepEqual(m.get('2026-11').linhas.map((v) => [v.nome, v.analista, v.regulador]), [['E', 'HELOA', 'JULIO']]);
});
test('apelido vira o nome completo só quando não há dúvida', () => {
  const nomes = ['LILLYAN MILENA DIAS LOPES', 'MARIA EDUARDA LEITE', 'MARIA BEATRIZ ANDRADE', 'JULIO CESAR PREDIGER'];
  assert.equal(nomeCompleto('MILENA', nomes), 'LILLYAN MILENA DIAS LOPES');
  assert.equal(nomeCompleto('JÚLIO', nomes), 'JULIO CESAR PREDIGER');
  assert.equal(nomeCompleto('MARIA', nomes), 'MARIA');
  assert.equal(nomeCompleto('MARIA', nomes, new Set(['MARIA EDUARDA LEITE'])), 'MARIA EDUARDA LEITE');
  assert.equal(nomeCompleto('RAFAEL', nomes), 'RAFAEL');
});

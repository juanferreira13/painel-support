import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { calcularAnalistas, calcularReguladores, completaEm, contaNaComissao, somarMeses, lerAdmissoes } from '../api/_comissao.js';
import { PERMISSOES } from '../api/_auth.js';
import { hojeSaoPaulo } from '../api/_core.js';
import comissao from '../api/comissao.js';

/* ------------------------------------------------ regras */
test('conta: arquivado, cancelado e EXCLUIR ficam fora; os CONSIDERAR entram', () => {
  for (const s of ['ARQUIVADO', 'CANCELADO', 'Cancelado desconsiderar', 'ARQUIVADO POR COTA', 'EXCLUIR', ' excluir ']) assert.equal(contaNaComissao(s), false, s);
  for (const s of ['ARQUIVADO CONSIDERAR', 'cancelado  considerar', 'FINALIZADO', 'NEGADO', 'AUTORIZADO', 'DOC. PENDENTE', 'EM ANDAMENTO']) assert.equal(contaNaComissao(s), true, s);
});
test('3 meses de casa: conta o mês em que completa, mesmo em meses curtos e na virada do ano', () => {
  assert.equal(completaEm('2026-09-22'), '2026-12-22');
  assert.equal(completaEm('2026-11-30'), '2027-02-28');
  assert.equal(completaEm('2026-08-31'), '2026-11-30');
  assert.equal(somarMeses('2026-01', -1), '2025-12');
  assert.equal(somarMeses('2026-12', 1), '2027-01');
});
test('reproduz a comissão de novembro/2026 da planilha antiga', () => {
  const eventos = new Map([['GUILHERME', 36], ['HELOA', 86], ['LILLYAN', 53], ['MARIA EDUARDA', 73], ['VICTOR', 88]]);
  const vistorias = new Map([['GUILHERME', 14], ['HELOA', 7], ['VICTOR', 15]]);
  const admissoes = new Map([['GUILHERME', '2025-04-28'], ['HELOA', '2024-01-02'], ['VICTOR', '2025-01-08'], ['LILLYAN', '2026-09-22'], ['MARIA EDUARDA', '2026-10-30']]);
  const r = calcularAnalistas('2026-11', eventos, vistorias, admissoes), de = Object.fromEntries(r.linhas.map((l) => [l.nome, l]));
  assert.equal(r.aDividir, 126);
  for (const n of ['GUILHERME', 'HELOA', 'VICTOR']) assert.equal(de[n].divisao, 210);
  assert.deepEqual(['GUILHERME', 'HELOA', 'VICTOR'].map((n) => de[n].valorEventos + de[n].divisao), [390, 640, 650]);
  assert.deepEqual(r.linhas.map((l) => [l.nome, l.total]), [['GUILHERME', 460], ['HELOA', 675], ['LILLYAN', 0], ['MARIA EDUARDA', 0], ['VICTOR', 725]]);
  assert.equal(r.linhas.reduce((s, l) => s + l.total, 0), 1860);
  // em dezembro a Lillyan completa 3 meses (22/12) e passa a receber o mês inteiro
  assert.equal(calcularAnalistas('2026-12', eventos, vistorias, admissoes).linhas.find((l) => l.nome === 'LILLYAN').direito, 'sim');
});
test('sem data de admissão não calcula nem divide os eventos da pessoa', () => {
  const r = calcularAnalistas('2026-11', new Map([['ANA', 10], ['BIA', 4]]), new Map(), new Map([['ANA', '2020-01-01']]));
  assert.deepEqual(r.pendentes, ['BIA']);
  assert.equal(r.aDividir, 0);
  assert.deepEqual(r.linhas.map((l) => [l.direito, l.total]), [['sim', 50], ['pendente', 0]]);
});
test('divisão só entre quem tem direito e teve evento no mês', () => {
  const adm = new Map([['ANA', '2020-01-01'], ['FERIAS', '2020-01-01'], ['NOVA', '2026-11-03']]);
  const r = calcularAnalistas('2026-11', new Map([['ANA', 1], ['NOVA', 2]]), new Map([['FERIAS', 3]]), adm);
  assert.deepEqual(r.linhas.map((l) => [l.nome, l.divisao, l.total]), [['ANA', 10, 15], ['FERIAS', 0, 15], ['NOVA', 0, 0]]);
  assert.equal(calcularAnalistas('2026-11', new Map([['NOVA', 2]]), new Map(), adm).recebem, 0);
});
test('reguladores: R$ 30,00 por vistoria (novembro/2026 = R$ 1.050,00)', () => {
  const r = calcularReguladores(new Map([['JULIO', 5], ['LUCAS', 15], ['OZAIR', 10], ['RAFAEL', 5]]));
  assert.deepEqual(r.linhas.map((l) => l.total), [150, 450, 300, 150]);
});
test('admissão: linha repetida vale a última, vazio apaga', () => {
  assert.deepEqual([...lerAdmissoes([['ANALISTA', 'DATA DE ADMISSÃO'], ['ana', '22/08/2026'], ['ANA', '22/09/2026'], ['BIA', '01/01/2020'], ['BIA', '']])], [['ANA', '2026-09-22']]);
  assert.equal(lerAdmissoes(null).size, 0);
});

/* ------------------------------------------------ acessos e gravação (planilha em memória) */
test('menus: cada papel só tem a própria comissão; a coordenação tem as duas', () => {
  const c = (p) => PERMISSOES[p].filter((k) => k.startsWith('comissao-'));
  assert.deepEqual(c('gerencial'), ['comissao-analistas', 'comissao-reguladores']);
  assert.deepEqual(c('analistas'), ['comissao-analistas']);
  assert.deepEqual(c('reguladores'), ['comissao-reguladores']);
  assert.deepEqual(c('consultores'), []);
});

const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const saJson = JSON.stringify({ client_email: 'teste@example.invalid', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const MES = hojeSaoPaulo().slice(0, 7), br = (dia, mes = MES) => `${dia}/${mes.slice(5, 7)}/${mes.slice(0, 4)}`;
const SGA = [['PROTOCOLO', 'TIPO EVENTO', 'MOTIVO EVENTO', 'NOME ASSOCIADO', 'PLACA', 'NOME TERCEIRO', 'PLACA TERCEIRO', 'ANALISTA RESPONSAVEL', 'DATA COMUNICADO EVENTO', 'STATUS SGA', 'VISTORIADOR'],
  ['1', 'ASSOCIADO', 'COLISAO', 'Maria', 'AAA1A11', '', '', 'ANA', br('01'), 'FINALIZADO', 'LUCAS'],
  ['1', 'TERCEIRO', 'COLISAO', 'Maria', 'AAA1A11', 'José', 'BBB2B22', 'ANA', br('01'), 'NEGADO', 'NÃO INFORMADO'],
  ['2', 'ASSOCIADO', 'VIDROS', 'Pedro', 'CCC3C33', '', '', 'ANA', br('01'), 'CANCELADO', 'LUCAS'],
  ['3', 'ASSOCIADO', 'VIDROS', 'Rita', 'DDD4D44', '', '', 'BIA', br('01'), 'ARQUIVADO CONSIDERAR', ''],
  ['4', 'ASSOCIADO', 'VIDROS', 'Sem', 'EEE5E55', '', '', '', br('01'), 'AUTORIZADO', ''],
  ['5', 'ASSOCIADO', 'VIDROS', 'Antigo', 'FFF6F66', '', '', 'ANTIGA', br('01', somarMeses(MES, -3)), 'FINALIZADO', '']];
const abas = { SGA };
// planilha ANALISTAS: a aba do mês corrente (sem o mês no nome) e uma que não é de vistoria
const vistoria = (nome, analista, regulador, data, obs = '') => ['TERCEIRO', nome, 'PL-' + nome, analista, regulador, data, data, '', obs];
let abasVistoria = { 'VIDROS 01/01': [['X']], 'VISTORIA PRESENCIAL ': [['SEM REGRESSO', 'NOME', 'PLACA', 'ANALISTA', 'REGULADOR', 'DATA AGENDADO', 'DATA REALIZADA', 'MÊS REFERENCIA', 'OBS'],
  vistoria('V1', 'Ana', 'LUCAS', br('01')), vistoria('V2', 'ANÁ', 'Lucas', br('02')), vistoria('V3', 'ANA', '', br('02'), 'FOTOS NÃO ANEXADAS'), vistoria('V4', 'BIA', 'LUCAS', '')] };
const escritas = [];
const faixa = (r) => { const m = r.match(/^'?([^'!]+)'?(?:!([A-Z])(\d+))?/); return { aba: m[1], lin: m[3] ? m[3] - 1 : 0 }; };
async function chamar(usuario, tipo, corpo, cabecalhos = {}) {
  const original = globalThis.fetch, env = { ...process.env }, ok = (j) => ({ ok: true, json: async () => j });
  Object.assign(process.env, { GOOGLE_SERVICE_ACCOUNT_JSON: saJson, SHEET_SINISTRO: 'g', SHEET_VISTORIAS: 'v',
    VIEW_USERS: JSON.stringify({ coord: { senha: 's', papel: 'gerencial' }, ana: { senha: 's', papel: 'analistas' }, reg: { senha: 's', papel: 'reguladores' }, con: { senha: 's', papel: 'consultores' } }) });
  globalThis.fetch = async (url, op = {}) => {
    url = String(url);
    if (url.includes('oauth2')) return ok({ access_token: 't' });
    if (url.includes('/spreadsheets/v')) {
      assert.ok(!op.method && !op.body, 'a planilha de vistorias é só lida');
      if (!abasVistoria) return ok({ error: { message: 'sem acesso' } });
      if (url.includes('?fields=')) return ok({ sheets: Object.keys(abasVistoria).map((title) => ({ properties: { title } })) });
      return ok({ valueRanges: new URL(url).searchParams.getAll('ranges').map((f) => { assert.match(f, /!A:I$/); return { values: abasVistoria[f.slice(1, -5)] }; }) });
    }
    const dados = op.body ? JSON.parse(op.body) : null, rng = decodeURIComponent((url.split('/values/')[1] || '').split('?')[0]);
    if (dados) escritas.push(rng || 'batchUpdate');
    if (url.endsWith(':batchUpdate')) { abas[dados.requests[0].addSheet.properties.title] = []; return ok({}); }
    if (rng.endsWith(':append')) { abas[rng.slice(0, -7)].push(dados.values[0].map(String)); return ok({}); }
    if (op.method === 'PUT') { const f = faixa(rng); abas[f.aba][f.lin] = dados.values[0].map(String); return ok({}); }
    const t = abas[rng] || abas[rng.split('!')[0]];
    return ok(t ? { values: t } : { error: { status: 'INVALID_ARGUMENT', message: 'Unable to parse range: ' + rng } });
  };
  const res = { setHeader() {}, end(t) { this.corpo = JSON.parse(t); } };
  try {
    await comissao({ method: corpo ? 'POST' : 'GET', url: '/api/comissao?tipo=' + tipo, body: corpo,
      headers: { authorization: 'Basic ' + Buffer.from(usuario + ':s').toString('base64'), 'content-type': 'application/json', ...cabecalhos } }, res);
  } finally { globalThis.fetch = original; for (const k in process.env) if (!(k in env)) delete process.env[k]; Object.assign(process.env, env); }
  return { status: res.statusCode, ...res.corpo };
}

test('servidor só entrega a comissão da própria função', async () => {
  for (const [u, tipo, esperado] of [['coord', 'analistas', 200], ['coord', 'reguladores', 200], ['ana', 'analistas', 200], ['ana', 'reguladores', 403], ['reg', 'reguladores', 200],
    ['reg', 'analistas', 403], ['con', 'analistas', 403], ['con', 'reguladores', 403], ['ninguem', 'analistas', 401], ['coord', 'sinistro', 400]])
    assert.equal((await chamar(u, tipo)).status, esperado, `${u} em ${tipo}`);
  const r = await chamar('reg', 'reguladores');
  assert.equal('eventos' in r, false, 'os eventos dos analistas não vão para os reguladores');
  assert.equal('equipe' in r, false);
  assert.deepEqual(r.comissao[MES].linhas, [{ nome: 'LUCAS', vistorias: 2, total: 60 }], 'uma vistoria = uma linha com regulador e data realizada no mês');
  assert.deepEqual(r.vistorias.linhas.map((l) => [l[0], l[3]]), [['LUCAS', 'V1'], ['LUCAS', 'V2']]);
  assert.deepEqual(r.abasVistoria[MES], { aba: 'VISTORIA PRESENCIAL', semPessoa: ['PL-V3'], semData: ['PL-V4'], foraDoMes: [] });
});
test('eventos do mês: uma linha do SGA = um evento; sem analista vai separado', async () => {
  const r = await chamar('ana', 'analistas'), c = r.comissao[MES];
  assert.deepEqual(c.linhas.map((l) => [l.nome, l.eventos]), [['ANA', 2], ['BIA', 1]]);
  assert.deepEqual(c.pendentes, ['ANA', 'BIA']);
  assert.equal(r.eventos.linhas.filter((l) => l[2].startsWith(MES)).length, 4);
  assert.deepEqual(r.equipe[somarMeses(MES, -1)].map((p) => p.nome), ['ANTIGA'], 'a lista olha os 3 meses que terminam no mês');
  assert.deepEqual(r.equipe[MES].map((p) => p.nome), ['ANA', 'BIA']);
  assert.equal(r.podeEditar, false);
  assert.deepEqual(c.linhas.map((l) => l.vistorias), [3, null], 'quantidade da planilha de vistorias, sem misturar com a dos reguladores');
  assert.equal(r.vistoriasErro, '');
});
test('só a coordenação grava; a primeira gravação cria a aba e as seguintes trocam a mesma linha', async () => {
  escritas.length = 0;
  for (const u of ['ana', 'reg']) assert.equal((await chamar(u, u === 'ana' ? 'analistas' : 'reguladores', { admissao: { nome: 'ANA', data: '2020-01-10' } })).status, 403);
  assert.equal(escritas.length, 0);
  let r = await chamar('coord', 'analistas', { admissao: { nome: 'ana', data: '2020-01-10' } });
  assert.equal(r.status, 200);
  assert.deepEqual(abas['COMISSÃO ADMISSÃO'].map((l) => l.slice(0, 2)), [['ANALISTA', 'DATA DE ADMISSÃO'], ['ANA', '10/01/2020']]);
  assert.equal(abas['COMISSÃO ADMISSÃO'][1][3], 'COORD');
  r = await chamar('coord', 'analistas', { admissao: { nome: 'BIA', data: hojeSaoPaulo().slice(0, 8) + '01' } });
  await chamar('coord', 'analistas', { admissao: { nome: 'ANA', data: '2021-02-03' } });
  assert.deepEqual(abas['COMISSÃO ADMISSÃO'].slice(1).map((l) => l.slice(0, 2)), [['ANA', '03/02/2021'], ['BIA', br('01')]]);
  assert.equal((await chamar('coord', 'analistas')).equipe[MES].find((p) => p.nome === 'ANA').admissao, '2021-02-03', 'a data trocada é a que vale');
  r = await chamar('coord', 'analistas', { admissao: { nome: 'ANA', data: '' } });
  assert.ok(r.comissao[MES].pendentes.includes('ANA'), 'apagar a data volta a pessoa para pendente');
  r = await chamar('coord', 'analistas', { admissao: { nome: 'ANA', data: '2021-02-03' } });
  assert.equal(abas['COMISSÃO ADMISSÃO'].length, 3, 'trocar e apagar usam a mesma linha');
  assert.deepEqual(r.comissao[MES].linhas.map((l) => [l.nome, l.valorEventos, l.divisao, l.valorVistorias, l.total]), [['ANA', 10, 5, 15, 30], ['BIA', 0, 0, 0, 0]]);
});
test('recusa valores errados sem gravar nada', async () => {
  escritas.length = 0;
  const amanha = new Date(Date.parse(hojeSaoPaulo()) + 864e5).toISOString().slice(0, 10);
  for (const admissao of [{ nome: 'ANA', data: '0002-01-01' }, { nome: 'ANA', data: '2026-02-30' }, { nome: 'ANA', data: amanha }, { nome: '=SOMA(1)', data: '2020-01-01' }, { nome: '', data: '' }])
    assert.equal((await chamar('coord', 'analistas', { admissao })).status, 400, JSON.stringify(admissao));
  assert.equal((await chamar('coord', 'analistas', { vistorias: { mes: MES, nome: 'ANA', quantidade: '3' } })).status, 400, 'vistoria não é mais digitada no painel');
  assert.equal((await chamar('coord', 'reguladores', { admissao: { nome: 'ANA', data: '2020-01-01' } })).status, 400, 'admissão é só dos analistas');
  assert.equal((await chamar('coord', 'analistas', { admissao: { nome: 'ANA', data: '2020-01-01' } }, { origin: 'https://outro.example', host: 'painel' })).status, 403);
  assert.equal(escritas.length, 0);
});
test('sem a planilha de vistorias: analistas continuam com aviso; reguladores recebem o erro', async () => {
  const guardada = abasVistoria, agora = Date.now; abasVistoria = null; Date.now = () => agora() + 60_000;   // passa do cache
  try {
    const r = await chamar('ana', 'analistas');
    assert.equal(r.status, 200);
    assert.match(r.vistoriasErro, /sem acesso/);
    assert.deepEqual(r.comissao[MES].linhas.map((l) => l.vistorias), [null, null]);
    assert.equal((await chamar('reg', 'reguladores')).status, 502);
  } finally { abasVistoria = guardada; Date.now = agora; }
});

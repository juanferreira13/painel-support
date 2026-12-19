import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { carregarTudo } from '../api/_core.js';
import salvar from '../api/salvar.js';

// Planilha de mentira, em memória: lê e grava como a API do Google Sheets (só o que o painel usa).
function planilha(abas) {
  const escritas = [];
  const faixa = (r) => { const m = decodeURIComponent(r).match(/^'?([^'!]+)'?(?:!([A-Z]+)(\d+)(?::[A-Z]+(\d+))?)?/); return { aba: m[1], col: m[2] ? [...m[2]].reduce((s, c) => s * 26 + c.charCodeAt(0) - 64, 0) - 1 : 0, lin: m[3] ? m[3] - 1 : 0 }; };
  const gravar = (r, valores) => { const f = faixa(r); valores.forEach((l, i) => l.forEach((v, j) => { const t = abas[f.aba]; while (t.length <= f.lin + i) t.push([]); t[f.lin + i][f.col + j] = String(v); })); };
  const ok = (j) => ({ ok: true, json: async () => j });
  return { abas, escritas, fetch: async (url, op = {}) => {
    url = String(url);
    if (url.includes('oauth2.googleapis.com')) return ok({ access_token: 't' });
    if (url.includes('/drive/')) return ok({});
    const corpo = op.body ? JSON.parse(op.body) : null, rng = url.split('/values/')[1]?.split('?')[0];
    if (corpo) escritas.push(decodeURIComponent(url.split('/spreadsheets/')[1]));
    if (url.endsWith('/values:batchUpdate')) { for (const d of corpo.data) gravar(d.range, d.values); return ok({}); }
    if (url.endsWith(':batchUpdate')) { for (const r of corpo.requests) abas[r.addSheet.properties.title] = []; return ok({}); }
    if (rng.includes(':append')) { abas[decodeURIComponent(rng.split(':append')[0])].push(...corpo.values); return ok({}); }
    if (op.method === 'PUT') { gravar(rng, corpo.values); return ok({}); }
    const nome = decodeURIComponent(rng), t = abas[nome] || abas[nome.split('!')[0]];
    return ok(t ? { values: t } : { error: { status: 'INVALID_ARGUMENT', message: 'Unable to parse range: ' + nome } });
  } };
}
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const saJson = JSON.stringify({ client_email: 'teste@example.invalid', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const dia = (meses) => { const d = new Date(); d.setUTCDate(10); d.setUTCMonth(d.getUTCMonth() - meses); const [a, m, x] = d.toISOString().slice(0, 10).split('-'); return `${x}/${m}/${a}`; };
const base = () => ({
  SIGA: [['PROTOCOLO SIGA', 'SETOR', 'Tarefa', 'Nome'], ['2026-1', 'REGULADORES', 'Verificar Pendencia', 'Maria'], ['2026-2', 'REGULADORES', 'Verificar Pendência na Regulação', 'José'], ['2026-3', 'CONSULTORES', 'Execução do Reparo', 'Rita']],
  SGA: [['PROTOCOLO']],
  'BASE VISTORIA INICIAL': [['NUMERO', 'REGULADOR ANALISTA', 'DATA DA ANALISE'], ['2026-1', 'LUIZ', '18/11/2026'], ['2026-3', 'ANA', '20/11/2026']],
  'HISTÓRICO REGULARIZAÇÕES': [['DATA DA REGULARIZAÇÃO', 'PROTOCOLO SIGA', 'TAREFA', 'REGULARIZADO POR'],
    [dia(1) + ' 08:39', '9', 'X', 'Lucas Brito'], [dia(2), '8', 'X', 'OZAIR JUNIOR'], [dia(1), '7', 'X', 'LUCAS  BRITO'], [dia(7), '6', 'X', 'NOME ANTIGO'], ['', '5', 'X', 'SEM DATA']],
});
async function comPlanilha(abas, fn) {
  const p = planilha(abas), original = globalThis.fetch, env = { ...process.env };
  globalThis.fetch = p.fetch;
  Object.assign(process.env, { GOOGLE_SERVICE_ACCOUNT_JSON: saJson, SHEET_SINISTRO: 'g', SHEET_REGULADORES: 'r',
    VIEW_USERS: JSON.stringify({ reg: { senha: 's', papel: 'reguladores' }, ana: { senha: 's', papel: 'analistas' } }) });
  const enviar = async (corpo, usuario = 'reg') => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(t) { this.corpo = JSON.parse(t); } };
    await salvar({ method: 'POST', body: corpo, headers: { authorization: 'Basic ' + Buffer.from(usuario + ':s').toString('base64'), 'content-type': 'application/json' } }, res);
    return res;
  };
  try { await fn({ p, enviar, carregar: () => carregarTudo({ saJson, sheetSinistro: 'g', sheetReguladores: 'r' }) }); }
  finally { globalThis.fetch = original; for (const k in process.env) if (!(k in env)) delete process.env[k]; Object.assign(process.env, env); }
}
const iso = (br) => br.split('/').reverse().join('-'), DIA = dia(1), DIA2 = dia(2);
const reg = (protocolo, valor, data = iso(DIA)) => ({ registros: [{ protocolo, campo: 'regularizadoPor', valor }, ...(data == null ? [] : [{ protocolo, campo: 'dataRegularizacao', valor: valor ? data : '' }])] });

test('lista começa com os nomes do histórico dos últimos 3 meses, sem repetir', () => comPlanilha(base(), async ({ p, carregar }) => {
  const r = await carregar();
  assert.deepEqual(r.listas.regularizadores, ['LUCAS BRITO', 'OZAIR JUNIOR']);
  assert.equal('LISTA REGULARIZADO POR' in p.abas, false, 'só ler não cria a aba');
}));

test('vistoria inicial aparece em qualquer processo que esteja na base', () => comPlanilha(base(), async ({ carregar }) => {
  const r = await carregar();
  assert.deepEqual(['2026-1', '2026-2', '2026-3'].map((k) => r.processos.find((x) => x.protocoloSiga === k).dataRegulagem), ['2026-11-18', '', '2026-11-20']);
}));

test('regularizado por: cria o título na coluna livre, grava, edita, limpa e volta na leitura', () => comPlanilha(base(), async ({ p, enviar, carregar }) => {
  const aba = p.abas['BASE VISTORIA INICIAL'], por = async (k) => (await carregar()).processos.find((x) => x.protocoloSiga === k).regularizadoPor;
  assert.equal((await enviar(reg('2026-1', 'LUCAS BRITO'))).statusCode, 200);
  assert.deepEqual(aba.slice(0, 2), [['NUMERO', 'REGULADOR ANALISTA', 'DATA DA ANALISE', 'REGULARIZADO POR', 'DATA DA REGULARIZAÇÃO'], ['2026-1', 'LUIZ', '18/11/2026', 'LUCAS BRITO', DIA]]);
  assert.deepEqual(p.abas['LISTA REGULARIZADO POR'], [['REGULARIZADO POR'], ['LUCAS BRITO'], ['OZAIR JUNIOR']], 'a primeira gravação cria a aba da lista');
  assert.equal(await por('2026-1'), 'LUCAS BRITO');
  await enviar(reg('2026-1', 'OZAIR JUNIOR'));
  assert.equal(await por('2026-1'), 'OZAIR JUNIOR');
  // só a data muda: o nome fica
  assert.equal((await enviar({ registros: [{ protocolo: '2026-1', campo: 'dataRegularizacao', valor: iso(DIA2) }] })).statusCode, 200);
  assert.deepEqual(aba[1].slice(3), ['OZAIR JUNIOR', DIA2]);
  // limpar o nome limpa a data
  await enviar(reg('2026-1', '', null));
  assert.deepEqual(aba[1].slice(3), ['', '']);
  assert.equal(await por('2026-1'), '');
  assert.equal(aba[1][2], '18/11/2026', 'a data da vistoria não muda');
  // processo que ainda não está na base: linha nova, sem data
  await enviar(reg('2026-2', 'OZAIR JUNIOR'));
  assert.deepEqual(aba.at(-1), ['2026-2', '', '', 'OZAIR JUNIOR', DIA]);
  const depois = await carregar();
  assert.equal(depois.vistorias.some((v) => v.protocolo === '2026-2'), false, 'sem data não conta como vistoria');
  assert.deepEqual(depois.regularizacoes, [{ protocolo: '2026-2', pessoa: 'OZAIR JUNIOR', data: iso(DIA) }], 'vai para o gráfico de regularizações');
  // e a data pode ser preenchida e editada depois, sem mexer no nome
  await enviar({ registros: [{ protocolo: '2026-2', campo: 'dataRegulagem', valor: '2026-12-01' }] });
  assert.deepEqual(aba.at(-1), ['2026-2', '', '01/12/2026', 'OZAIR JUNIOR', DIA]);
}));

test('a coluna do nome já existe na planilha: a da data entra na próxima coluna livre', () => comPlanilha(base(), async ({ p, enviar, carregar }) => {
  const aba = p.abas['BASE VISTORIA INICIAL']; aba[0].push('REGULARIZADO POR'); aba[1].push('THAIS');
  const antes = await carregar();
  assert.deepEqual([antes.processos.find((x) => x.protocoloSiga === '2026-1').regularizadoPor, antes.regularizacoes], ['THAIS', []], 'sem data não entra no gráfico');
  // só a data: o nome salvo vale mesmo fora da lista
  assert.equal((await enviar({ registros: [{ protocolo: '2026-1', campo: 'dataRegularizacao', valor: iso(DIA) }] })).statusCode, 200);
  assert.deepEqual(aba.slice(0, 2), [['NUMERO', 'REGULADOR ANALISTA', 'DATA DA ANALISE', 'REGULARIZADO POR', 'DATA DA REGULARIZAÇÃO'], ['2026-1', 'LUIZ', '18/11/2026', 'THAIS', DIA]]);
  assert.equal((await carregar()).processos.find((x) => x.protocoloSiga === '2026-1').dataRegularizacao, iso(DIA));
}));

test('regularizado por: a data é obrigatória e não pode ser futura nem ter o ano errado', () => comPlanilha(base(), async ({ p, enviar }) => {
  const amanha = new Date(Date.now() + 48 * 3600e3).toISOString().slice(0, 10);
  for (const data of [null, '', '0002-12-15', '2002-12-15', amanha, '15/12/2026']) assert.equal((await enviar(reg('2026-1', 'LUCAS BRITO', data))).statusCode, 400, String(data));
  assert.equal((await enviar({ registros: [{ protocolo: '2026-1', campo: 'dataRegularizacao', valor: '' }] })).statusCode, 400);
  assert.deepEqual(p.abas['BASE VISTORIA INICIAL'][1], ['2026-1', 'LUIZ', '18/11/2026']);
}));

test('coluna do regulador acompanha o Reg. orçamentista do painel', () => {
  const abas = base();
  abas.REGULADORES = [['PROTOCOLO SIGA', 'REGULADOR SGA'], ['2026-1', 'LUCAS BRITO DE MORAIS'], ['2026-2', 'RAFAEL COUTO'], ['2026-4', 'Não informado'], ['2026-5', 'ANA'], ['2026-5', 'BIA']];
  abas.SGA = [['PROTOCOLO'], ['10']];
  abas['BASE VISTORIA INICIAL'].push(['2026-2', '', '01/12/2026'], ['2026-4', 'MARCOS', '02/12/2026'], ['2026-5', 'CARLA', '03/12/2026'], ['2026-9', 'FORA DO PAINEL', '04/12/2026']);
  return comPlanilha(abas, async ({ p, carregar }) => {
    const aba = p.abas['BASE VISTORIA INICIAL'], coluna = () => aba.slice(1).map((l) => [l[0], l[1]]);
    const r = await carregar();
    // corrige o diferente e o em branco (com dois nomes, vale o que o painel mostra); sem nome ou fora do painel, fica como está
    const certo = [['2026-1', 'LUCAS BRITO DE MORAIS'], ['2026-3', 'ANA'], ['2026-2', 'RAFAEL COUTO'], ['2026-4', 'MARCOS'], ['2026-5', 'BIA'], ['2026-9', 'FORA DO PAINEL']];
    assert.deepEqual(coluna(), certo);
    assert.deepEqual(r.vistorias.map((v) => [v.protocolo, v.pessoa]), certo, 'o gráfico de vistorias já sai com o nome certo');
    const gravou = p.escritas.filter((e) => e.endsWith('values:batchUpdate')).length;
    assert.equal(gravou, 1);
    await carregar();
    assert.equal(p.escritas.filter((e) => e.endsWith('values:batchUpdate')).length, gravou, 'sem diferença, não grava de novo');
    // leitura incompleta (integrador gravando a aba REGULADORES): não mexe
    aba[1][1] = 'OUTRO'; p.abas.REGULADORES = [];
    await carregar();
    assert.equal(aba[1][1], 'OUTRO');
  });
});

test('regularizado por: nome fora da lista é recusado e nada é gravado no processo', () => comPlanilha(base(), async ({ p, enviar }) => {
  for (const nome of ['FULANO', '=1+1']) {
    const r = await enviar(reg('2026-1', nome));
    assert.equal(r.statusCode, 400);
    assert.match(r.corpo.erro, /não está na lista/);
  }
  assert.deepEqual(p.abas['BASE VISTORIA INICIAL'][1], ['2026-1', 'LUIZ', '18/11/2026']);
}));

test('lista: acrescenta, edita e exclui sobre o que está na planilha', () => comPlanilha(base(), async ({ p, enviar, carregar }) => {
  const r = await enviar({ lista: { adicionar: ['João da  Silva'], renomear: [{ de: 'LUCAS BRITO', para: 'Lucas Brito de Morais' }] } });
  assert.deepEqual(r.corpo.lista, ['JOÃO DA SILVA', 'LUCAS BRITO DE MORAIS', 'OZAIR JUNIOR']);
  p.abas['LISTA REGULARIZADO POR'].push(['OUTRA PESSOA']);   // alguém mudou a lista enquanto isso
  const r2 = await enviar({ lista: { excluir: ['OZAIR JUNIOR', 'JOÃO DA SILVA'] } });
  assert.deepEqual(r2.corpo.lista, ['LUCAS BRITO DE MORAIS', 'OUTRA PESSOA']);
  assert.deepEqual((await carregar()).listas.regularizadores, ['LUCAS BRITO DE MORAIS', 'OUTRA PESSOA'], 'as linhas que sobraram ficam em branco');
  // nome digitado direto na planilha, com um caractere que o painel não aceitaria ao acrescentar
  p.abas['LISTA REGULARIZADO POR'].push(['Equipe A/B']);
  assert.equal((await enviar(reg('2026-1', 'EQUIPE A/B'))).statusCode, 200);
  assert.equal((await enviar({ lista: { adicionar: ['=IMPORTXML("x")'] } })).statusCode, 400);
  assert.equal((await enviar({ lista: { adicionar: [' '] } })).statusCode, 400);
}));

test('data da vistoria com o ano pela metade é recusada e a planilha não muda', () => comPlanilha(base(), async ({ p, enviar }) => {
  for (const valor of ['0002-12-15', '0020-12-15', '0202-12-15', '2002-12-15', '2026-13-01', '15/12/2026']) {
    const r = await enviar({ registros: [{ protocolo: '2026-1', campo: 'dataRegulagem', valor }] });
    assert.equal(r.statusCode, 400, valor);
  }
  assert.equal(p.abas['BASE VISTORIA INICIAL'][1][2], '18/11/2026');
  assert.equal((await enviar({ registros: [{ protocolo: '2026-1', campo: 'dataRegulagem', valor: '2026-12-15' }] })).statusCode, 200);
  assert.equal(p.abas['BASE VISTORIA INICIAL'][1][2], '15/12/2026');
}));

test('quem não tem acesso aos reguladores não grava', () => comPlanilha(base(), async ({ p, enviar }) => {
  assert.equal((await enviar(reg('2026-1', 'LUCAS BRITO'), 'ana')).statusCode, 403);
  assert.equal((await enviar({ lista: { excluir: ['LUCAS BRITO'] } }, 'ana')).statusCode, 403);
  assert.equal(p.escritas.length, 0);
}));

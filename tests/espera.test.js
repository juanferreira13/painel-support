import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { lerJson, carregarTudo } from '../api/_core.js';

const depois = (ms, v) => new Promise((ok) => setTimeout(ok, ms, v));
const parada = (op) => new Promise((_, erro) => op.signal.addEventListener('abort', () => erro(op.signal.reason)));   // só termina cancelada
const resposta = (v) => ({ json: async () => v });
// Troca o fetch por `responder(n, url, opcoes)`, n = 1 na primeira chamada; devolve as chamadas feitas.
async function comFetch(responder, usar) {
  const original = globalThis.fetch, chamadas = [];
  globalThis.fetch = (url, op = {}) => { chamadas.push({ url: String(url), op }); return responder(chamadas.length, String(url), op); };
  try { return await usar(chamadas); } finally { globalThis.fetch = original; }
}

test('leitura que responde no tempo normal é pedida uma vez só', () => comFetch(async () => resposta('a'), async (c) => {
  assert.equal(await lerJson('x', {}, { reforco: 20, limite: 60 }), 'a');
  await depois(40);
  assert.equal(c.length, 1);
}));
test('leitura travada: pede de novo, usa a segunda e cancela a primeira', () => comFetch((n, _u, op) => n === 1 ? parada(op) : Promise.resolve(resposta('b')), async (c) => {
  assert.equal(await lerJson('x', { headers: { a: '1' } }, { reforco: 20, limite: 500 }), 'b');
  assert.equal(c.length, 2);
  assert.deepEqual(c[1].op.headers, { a: '1' });
  assert.equal(c[0].op.signal.aborted, true);
}));
test('leitura só lenta não é jogada fora: vale a que chegar primeiro', () => comFetch((n, _u, op) => n === 1 ? depois(60, resposta('lenta')) : parada(op), async (c) => {
  assert.equal(await lerJson('x', {}, { reforco: 20, limite: 500 }), 'lenta');
  assert.equal(c.length, 2);
}));
test('conexão que cai é repetida na hora; caindo de novo, dá erro marcado', async () => {
  await comFetch((n) => n === 1 ? Promise.reject(new Error('caiu')) : Promise.resolve(resposta('ok')), async (c) => {
    assert.equal(await lerJson('x', {}, { reforco: 5000, limite: 6000 }), 'ok');
    assert.equal(c.length, 2);
  });
  await comFetch(() => Promise.reject(new Error('caiu')), async (c) => {
    await assert.rejects(lerJson('x', {}, { reforco: 5000, limite: 6000 }), (e) => e.semResposta === true && /sem resposta do Google: caiu/.test(e.message));
    assert.equal(c.length, 2);
  });
});
test('as duas travadas: desiste no limite, com erro', () => comFetch((_n, _u, op) => parada(op), async (c) => {
  await assert.rejects(lerJson('x', {}, { reforco: 10, limite: 40 }), (e) => e.semResposta === true && /demorou demais/.test(e.message));
  assert.equal(c.length, 2);
  assert.ok(c.every((x) => x.op.signal.aborted));
}));

// Carga completa com a aba `alvo` no estado dado: "travada" (nunca responde) ou "recusada" (o Google devolve erro).
async function carga(t, alvo, estado) {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const saJson = { client_email: 'teste@example.invalid', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
  const abas = { 'SGA!A:AL': [['PROTOCOLO', 'STATUS SGA'], ['1', 'AUTORIZADO']], 'INTEGRAÇÃO!A:AF': [['Numero', 'Cadastro'], ['2026-1', '01/12/2026']], '_ATUALIZACAO_INTEGRADOR!A1:C20': [['FONTE', 'ATUALIZADO_EM']] };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let fim = null;
  return comFetch(async (_n, url, op) => {
    if (url.includes('oauth2')) return resposta({ access_token: 't' });
    if (url.includes('/drive/v3/')) return resposta({ modifiedTime: '2026-12-12T21:38:56.473Z' });
    const aba = decodeURIComponent(url.split('/values/')[1].split('?')[0]);
    if (op.method !== 'PUT' && aba === alvo) return estado === 'travada' ? parada(op) : resposta({ error: { status: 'RESOURCE_EXHAUSTED', message: 'cota' } });
    return resposta({ values: abas[aba] || [] });
  }, async (c) => {
    carregarTudo({ saJson, sheetSinistro: 'g', sheetReguladores: '' }).then((r) => { fim = { r }; }, (erro) => { fim = { erro }; });
    for (let s = 0; !fim && s < 60; s++) { for (let i = 0; i < 20; i++) await new Promise(setImmediate); if (!fim) t.mock.timers.tick(1000); }
    return { ...fim, gravou: c.filter((x) => x.op.method === 'PUT').map((x) => decodeURIComponent(x.url)) };
  });
}
test('aba que não responde interrompe a carga, em vez de virar zeros na tela', async (t) => {
  const { r, erro } = await carga(t, 'BASE VISTORIA INICIAL', 'travada');
  assert.equal(r, undefined);
  assert.match(erro.message, /demorou demais/);
});
test('aba que o Google recusa continua seguindo vazia, como antes', async (t) => {
  const { r, gravou } = await carga(t, 'BASE VISTORIA INICIAL', 'recusada');
  assert.deepEqual(r.vistorias, []);
  assert.equal(gravou.length, 1);   // a linha de controle segue sendo gravada
  assert.match(gravou[0], /_ATUALIZACAO_INTEGRADOR!A2:C2/);
});
test('sem conseguir ler _ATUALIZACAO_INTEGRADOR, não grava nada nela', async (t) => {
  const { r, gravou } = await carga(t, '_ATUALIZACAO_INTEGRADOR!A1:C20', 'recusada');
  assert.deepEqual(gravou, []);
  assert.equal(r.gerado.br, '12/12/2026, 18:38');
});

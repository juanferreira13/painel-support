import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/transcricoes.js';

const basic = (u) => 'Basic ' + Buffer.from(u + ':senha').toString('base64');
const responder = () => ({ setHeader() {}, end(v) { this.body = JSON.parse(v); } });

test('a consulta limita o usuário comum e permite somente administradores explícitos', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch;
  Object.assign(process.env, { VIEW_USERS: JSON.stringify({ ana: { senha: 'senha', papel: 'analistas' }, larissa: { senha: 'senha', papel: 'gerencial' } }),
    SUPABASE_URL: 'https://exemplo.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_falsa', TRANSCRICOES_ADMIN_USERS: 'larissa' });
  const urls = []; globalThis.fetch = async (url, opts) => { urls.push(new URL(url)); assert.equal(opts.headers.authorization, undefined); return { ok: true, json: async () => [] }; };
  try {
    const anon = responder(); await handler({ method: 'GET', headers: {} }, anon); assert.equal(anon.statusCode, 401);
    const ana = responder(); await handler({ method: 'GET', headers: { authorization: basic('ana') } }, ana);
    assert.equal(ana.statusCode, 200); assert.equal(urls[0].searchParams.get('usuario'), 'eq.ana'); assert.equal(ana.body.administrador, false);
    const larissa = responder(); await handler({ method: 'GET', headers: { authorization: basic('larissa') } }, larissa);
    assert.equal(urls[1].searchParams.has('usuario'), false); assert.equal(larissa.body.administrador, true);
  } finally { process.env = env; globalThis.fetch = fetchOriginal; }
});

test('a transcrição é salva com o usuário autenticado e sem armazenar áudio', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch;
  Object.assign(process.env, { VIEW_USERS: JSON.stringify({ ana: { senha:'senha', papel:'analistas' } }), SUPABASE_URL:'https://exemplo.supabase.co', SUPABASE_SERVICE_ROLE_KEY:'falsa', GEMINI_API_KEY:'falsa' });
  let salvo;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('generativelanguage.googleapis.com')) {
      assert.match(String(url), /gemini-flash-latest:generateContent/);
      return { ok: true, json: async () => ({ candidates:[{content:{parts:[{text:'Transcrição de teste'}]}}] }) };
    }
    salvo = JSON.parse(opts.body); return { ok: true, json: async () => [{ id: 1, ...salvo }] };
  };
  try {
    const res = responder();
    await handler({ method:'POST', headers:{authorization:basic('ana'), 'content-type':'application/json'}, body:{ nome:'teste.mp3', mime:'audio/mpeg', audio:'dGVzdGU=', usuario:'outra' } }, res);
    assert.equal(res.statusCode, 201); assert.equal(salvo.usuario, 'ana'); assert.equal(salvo.texto, 'Transcrição de teste');
    assert.equal(Object.hasOwn(salvo, 'audio'), false);
  } finally { process.env = env; globalThis.fetch = fetchOriginal; }
});

test('informa limite de uso sem expor a resposta ou gravar dados', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch, errorOriginal = console.error;
  Object.assign(process.env, { VIEW_USERS: JSON.stringify({ ana: { senha:'senha', papel:'analistas' } }), SUPABASE_URL:'https://exemplo.supabase.co', SUPABASE_SECRET_KEY:'sb_secret_falsa', GEMINI_API_KEY:'falsa' });
  let chamadas = 0;
  globalThis.fetch = async () => { chamadas++; return { ok:false, status:429, json: async () => ({ error:{ message:'detalhe privado' } }) }; };
  console.error = () => {};
  try {
    const res = responder();
    await handler({ method:'POST', headers:{authorization:basic('ana'), 'content-type':'application/json'}, body:{ nome:'teste.ogg', mime:'audio/ogg', audio:'dGVzdGU=' } }, res);
    assert.equal(res.statusCode, 502); assert.match(res.body.erro, /limite de uso/); assert.doesNotMatch(res.body.erro, /detalhe privado/); assert.equal(chamadas, 3);
  } finally { process.env = env; globalThis.fetch = fetchOriginal; console.error = errorOriginal; }
});

test('tenta outro modelo quando Gemini responde indisponível e salva uma única vez', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch, errorOriginal = console.error;
  Object.assign(process.env, { VIEW_USERS: JSON.stringify({ ana: { senha:'senha', papel:'analistas' } }), SUPABASE_URL:'https://exemplo.supabase.co', SUPABASE_SECRET_KEY:'sb_secret_falsa', GEMINI_API_KEY:'falsa' });
  let tentativas = 0, gravacoes = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes('generativelanguage.googleapis.com')) {
      tentativas++;
      if (tentativas === 1) return { ok:false, status:503 };
      assert.match(String(url), /gemini-3\.5-flash:generateContent/);
      return { ok:true, json:async () => ({ candidates:[{content:{parts:[{text:'Áudio transcrito'}]}}] }) };
    }
    gravacoes++; return { ok:true, json:async () => [{id:1}] };
  };
  console.error = () => {};
  try {
    const res = responder();
    await handler({ method:'POST', headers:{authorization:basic('ana'), 'content-type':'application/json'}, body:{ nome:'teste.ogg', mime:'audio/ogg', audio:'dGVzdGU=' } }, res);
    assert.equal(res.statusCode, 201); assert.equal(tentativas, 2); assert.equal(gravacoes, 1);
  } finally { process.env = env; globalThis.fetch = fetchOriginal; console.error = errorOriginal; }
});

test('edição: a pessoa só altera a própria transcrição e o registro guarda quem editou', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch;
  Object.assign(process.env, { VIEW_USERS: JSON.stringify({ ana: { senha:'senha', papel:'analistas' } }), SUPABASE_URL:'https://exemplo.supabase.co', SUPABASE_SECRET_KEY:'sb_secret_falsa' });
  const pedidos = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(url); pedidos.push({ u, metodo: opts.method || 'GET', corpo: opts.body && JSON.parse(opts.body) });
    if ((opts.method || 'GET') === 'GET') return { ok: true, json: async () => [{ id: 7, metadados: { duracao: '0:48' } }] };
    return { ok: true, json: async () => [{ id: 7, ...JSON.parse(opts.body) }] };
  };
  try {
    const res = responder();
    await handler({ method:'PATCH', headers:{ authorization:basic('ana'), 'content-type':'application/json' },
      body:{ id: 7, texto: ' Texto corrigido ', referencia: 'P1', metadados: { nome: 'José', envolvido: 'Associado', data: '2026-10-07', editado_por: 'outra' } } }, res);
    assert.equal(res.statusCode, 200);
    const patch = pedidos.find((p) => p.metodo === 'PATCH');
    assert.equal(patch.u.searchParams.get('id'), 'eq.7'); assert.equal(patch.u.searchParams.get('usuario'), 'eq.ana');
    assert.equal(patch.corpo.texto, 'Texto corrigido'); assert.equal(patch.corpo.metadados.editado_por, 'ana');
    assert.equal(patch.corpo.metadados.duracao, '0:48'); assert.equal(Object.hasOwn(patch.corpo, 'usuario'), false);
    const vazio = responder();
    await handler({ method:'PATCH', headers:{ authorization:basic('ana'), 'content-type':'application/json' }, body:{ id: 7, texto: '  ' } }, vazio);
    assert.equal(vazio.statusCode, 400);
  } finally { process.env = env; globalThis.fetch = fetchOriginal; }
});

test('edição de transcrição de outra pessoa (ou inexistente) responde não encontrada', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch;
  Object.assign(process.env, { VIEW_USERS: JSON.stringify({ ana: { senha:'senha', papel:'analistas' } }), SUPABASE_URL:'https://exemplo.supabase.co', SUPABASE_SECRET_KEY:'sb_secret_falsa' });
  let gravou = false;
  globalThis.fetch = async (url, opts = {}) => { if (opts.method === 'PATCH') gravou = true; return { ok: true, json: async () => [] }; };
  try {
    const res = responder();
    await handler({ method:'PATCH', headers:{ authorization:basic('ana'), 'content-type':'application/json' }, body:{ id: 9, texto: 'x' } }, res);
    assert.equal(res.statusCode, 404); assert.equal(gravou, false);
  } finally { process.env = env; globalThis.fetch = fetchOriginal; }
});

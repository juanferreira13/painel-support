import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import handler from '../api/transcricoes.js';

const basic = (u) => 'Basic ' + Buffer.from(u + ':senha').toString('base64');
const responder = () => ({ setHeader() {}, end(v) { this.body = JSON.parse(v); } });
// chave RSA descartável só para o teste assinar o JWT (não é credencial real)
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const SA = JSON.stringify({ client_email: 'teste@exemplo.iam.gserviceaccount.com', private_key: privateKey });
const CABECALHO = ['id', 'criado_em', 'usuario', 'nome_arquivo', 'referencia', 'metadados', 'texto'];
const ambiente = (extra = {}) => ({
  VIEW_USERS: JSON.stringify({ ana: { senha: 'senha', papel: 'analistas' }, bia: { senha: 'senha', papel: 'analistas' }, larissa: { senha: 'senha', papel: 'gerencial' } }),
  GOOGLE_SERVICE_ACCOUNT_JSON: SA, SHEET_SINISTRO: 'planilha-teste', GEMINI_API_KEY: 'falsa', TRANSCRICOES_ADMIN_USERS: 'larissa', ...extra,
});
const tokenOu = (url) => (String(url).includes('oauth2.googleapis.com') ? { json: async () => ({ access_token: 'tok' }) } : null);

// planilha de teste: linha 1 = cabeçalho; id 1 (ana, linha 2) e id 2 (bia, linha 3, com duração)
const planilha = () => [CABECALHO,
  ['1', '2026-12-01T10:00:00.000Z', 'ana', 'a.ogg', 'REF-A', '{"nome":"X"}', 'texto de ana'],
  ['2', '2026-12-02 10:00:00.123456+00', 'bia', 'b.ogg', '', '{"duracao":"0:42"}', 'texto de bia']];

test('a consulta mostra ao usuário só as suas transcrições; administradores veem todas', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch;
  Object.assign(process.env, ambiente());
  globalThis.fetch = async (url, opts) => tokenOu(url) || (assert.equal(opts.headers.authorization, 'Bearer tok'), { json: async () => ({ values: planilha() }) });
  try {
    const anon = responder(); await handler({ method: 'GET', headers: {} }, anon); assert.equal(anon.statusCode, 401);
    const ana = responder(); await handler({ method: 'GET', headers: { authorization: basic('ana') } }, ana);
    assert.equal(ana.statusCode, 200); assert.equal(ana.body.administrador, false);
    assert.deepEqual(ana.body.registros.map((r) => r.usuario), ['ana']);
    assert.deepEqual(ana.body.registros[0].metadados, { nome: 'X' });
    const larissa = responder(); await handler({ method: 'GET', headers: { authorization: basic('larissa') } }, larissa);
    assert.equal(larissa.body.administrador, true);
    assert.deepEqual(larissa.body.registros.map((r) => r.id), [2, 1]); // mais recente primeiro, inclusive formato antigo
  } finally { process.env = env; globalThis.fetch = fetchOriginal; }
});

test('a transcrição é gravada na aba com o usuário autenticado, em modo RAW, com duração e sem áudio', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch;
  Object.assign(process.env, ambiente());
  let gravado;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (tokenOu(u)) return tokenOu(u);
    if (u.includes('generativelanguage.googleapis.com')) {
      assert.match(u, /gemini-flash-latest:generateContent/);
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '=SOMA(1;1) transcrição' }] } }] }) };
    }
    if (opts.method === 'POST') {
      assert.match(u, /valueInputOption=RAW/); assert.match(u, /:append\?/);
      gravado = JSON.parse(opts.body).values[0]; return { json: async () => ({}) };
    }
    return { json: async () => ({ values: [CABECALHO] }) }; // aba sem registros: primeiro id = 1
  };
  try {
    const res = responder();
    await handler({ method: 'POST', headers: { authorization: basic('ana'), 'content-type': 'application/json' },
      body: { nome: 'teste.mp3', mime: 'audio/mpeg', audio: 'dGVzdGU=', usuario: 'outra', referencia: 'REF-1', metadados: { nome: 'Fulano', envolvido: 'Associado', data: '2026-12-01', duracao: '1:05' } } }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.registro.id, 1); assert.equal(res.body.registro.usuario, 'ana');
    assert.equal(gravado.length, 7); assert.equal(gravado[0], 1); assert.equal(gravado[2], 'ana');
    assert.equal(gravado[6], '=SOMA(1;1) transcrição');
    const meta = JSON.parse(gravado[5]);
    assert.equal(meta.nome, 'Fulano'); assert.equal(meta.envolvido, 'Associado'); assert.equal(meta.data, '2026-12-01');
    assert.equal(meta.duracao, '1:05'); assert.equal(meta.placa, ''); // campos não informados ficam vazios
    assert.equal(Object.hasOwn(meta, 'audio'), false);
  } finally { process.env = env; globalThis.fetch = fetchOriginal; }
});

test('edição: o dono altera a própria linha, a duração medida no envio é preservada e o registro volta atualizado', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch;
  Object.assign(process.env, ambiente());
  let escrita;
  globalThis.fetch = async (url, opts) => {
    if (tokenOu(url)) return tokenOu(url);
    if (opts?.method === 'PUT') { escrita = { url: String(url), body: JSON.parse(opts.body) }; return { json: async () => ({ updatedRange: 'x' }) }; }
    return { json: async () => ({ values: planilha() }) };
  };
  try {
    const res = responder();
    await handler({ method: 'PATCH', headers: { authorization: basic('ana'), 'content-type': 'application/json' },
      body: { id: 1, referencia: 'REF-NOVA', texto: '  texto revisado  ', metadados: { nome: 'Novo Nome', envolvido: 'Condutor', data: '2026-12-03' } } }, res);
    assert.equal(res.statusCode, 200);
    assert.match(escrita.url, /TRANSCRICOES!E2%3AG2|TRANSCRICOES!E2:G2/); // linha 2 = id 1
    assert.equal(escrita.body.values[0][0], 'REF-NOVA');
    assert.equal(escrita.body.values[0][2], 'texto revisado');
    const meta = JSON.parse(escrita.body.values[0][1]);
    assert.equal(meta.nome, 'Novo Nome'); assert.equal(meta.editado_por, 'ana'); assert.ok(meta.editado_em);
    assert.equal(res.body.registro.id, 1); assert.equal(res.body.registro.texto, 'texto revisado');
  } finally { process.env = env; globalThis.fetch = fetchOriginal; }
});

test('edição: duração de um registro com duração gravada não é apagada na edição', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch;
  Object.assign(process.env, ambiente());
  let escrita;
  globalThis.fetch = async (url, opts) => {
    if (tokenOu(url)) return tokenOu(url);
    if (opts?.method === 'PUT') { escrita = JSON.parse(opts.body); return { json: async () => ({}) }; }
    return { json: async () => ({ values: planilha() }) };
  };
  try {
    const res = responder();
    await handler({ method: 'PATCH', headers: { authorization: basic('larissa'), 'content-type': 'application/json' },
      body: { id: 2, texto: 'corrigido pela coordenação', metadados: {} } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(escrita.values[0][1]).duracao, '0:42');
  } finally { process.env = env; globalThis.fetch = fetchOriginal; }
});

test('edição: quem não é dono nem administrador recebe 404 e nada é gravado', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch;
  Object.assign(process.env, ambiente());
  let gravacoes = 0;
  globalThis.fetch = async (url, opts) => {
    if (tokenOu(url)) return tokenOu(url);
    if (opts?.method === 'PUT') gravacoes++;
    return { json: async () => ({ values: planilha() }) };
  };
  try {
    const res = responder();
    await handler({ method: 'PATCH', headers: { authorization: basic('bia'), 'content-type': 'application/json' },
      body: { id: 1, texto: 'tentativa de alterar a transcrição da Ana' } }, res);
    assert.equal(res.statusCode, 404); assert.equal(gravacoes, 0);
  } finally { process.env = env; globalThis.fetch = fetchOriginal; }
});

test('edição: valida texto vazio, id inválido e envolvido desconhecido sem tocar na planilha', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch;
  Object.assign(process.env, ambiente());
  let chamadasSheets = 0;
  globalThis.fetch = async (url) => { if (String(url).includes('sheets.googleapis')) chamadasSheets++; return tokenOu(url) || { json: async () => ({ values: planilha() }) }; };
  try {
    const casos = [{ id: 1, texto: '   ' }, { id: 'x', texto: 'ok' }, { id: 1, texto: 'ok', metadados: { envolvido: 'Estranho' } }];
    for (const body of casos) {
      const res = responder();
      await handler({ method: 'PATCH', headers: { authorization: basic('ana'), 'content-type': 'application/json' }, body }, res);
      assert.equal(res.statusCode, 400);
    }
    assert.equal(chamadasSheets, 0);
  } finally { process.env = env; globalThis.fetch = fetchOriginal; }
});

test('informa limite de uso sem expor a resposta ou gravar dados', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch, errorOriginal = console.error;
  Object.assign(process.env, ambiente());
  let chamadas = 0, gravacoes = 0;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (tokenOu(u)) return tokenOu(u);
    if (u.includes('generativelanguage')) { chamadas++; return { ok: false, status: 429, json: async () => ({ error: { message: 'detalhe privado' } }) }; }
    if (opts?.method === 'POST') gravacoes++;
    return { json: async () => ({ values: [CABECALHO] }) };
  };
  console.error = () => {};
  try {
    const res = responder();
    await handler({ method: 'POST', headers: { authorization: basic('ana'), 'content-type': 'application/json' }, body: { nome: 'teste.ogg', mime: 'audio/ogg', audio: 'dGVzdGU=' } }, res);
    assert.equal(res.statusCode, 502); assert.match(res.body.erro, /limite de uso/); assert.doesNotMatch(res.body.erro, /detalhe privado/);
    assert.equal(chamadas, 3); assert.equal(gravacoes, 0);
  } finally { process.env = env; globalThis.fetch = fetchOriginal; console.error = errorOriginal; }
});

test('tenta outro modelo quando Gemini responde indisponível e grava uma única vez', async () => {
  const env = { ...process.env }, fetchOriginal = globalThis.fetch, errorOriginal = console.error;
  Object.assign(process.env, ambiente());
  let tentativas = 0, gravacoes = 0;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (tokenOu(u)) return tokenOu(u);
    if (u.includes('generativelanguage.googleapis.com')) {
      tentativas++;
      if (tentativas === 1) return { ok: false, status: 503 };
      assert.match(u, /gemini-3\.5-flash:generateContent/);
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Áudio transcrito' }] } }] }) };
    }
    if (opts.method === 'POST') { gravacoes++; return { json: async () => ({}) }; }
    return { json: async () => ({ values: [CABECALHO, ['7', '2026-12-01T00:00:00.000Z', 'ana', 'x', '', '{}', 't']] }) };
  };
  console.error = () => {};
  try {
    const res = responder();
    await handler({ method: 'POST', headers: { authorization: basic('ana'), 'content-type': 'application/json' }, body: { nome: 'teste.ogg', mime: 'audio/ogg', audio: 'dGVzdGU=' } }, res);
    assert.equal(res.statusCode, 201); assert.equal(tentativas, 2); assert.equal(gravacoes, 1);
    assert.equal(res.body.registro.id, 8); // maior id existente (7) + 1
  } finally { process.env = env; globalThis.fetch = fetchOriginal; console.error = errorOriginal; }
});

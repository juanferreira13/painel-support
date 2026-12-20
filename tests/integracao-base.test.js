import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { carregarTudo, ultimoRegistro, impressaoDados, LINHA_CONTROLE, mesclarOficinas, historicoEmColunas } from '../api/_core.js';

// Planilha falsa: cada aba pedida ao Sheets devolve a tabela daqui; guarda quais abas foram lidas.
async function carregar(abas) {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const saJson = { client_email: 'teste@example.invalid', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
  const lidas = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('oauth2.googleapis.com')) return { json: async () => ({ access_token: 'teste' }) };
    const aba = decodeURIComponent(String(url).split('/values/')[1].split('?')[0]);
    lidas.push(aba);
    return { json: async () => ({ values: abas[aba] || [] }) };
  };
  try { return { r: await carregarTudo({ saJson, sheetSinistro: 'gerencial', sheetReguladores: '' }), lidas }; }
  finally { globalThis.fetch = original; }
}

const CAB_INTEG = ['Numero', 'Integração', 'Origem', 'Regional', 'Cooperativa', 'STATUS SIGA', 'Proprietário', 'Estado',
  'Tipo Veic.', 'Cobertura', 'Placa', 'Chassi', 'Cadastro', 'Abertura', 'Entrada Oficina', 'Liberação', 'Regulador',
  'Duração', 'Oficina', 'PROTOCOLO', 'PLACA 2', 'COMPETENCIA', 'CHAVE', 'TAREFA SIGA', 'Dias em atraso', 'Data início reparo'];
const integ = (numero, status, nome, cobertura, placa, protocolo, tarefa, extra = []) =>
  [numero, protocolo + placa.replace('-', ''), 'COLISÃO', '', '', status, nome, '', 'AUTOMOVEL', cobertura, placa, '', '',
    '02/10/2025', '', '', '', '', 'Oficina X', protocolo, placa.replace('-', ''), '', '', tarefa, tarefa ? '3' : '', '', ...extra];
const CAB_SGA = ['PROTOCOLO', 'TIPO EVENTO', 'MOTIVO EVENTO', 'NOME ASSOCIADO', 'PLACA', 'ASSOCIADO CIDADE', 'ASSOCIADO ESTADO',
  'NOME TERCEIRO', 'PLACA TERCEIRO', 'ANALISTA RESPONSAVEL', 'DATA COMUNICADO EVENTO', 'D A T A  D A  A U T O R I Z A C A O',
  'STATUS SGA', 'VISTORIADOR', 'NOME FANTASIA OFICINA', 'CNPJ', 'MOTIVO NEGADO', 'CAMPO ADICIONAL EVENTO', 'MODELO VEICULO'];
const sga = (tipo, terceiro, placaTerceiro, status, motivo = 'NÃO INFORMADO') =>
  ['100', tipo, 'COLISÃO', 'Ana', 'AAA1111', 'Brasília', 'DF', terceiro, placaTerceiro, 'Analista 1', '01/10/2025',
    tipo === 'ASSOCIADO' ? '05/10/2025' : '00/00/0000', status, 'Vistoriador 1', 'Oficina SGA', '12345678000199', motivo,
    '(ASSOCIADO)', 'GOL 1.0 FLEX'];
const TAREFAS = [['TAREFAS', 'SETOR', 'POR TAREFA'], ['Análise do Processo', 'ANALISTAS', 'ANALISTAS']];

test('INTEGRAÇÃO é a base: mesmas relações da aba SIGA (SGA por protocolo|cobertura|nome, setor pela TAREFAS)', async () => {
  const { r, lidas } = await carregar({
    'INTEGRAÇÃO!A:AF': [CAB_INTEG,
      integ('2025-1', 'FINALIZADO', 'Ana', 'Associado', 'AAA-1111', '100', 'Análise do Processo'),
      integ('2025-9', 'EM ANDAMENTO', 'Davi', 'Associado', 'DDD-4444', '200', 'Tarefa nova'),
      integ('2025-8', 'FINALIZADO', 'Eva', 'Associado', 'EEE-5555', '300', '')],
    'SGA!A:AL': [CAB_SGA, sga('ASSOCIADO', '', '', 'AUTORIZADO')],
    'TAREFAS!A:C': TAREFAS,
  });
  assert.equal(r.baseProcessos, 'INTEGRAÇÃO');
  assert.ok(!lidas.includes('SIGA'), 'não deve ler a aba SIGA');
  assert.deepEqual(r.processos.map((p) => p.protocoloSiga).sort(), ['2025-1', '2025-9']);   // sem tarefa = fora
  const ana = r.processos.find((p) => p.protocoloSiga === '2025-1');
  assert.equal(ana.setor, 'ANALISTAS');
  assert.equal(ana.porTarefa, 'ANALISTAS');
  assert.equal(ana.tarefa, 'Análise do Processo');
  assert.equal(ana.protocoloSga, '100');
  assert.equal(ana.statusSiga, 'FINALIZADO');
  assert.equal(ana.statusSga, 'AUTORIZADO');
  assert.equal(ana.analista, 'Analista 1');
  assert.equal(ana.regulador, 'Vistoriador 1');
  assert.equal(ana.oficinaSga, 'Oficina SGA');
  assert.equal(ana.campoAdicional, '(ASSOCIADO)');
  assert.equal(ana.cidade, 'Brasília');
  assert.equal(ana.uf, 'DF');
  assert.equal(ana.placaSiga, 'AAA-1111');
  assert.equal(ana.placaSga, 'AAA1111');
  assert.equal(ana.dataComunicado, '2025-10-01');
  assert.equal(ana.dataAutorizado, '2025-10-05');
  assert.equal(ana.mesRefSiga, '10/2025');
  assert.equal(ana.diasAtraso, 3);
  assert.equal(ana.evento, 'COLISÃO');        // sem EVENTO SIGA: Origem da INTEGRAÇÃO
  assert.equal(ana.veiculo, 'GOL 1.0 FLEX');  // sem VEÍCULO SIGA: modelo do SGA
  assert.equal(r.processos.find((p) => p.protocoloSiga === '2025-9').setor, 'SETOR DESCONHECIDO');
});

test('Somente SGA liga à linha da própria pessoa na INTEGRAÇÃO, mesmo com 2 terceiros no protocolo', async () => {
  const { r } = await carregar({
    'INTEGRAÇÃO!A:AF': [CAB_INTEG,
      integ('2025-1', 'FINALIZADO', 'Ana', 'Associado', 'AAA-1111', '100', 'Análise do Processo'),
      integ('2025-2', 'FINALIZADO', 'Caio', 'Terceiro', 'CCC-3333', '100', ''),   // 1º terceiro do protocolo
      integ('2025-3', 'NEGADO', 'Bia', 'Terceiro', 'BBB-2222', '100', '')],
    'SGA!A:AL': [CAB_SGA, sga('ASSOCIADO', '', '', 'AUTORIZADO'), sga('TERCEIRO', 'Caio', 'CCC3333', 'EM ANDAMENTO'),
      sga('TERCEIRO', 'Bia', 'BBB2222', 'NEGADO', 'CNH IRREGULAR')],
    'TAREFAS!A:C': TAREFAS,
  });
  const bia = r.processos.find((p) => p.nome === 'Bia');
  assert.ok(bia && bia._somenteSGA);
  assert.equal(bia.statusSga, 'NEGADO');
  assert.equal(bia.statusSiga, 'NEGADO');     // antes vinha o FINALIZADO do Caio
  assert.equal(bia.placaSiga, 'BBB-2222');    // antes vinha a placa do Caio
  assert.ok(!r.processos.some((p) => p.nome === 'Caio'));
});

test('sem VEÍCULO SIGA, terceiro não recebe o modelo do SGA (que é o carro do associado)', async () => {
  const { r } = await carregar({
    'INTEGRAÇÃO!A:AF': [CAB_INTEG, integ('2025-2', 'EM ANDAMENTO', 'Caio', 'Terceiro', 'CCC-3333', '100', 'Análise do Processo')],
    'SGA!A:AL': [CAB_SGA, sga('TERCEIRO', 'Caio', 'CCC3333', 'EM ANDAMENTO')],
    'TAREFAS!A:C': TAREFAS,
  });
  const caio = r.processos.find((p) => p.protocoloSiga === '2025-2');
  assert.equal(caio.veiculo, '');
  assert.equal(caio.statusSga, 'EM ANDAMENTO');   // o resto do SGA continua vindo pela chave
});

test('colunas EVENTO / VEÍCULO SIGA completam o processo e trazem quem está sem tarefa; Responsável do SIGA não é usado', async () => {
  const cab = [...CAB_INTEG, 'EVENTO SIGA', 'VEÍCULO SIGA', 'RESPONSÁVEL SIGA'];
  const { r } = await carregar({
    'INTEGRAÇÃO!A:AF': [cab,
      integ('2025-1', 'FINALIZADO', 'Ana', 'Associado', 'AAA-1111', '100', 'Análise do Processo', ['SINISTRO GRAVE', 'GOL CITY 1.0', 'Maria']),
      integ('2025-8', 'EM ANDAMENTO', 'Eva', 'Associado', 'EEE-5555', '300', '', ['PERDA TOTAL', '', 'João'])],
    'SGA!A:AL': [CAB_SGA, sga('ASSOCIADO', '', '', 'AUTORIZADO')],
    'TAREFAS!A:C': TAREFAS,
  });
  const ana = r.processos.find((p) => p.protocoloSiga === '2025-1');
  assert.equal(ana.evento, 'SINISTRO GRAVE');
  assert.equal(ana.veiculo, 'GOL CITY 1.0');
  assert.equal(ana.responsavel, 'Vistoriador 1');   // VISTORIADOR do SGA, nunca o Responsável do SIGA
  assert.equal(ana.analista, 'Analista 1');   // filtro Analista = ANALISTA RESPONSAVEL do SGA
  const eva = r.processos.find((p) => p.protocoloSiga === '2025-8');
  assert.equal(eva.setor, 'SEM TAREFA');
  assert.equal(eva.tarefa, '');
  assert.equal(eva.evento, 'PERDA TOTAL');
  assert.equal(eva.responsavel, '');
});

test('INTEGRAÇÃO sem a coluna TAREFA SIGA: continua lendo a aba SIGA', async () => {
  const { r, lidas } = await carregar({
    'INTEGRAÇÃO!A:AF': [CAB_INTEG.filter((c) => c !== 'TAREFA SIGA')],
    SIGA: [['PROTOCOLO SIGA', 'SETOR', 'Tarefa'], ['2025-7', 'ANALISTAS', 'Análise do Processo']],
    'TAREFAS!A:C': TAREFAS,
  });
  assert.equal(r.baseProcessos, 'SIGA');
  assert.ok(lidas.includes('SIGA'));
  assert.deepEqual(r.processos.map((p) => p.protocoloSiga), ['2025-7']);
});

test('fechados (cancelado/arquivado) sem tarefa entram só em statusExtra, não nos processos', async () => {
  // Bob: CANCELADO sem tarefa aberta (vai p/ statusExtra). Cid: EM ANDAMENTO sem tarefa (não é alvo, fica fora de tudo).
  const bobSga = ['200', 'ASSOCIADO', 'COLISÃO', 'Bob', 'BBB2222', 'Brasília', 'DF', '', '', 'Analista 2',
    '01/10/2025', '05/10/2025', 'CANCELADO CONSIDERAR', 'Vist', 'Oficina SGA', '123', 'NÃO INFORMADO', '(A)', 'GOL'];
  const { r } = await carregar({
    'INTEGRAÇÃO!A:AF': [CAB_INTEG,
      integ('2025-1', 'FINALIZADO', 'Ana', 'Associado', 'AAA-1111', '100', 'Análise do Processo'),  // ativo
      integ('2025-5', 'CANCELADO', 'Bob', 'Associado', 'BBB-2222', '200', ''),                        // cancelado sem tarefa
      integ('2025-6', 'EM ANDAMENTO', 'Cid', 'Associado', 'CCC-3333', '300', '')],                    // em andamento sem tarefa
    'SGA!A:AL': [CAB_SGA, sga('ASSOCIADO', '', '', 'AUTORIZADO'), bobSga],
    'TAREFAS!A:C': TAREFAS,
  });
  // operacional: só o ativo; os sem tarefa (Bob cancelado, Cid em andamento) ficam fora dos processos
  assert.deepEqual(r.processos.map((p) => p.protocoloSiga).sort(), ['2025-1']);
  // statusExtra: só o CANCELADO (Bob); EM ANDAMENTO (Cid) não é status-alvo
  const extra = r.statusExtra || [];
  assert.deepEqual(extra.map((p) => p.protocoloSiga).sort(), ['2025-5']);
  const bob = extra[0];
  assert.equal(bob._soStatus, true);
  assert.equal(bob.statusSiga, 'CANCELADO');
  assert.equal(bob.statusSga, 'CANCELADO CONSIDERAR');   // granular do SGA, preservado (para o gráfico do consultor)
  assert.ok(bob._grupos.includes('sinistro'));
  assert.ok(bob._grupos.includes('analistas'));          // tem ANALISTA RESPONSAVEL
});

test('sem dados de SGA/INTEGRAÇÃO para comparar, "Atualizado em" cai na modificação da planilha (Drive), não na célula antiga', async () => {
  const { default: handler } = await import('../api/dados.js');
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const env = { ...process.env }, original = globalThis.fetch;
  Object.assign(process.env, {
    GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'teste@example.invalid', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
    SHEET_SINISTRO: 'gerencial', VIEW_USERS: JSON.stringify({ ana: { senha: 'senha', papel: 'analistas' } }),
  });
  const emissaoCelula = '2020-01-01T08:00:00-03:00';   // célula _ATUALIZACAO_INTEGRADOR (defasada)
  const modificado = '2026-12-10T19:53:23.887Z';        // última modificação real da planilha (Drive)
  const abas = { '_ATUALIZACAO_INTEGRADOR!A1:C20': [['FONTE', 'ATUALIZADO_EM'], ['SGA', emissaoCelula]] };
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('oauth2.googleapis.com')) return { json: async () => ({ access_token: 'teste' }) };
    if (u.includes('/drive/v3/files/')) return { json: async () => ({ modifiedTime: modificado }) };
    return { json: async () => ({ values: abas[decodeURIComponent(u.split('/values/')[1].split('?')[0])] || [] }) };
  };
  const res = { setHeader() {}, end(v) { this.body = JSON.parse(v); } };
  try { await handler({ method: 'GET', headers: { authorization: 'Basic ' + Buffer.from('ana:senha').toString('base64') } }, res); }
  finally { globalThis.fetch = original; process.env = env; }
  assert.equal(res.statusCode, 200);
  // usa a modificação do Drive, não a célula do integrador (que estava 6 anos atrás)
  assert.equal(Date.parse(res.body.gerado.iso), Date.parse(modificado));
  assert.notEqual(Date.parse(res.body.gerado.iso), Date.parse(emissaoCelula));
});

test('"Último registro" = data mais recente entre SGA (DATA COMUNICADO EVENTO) e INTEGRAÇÃO (Cadastro), sem datas futuras', async () => {
  const sgaAba = [['PROTOCOLO', 'DATA COMUNICADO EVENTO', 'DATA EVENTO'],
    ['1', '09/12/2026', '01/01/2925'], ['2', '11/12/2026', ''], ['3', '25/12/2026', ''], ['4', '00/00/0000', '']];
  const integAba = [['Numero', 'Cadastro', 'Abertura'], ['2026-1', '10/12/2026', '13/12/2026'], ['2026-2', '', '']];
  const u = ultimoRegistro(sgaAba, integAba, '2026-12-12');
  assert.deepEqual(u, { iso: '2026-12-11', br: '11/12/2026', sga: '11/12/2026', integracao: '10/12/2026' });
  // a INTEGRAÇÃO pode ser a mais recente; sem nenhuma data, "Não informado"
  assert.equal(ultimoRegistro(sgaAba, [['Cadastro'], ['12/12/2026']], '2026-12-12').br, '12/12/2026');
  assert.deepEqual(ultimoRegistro([], [], '2026-12-12'), { iso: '', br: 'Não informado', sga: '', integracao: '' });
  // vem na carga e no /api/dados
  const { r } = await carregar({ 'SGA!A:AL': sgaAba, 'INTEGRAÇÃO!A:AF': integAba, 'TAREFAS!A:C': TAREFAS });
  assert.equal(r.ultimoRegistro.integracao, '10/12/2026');
});

test('impressão de SGA (A:AF) + INTEGRAÇÃO (A:S): ignora fórmulas depois dessas colunas e células vazias do fim', () => {
  const sgaA = [['PROTOCOLO', 'TIPO EVENTO'], ['1', 'ASSOCIADO']];
  const intA = [['Numero', 'Cadastro'], ['2026-1', '10/12/2026']];
  const base = impressaoDados(sgaA, intA);
  const col = (l, i, v) => { const x = [...l]; while (x.length < i) x.push(''); x[i] = v; return x; };
  // INTEGRAÇÃO T em diante (índice 19+) e SGA AG em diante (índice 32+) não contam
  assert.equal(impressaoDados(sgaA, [intA[0], col(intA[1], 23, 'Analisar Documentos')]), base);
  assert.equal(impressaoDados([sgaA[0], col(sgaA[1], 32, 'ação da equipe')], intA), base);
  assert.equal(impressaoDados([sgaA[0], [...sgaA[1], '', '']], intA), base);
  // mudança de dado em A:S / A:AF conta
  assert.notEqual(impressaoDados(sgaA, [intA[0], ['2026-1', '11/12/2026']]), base);
  assert.notEqual(impressaoDados([sgaA[0], col(sgaA[1], 31, 'x')], intA), base);
});

// carga com Drive + escrita na linha de controle de _ATUALIZACAO_INTEGRADOR (guarda o que foi gravado)
async function carregarComControle(controle, modificado) {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const saJson = { client_email: 'teste@example.invalid', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
  const abas = {
    'SGA!A:AL': [CAB_SGA, sga('ASSOCIADO', '', '', 'AUTORIZADO')],
    'INTEGRAÇÃO!A:AF': [CAB_INTEG, integ('2025-1', 'FINALIZADO', 'Ana', 'Associado', 'AAA-1111', '100', 'Análise do Processo')],
    'TAREFAS!A:C': TAREFAS,
    '_ATUALIZACAO_INTEGRADOR!A1:C20': [['FONTE', 'ATUALIZADO_EM'], ['SGA', '2026-12-07T07:43:04-03:00'], ...(controle ? [controle] : [])],
  };
  const gravado = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('oauth2.googleapis.com')) return { json: async () => ({ access_token: 'teste' }) };
    if (u.includes('/drive/v3/files/')) return { json: async () => ({ modifiedTime: modificado }) };
    const aba = decodeURIComponent(u.split('/values/')[1].split('?')[0]);
    if (opts.method === 'PUT') { gravado.push({ aba, valores: JSON.parse(opts.body).values }); return { json: async () => ({}) }; }
    return { json: async () => ({ values: abas[aba] || [] }) };
  };
  try { return { r: await carregarTudo({ saJson, sheetSinistro: 'gerencial', sheetReguladores: '' }), gravado, abas }; }
  finally { globalThis.fetch = original; }
}

test('"Atualizado em" = última mudança em SGA/INTEGRAÇÃO: edição em outra aba não muda a hora', async () => {
  const drive = '2026-12-12T21:38:56.473Z';   // alguém editou outra aba às 18:38
  // 1ª carga sem linha de controle: registra a impressão com a hora do Drive
  const a = await carregarComControle(null, drive);
  assert.equal(a.gravado.length, 1);
  assert.equal(a.gravado[0].aba, '_ATUALIZACAO_INTEGRADOR!A3:C3');
  const [nome, hora, imp] = a.gravado[0].valores[0];
  assert.equal(nome, LINHA_CONTROLE);
  assert.equal(hora, '2026-12-12T18:38:56-03:00');
  assert.equal(a.r.gerado.br, '12/12/2026, 18:38');
  // dados iguais: mantém a hora guardada, mesmo com o Drive mais novo, e não grava nada
  const b = await carregarComControle([LINHA_CONTROLE, '2026-12-12T08:05:11-03:00', imp], '2026-12-12T23:00:00Z');
  assert.equal(b.gravado.length, 0);
  assert.equal(b.r.gerado.br, '12/12/2026, 08:05');
  // marcação inicial feita à mão (hora sem impressão): guarda a impressão e mantém a hora
  const c = await carregarComControle([LINHA_CONTROLE, '2026-12-12T08:05:11-03:00'], drive);
  assert.deepEqual(c.gravado[0].valores[0], [LINHA_CONTROLE, '2026-12-12T08:05:11-03:00', imp]);
  assert.equal(c.r.gerado.br, '12/12/2026, 08:05');
  // dados diferentes (impressão antiga): nova hora = modificação do arquivo agora
  const d = await carregarComControle([LINHA_CONTROLE, '2026-12-11T08:00:00-03:00', 'impressao-antiga'], drive);
  assert.equal(d.gravado[0].aba, '_ATUALIZACAO_INTEGRADOR!A3:C3');
  assert.equal(d.gravado[0].valores[0][1], '2026-12-12T18:38:56-03:00');
  assert.equal(d.r.gerado.br, '12/12/2026, 18:38');
});

test('oficinas: a linha mais nova da mesma oficina sobrepõe a antiga sem apagar o que ela não trouxe', () => {
  const r = mesclarOficinas([
    { nome: 'PEDRO LTDA', fantasia: 'PEDRO CAR', oficina: 'PEDRO CAR', cnpj: '11.111.111/0001-11', cidade: 'Brasília', uf: 'DF', situacao: 'ATIVO', consultor: 'LUIS', segmento: 'FUNILARIA' },
    { nome: 'OUTRA', fantasia: '', oficina: 'OUTRA', cnpj: '22.222.222/0001-22', cidade: 'Goiânia', uf: 'GO', situacao: 'ATIVO', consultor: '' },
    { nome: 'PEDRO LTDA ME', fantasia: '', oficina: 'PEDRO LTDA ME', cnpj: '11111111000111', cidade: '', uf: '0', situacao: 'INATIVO', consultor: '', segmento: 'FUNILARIA E PINTURA' },
  ]);
  assert.equal(r.length, 2);
  const p = r[0];
  assert.equal(p.nome, 'PEDRO LTDA ME');          // novo
  assert.equal(p.situacao, 'INATIVO');            // novo
  assert.equal(p.segmento, 'FUNILARIA E PINTURA');
  assert.equal(p.fantasia, 'PEDRO CAR');          // vazio no novo: mantém
  assert.equal(p.oficina, 'PEDRO CAR');
  assert.equal(p.cidade, 'Brasília');
  assert.equal(p.uf, 'DF');                       // "0" não apaga
  assert.equal(p.consultor, 'LUIS');
});

test('Sinistro = aba SGA inteira: linhas que não são processo viram histórico; competência = coluna AJ', async () => {
  const cab = [...CAB_SGA, 'COMPETENCIA', 'STATUS SIGA'];
  const outra = (protocolo, nome, status, competencia, statusSiga) => {
    const l = sga('ASSOCIADO', '', '', status); l[0] = protocolo; l[3] = nome; return [...l, competencia, statusSiga];
  };
  const { r } = await carregar({
    'INTEGRAÇÃO!A:AF': [CAB_INTEG,
      integ('2025-1', 'FINALIZADO', 'Ana', 'Associado', 'AAA-1111', '100', 'Análise do Processo'),
      integ('2025-5', 'FINALIZADO', 'Bia', 'Associado', 'BBB-2222', '500', '')],
    'SGA!A:AL': [cab, [...sga('ASSOCIADO', '', '', 'AUTORIZADO'), '11/2025', 'EM ANDAMENTO'],
      outra('500', 'Bia', 'FINALIZADO', '09/2025', 'FINALIZADO'),
      outra('600', 'Caio', 'CANCELADO CONSIDERAR', '8/2025', '#N/A')],
    'TAREFAS!A:C': TAREFAS,
  });
  // o processo ativo representa a 1ª linha do SGA e ganha a competência da coluna AJ (não a da abertura)
  assert.deepEqual(r.processos.map((p) => [p.protocoloSiga, p.competencia]), [['2025-1', '2025-11']]);
  assert.equal(r.historicoSga.length, 2);   // 3 linhas no SGA = 1 processo + 2 do histórico
  const [bia, caio] = r.historicoSga;
  assert.equal(bia.protocoloSiga, '2025-5');   // protocolo SIGA pela INTEGRAÇÃO (PROTOCOLO + cobertura + nome)
  assert.equal(bia.statusSga, 'FINALIZADO');
  assert.equal(bia.statusSiga, 'FINALIZADO');
  assert.equal(bia.competencia, '2025-09');
  assert.equal(bia._concluido, true);
  assert.equal(bia.setor, 'SEM SETOR SIGA');
  assert.equal(caio.statusSiga, '');            // #N/A não vira status
  assert.equal(caio.statusSga, 'CANCELADO CONSIDERAR');
  assert.equal(caio.competencia, '2025-08');
  assert.equal(caio.cidade, 'Brasília');
  // formato compacto: o cliente remonta cada item com padrao + campos
  const h = historicoEmColunas(r.historicoSga);
  assert.equal(h.linhas.length, 2);
  const remontado = Object.assign({}, h.padrao, Object.fromEntries(h.campos.map((c, i) => [c, h.linhas[1][i]])));
  assert.equal(remontado.nome, 'Caio');
  assert.equal(remontado.tarefa, '');
  assert.equal(remontado.diasAberto, null);
  assert.equal(remontado._historico, true);
});

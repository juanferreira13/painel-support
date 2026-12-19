/* ------------------------------------------------------------------------- *
 * _core.js — leitura do Google Sheets (conta de serviço) e mapeamento das
 * linhas para o formato que o painel consome (mesmo shape dos dados demo).
 *
 * Não é uma rota (prefixo "_"): é importado por api/dados.js. Também roda em
 * Node puro para teste local. Sem dependências externas: JWT assinado com
 * node:crypto e leitura via fetch na Sheets API v4 (somente leitura).
 * ------------------------------------------------------------------------- */
import crypto from "node:crypto";

/* ----------------------------------------------------------- leitura com limite de espera */
// De vez em quando uma leitura do Google fica parada, e a tela esperava junto em "Carregando…". Sem resposta em
// `reforco` ms (ou se a conexão cair), pede de novo e usa a que chegar primeiro: a primeira continua valendo, porque
// lenta não é o mesmo que travada. Em `limite` ms desiste. Os tempos padrão, somados aos do token, cabem no
// maxDuration das rotas (30 s). Só para ler (e para o token): repetir uma gravação poderia duplicar linha.
export async function lerJson(url, opcoes = {}, { reforco = 6000, limite = 18_000 } = {}) {
  const corte = new AbortController();
  let repetiu = false, tReforco, tLimite;
  const pedir = async () => (await fetch(url, { ...opcoes, signal: corte.signal })).json();
  const primeira = pedir();
  const segunda = new Promise((ok, erro) => {
    const repetir = () => { if (repetiu) return; repetiu = true; clearTimeout(tReforco); pedir().then(ok, erro); };
    tReforco = setTimeout(repetir, reforco);
    primeira.catch(repetir);
  });
  const prazo = new Promise((_, erro) => { tLimite = setTimeout(() => erro(new Error("o Google demorou demais para responder")), limite); });
  try { return await Promise.race([Promise.any([primeira, segunda]), prazo]); }
  catch (e) {
    const causa = e instanceof AggregateError ? new Error("sem resposta do Google: " + (e.errors[0] && e.errors[0].message || e.errors[0])) : e;
    throw Object.assign(causa, { semResposta: true });
  } finally { repetiu = true; clearTimeout(tReforco); clearTimeout(tLimite); corte.abort(); }
}

/* ----------------------------------------------------------- auth (JWT RS256 -> access token) */
const b64url = (b) => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function obterToken(saJson, escopo) {
  const sa = typeof saJson === "string" ? JSON.parse(saJson) : saJson;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: escopo || "https://www.googleapis.com/auth/spreadsheets.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: now, exp: now + 3600,
  }));
  const assinado = `${head}.${claim}`;
  const sig = crypto.createSign("RSA-SHA256").update(assinado).sign(sa.private_key);
  const j = await lerJson("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${assinado}.${b64url(sig)}` }),
  }, { reforco: 3000, limite: 8000 });
  if (!j.access_token) throw new Error("falha na autenticação com o Google: " + (j.error_description || j.error || "sem token"));
  return j.access_token;
}

export async function lerAba(token, sheetId, aba) {
  const rng = encodeURIComponent(`${aba}`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${rng}?valueRenderOption=FORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`;
  const j = await lerJson(url, { headers: { authorization: "Bearer " + token } });
  if (j.error) throw new Error(`erro ao ler "${aba}" (${sheetId}): ${j.error.status} ${j.error.message}`);
  return j.values || [];
}

/* ----------------------------------------------------------- helpers de valor */
const trim = (v) => (v == null ? "" : String(v).trim());
const norm = (v) => trim(v).toUpperCase().replace(/\s+/g, " ");
// Tipo de evento (associado/terceiro/patrimonial) em caixa única: SIGA grava "Associado",
// o SGA grava "ASSOCIADO". Padroniza para Título para não duplicar categoria no painel.
const tipoEvento = (v) => { const s = trim(v); return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : ""; };
export function vistoriaDosAnalistas(p) {
  const tarefa = norm(p.tarefa).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return norm(p.setor) === 'ANALISTAS' && ['COMUNICAR AUTORIZACAO', 'ANALISAR NECESSIDADE DE CARRO RESERVA'].includes(tarefa);
}

// A aba REGULADORES guarda histórico; uma linha igual pode continuar nela após
// o processo passar para os consultores. Só marca duplicata quando todas as
// partes identificam o mesmo envolvido e a mesma tarefa nas duas fontes.
export function marcarDuplicadosConsultores(processos) {
  const chave = (p) => {
    const partes = [p.protocoloSiga, p.protocoloSga, p.tarefa, p.cobertura, p.nome].map(norm);
    return partes.every(Boolean) ? JSON.stringify(partes) : '';
  };
  const atuais = new Set(processos.filter((p) => p.setor !== 'REGULADORES' &&
    p.evento !== 'VIDROS' && (p.porTarefa === 'CONSULTORES' || (!p.porTarefa && p.setor === 'CONSULTORES')))
    .map(chave).filter(Boolean));
  for (const p of processos) {
    const k = chave(p);
    p._duplicadoConsultores = p.setor === 'REGULADORES' && !!k && atuais.has(k);
  }
}
const nomeValido = (v) => { const s = trim(v); return /[A-Za-zÀ-ÿ]/.test(s) && !/\d/.test(s) && !/^(N[ÃA]O INFORMADO|N\/A|#REF!)$/i.test(s) ? s : ''; };

// "dd/mm/aaaa" (ou "dd/mm/aa", ou já ISO) -> "aaaa-mm-dd"; vazio -> ""
function paraIso(v) {
  const s = trim(v);
  if (!s) return "";
  let iso = "";
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    iso = `${m[1]}-${m[2]}-${m[3]}`;
  } else {
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (m) {
      let [_, d, mo, a] = m;
      if (a.length === 2) a = (Number(a) > 70 ? "19" : "20") + a;
      iso = `${a}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
  }
  // "data zero" (0000-00-00, 00/00/0000) é marcador de "sem data" no SGA, não uma data real.
  if (!iso || iso.startsWith("0000") || iso.includes("-00-") || iso.endsWith("-00")) return "";
  return iso;
}
// formata CPF/CNPJ quando vier limpo (14/11 dígitos); senão devolve como está
function cnpjFmt(v) {
  const s = trim(v);
  const d = s.replace(/\D/g, "");
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return s;
}
// "aaaa-mm-dd" -> "dd/mm/aaaa" (formato da planilha); vazio -> ""
function isoParaBr(v) {
  const s = trim(v);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}
// índice da 1ª coluna cujo título casa (normalizado); -1 se nenhuma
function acharCol(header, nomes) {
  const alvo = nomes.map((n) => norm(n));
  for (let i = 0; i < header.length; i++) if (alvo.includes(norm(header[i]))) return i;
  return -1;
}
// letra(s) de coluna A1 a partir do índice 0-based
function colLetra(i) { let s = ""; i++; while (i) { s = String.fromCharCode(65 + (i - 1) % 26) + s; i = Math.floor((i - 1) / 26); } return s; }

function paraNumero(v) {
  const s = trim(v).replace(/[^\d,.-]/g, "");
  if (!s) return 0;
  // pt-BR: milhar "." e decimal "," -> remove "." e troca "," por "."
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}
function diasEntreIso(aIso, bIso) {
  if (!aIso || !bIso) return null;
  const a = Date.UTC(+aIso.slice(0, 4), +aIso.slice(5, 7) - 1, +aIso.slice(8, 10));
  const b = Date.UTC(+bIso.slice(0, 4), +bIso.slice(5, 7) - 1, +bIso.slice(8, 10));
  return Math.round((b - a) / 864e5);
}
const hojeIso = () => new Date().toISOString().slice(0, 10);
// dia de hoje no Brasil: "Dias em aberto" é contado em dias do calendário de São Paulo (como o relatório do SIGA),
// sem virar o dia às 21h, quando o UTC já está no dia seguinte
export const hojeSaoPaulo = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/* índice de cabeçalho: nome normalizado -> coluna. getter por lista de nomes (primeiro que casar). */
export function indexador(cabecalho) {
  const idx = new Map();
  cabecalho.forEach((h, i) => { const k = norm(h); if (k) { if (!idx.has(k)) idx.set(k, []); idx.get(k).push(i); } });
  return (linha, ...nomes) => {
    for (const n of nomes) for (const i of idx.get(norm(n)) || []) { const v = linha[i]; if (v != null && String(v).trim() !== "") return v; }
    return "";
  };
}

/* status -> sinais derivados (Fase 1: não há "status da regulação" na planilha) */
const CONCLUIDO_SGA = new Set(["FINALIZADO", "CONCLUIDO", "CONCLUÍDO"]);
const CONCLUIDO_SIGA = new Set(["ARQUIVADO", "LIBERADO", "FINALIZADO"]);
function sinais(statusSiga, statusSga) {
  const si = norm(statusSiga), sg = norm(statusSga);
  const negado = si === "NEGADO" || sg === "NEGADO";
  const concluido = !negado && (CONCLUIDO_SGA.has(sg) || CONCLUIDO_SIGA.has(si));
  let statusRegulacao = "Em regulação";
  if (negado) statusRegulacao = "Negado";
  else if (concluido) statusRegulacao = "Regularizado";
  return { negado, concluido, statusRegulacao };
}

/* ----------------------------------------------------------- mapeamento de uma linha */
export function mapProcessoSiga(get) {
  const abertura = paraIso(get("Data abertura", "Data abertura SIGA"));
  let diasAberto = paraNumero(get("Dias em aberto"));
  if (!diasAberto && abertura) diasAberto = Math.max(0, diasEntreIso(abertura, hojeSaoPaulo()) || 0);
  const statusSiga = trim(get("STATUS SIGA"));
  const statusSga = trim(get("STATUS SGA"));
  const { negado, concluido, statusRegulacao } = sinais(statusSiga, statusSga);
  const setor = norm(get("SETOR")) || "ANALISTAS";
  return {
    setor,
    porTarefa: norm(get("POR TAREFA")),
    protocoloSiga: trim(get("PROTOCOLO SIGA")) || trim(get("Número", "Numero")),
    protocoloSga: trim(get("PROTOCOLO SGA", "PROTOCOLO")),
    nome: trim(get("Nome")),
    nomeTerceiro: trim(get("NOME TERCEIRO")),
    cobertura: tipoEvento(get("Cobertura")),
    evento: trim(get("Evento", "TIPO EVENTO")).toUpperCase(),
    marca: trim(get("MARCA VEICULO", "MARCA")).toUpperCase(),
    modelo: trim(get("MODELO VEICULO", "MODELO")).toUpperCase(),
    cooperativa: trim(get("COOPERATIVA", "COOPERATIVAS")),
    placaSiga: trim(get("Placa SIGA", "Placa", "PLACA")),
    abertura,
    diasAberto,
    competencia: abertura ? abertura.slice(0, 7) : "",
    responsavel: trim(get("Responsável", "Responsavel")),
    reguladorAnalista: "",
    analista: trim(get("ANALISTA", "ANALISTA RESPONSAVEL")),
    cidade: trim(get("CIDADE", "ASSOCIADO CIDADE")),
    uf: trim(get("ESTADO", "ASSOCIADO ESTADO")).toUpperCase(),
    statusSga,
    statusSiga,
    classif: trim(get("CLASSIFICAÇÃO NEGATIVA", "MOTIVO NEGADO", "CLASSIFICACAO NEGATIVA")),
    oficina: trim(get("OFICINA SIGA", "Oficina", "OFICINA")),
    participacao: paraNumero(get("PARTICIPAÇÃO", "PARTICIPACAO")),
    // campos extras (para o gerencial / listas / acusar)
    veiculo: trim(get("Veículo", "Veiculo", "Tipo Veículo")),
    tarefa: trim(get("Tarefa", "TAREFA")),
    dataComunicado: paraIso(get("DATA COMUNICADO EVENTO")),
    diasUteisComunicado: trim(get("DIAS UTEIS COMUNICADO", "DIAS UTEIS DE COMUNICADO", "DIAS UTEIS DO COMUNICADO")),
    dataAutorizado: paraIso(get("DATA AUTORIZADO", "DATA AUTORIZAÇÃO", "DATA AUTORIZACAO")),
    diasUteisAutorizado: trim(get("DIAS UTEIS AUTORIZADO", "DIAS UTEIS DE AUTORIZAÇÃO", "DIAS UTEIS DO AUTORIZAÇÃO", "DIAS UTEIS DE AUTORIZACAO")),
    diasAtrasoSiga: trim(get("Dias em atraso", "Dias em atraso SIGA")),
    diasAtraso: paraNumero(get("Dias em atraso", "Dias em atraso SIGA")),   // coluna O do SIGA (> 0 = atrasado)
    placaSga: trim(get("PLACA SGA")),
    mesRefSiga: trim(get("MÊS REF SIGA", "MES REF SIGA")),
    oficinaSga: trim(get("OFICINA SGA", "OFICINAS")),
    cnpj: trim(get("CNPJ", "CPF/CNPJ")),
    regulador: trim(get("Regulador", "REGULADOR SGA")),
    voluntario: trim(get("VOLUNTARIO", "VOLUNTÁRIO")),
    dataEvento: paraIso(get("DATA EVENTO")),
    dataEntradaOficina: paraIso(get("DATA ENTRADA OFICINA", "DATA DE ENTRADA NA OFICINA", "ENTRADA NA OFICINA")),
    dataInicioReparo: paraIso(get("DATA INÍCIO REPARO", "DATA INICIO REPARO", "DATA DE INÍCIO DO REPARO", "DATA DE INICIO DO REPARO", "INÍCIO DO REPARO", "INICIO DO REPARO")),
    dataEntregaVeiculo: paraIso(get("DATA ENTREGA VEÍCULO", "DATA ENTREGA VEICULO", "DATA DE ENTREGA DO VEÍCULO", "DATA DE ENTREGA DO VEICULO", "ENTREGA DO VEÍCULO", "ENTREGA DO VEICULO")),
    campoAdicional: trim(get("CAMPO ADICIONAL", "CAMPO ADICIONAL EVENTO")),
    consultor: trim(get("CONSULTOR COMERCIAL", "CONSULTOR", "VOLUNTARIO", "VOLUNTÁRIO")),
    // manuais (não vêm da aba SIGA)
    situacao: "", proxima: "", prazo: "", obs: "",
    regularizadoPor: "", dataRegulagem: "", mesReferencia: "", statusRegulacao: "",
    consultorTecnico: trim(get("CONSULTOR TECNICO", "CONSULTOR TÉCNICO")),
    atualizadoEm: "", atualizadoPor: "",
    _negado: negado, _concluido: concluido,
  };
}

/* ----------------------------------------------------------- INTEGRAÇÃO como base dos processos */
// A aba INTEGRAÇÃO (gravada pelo Integrador: 1 linha por envolvido de cada evento do SIGA) é a base do painel,
// no lugar da aba SIGA. As relações são as MESMAS das fórmulas da aba SIGA:
//   · PROTOCOLO SGA = INTEGRAÇÃO!T e STATUS SIGA = INTEGRAÇÃO!F        (aba SIGA: AF e AG, pelo Numero)
//   · colunas do SGA = 1ª linha do SGA cujo PROTOCOLO | TIPO EVENTO | NOME (terceiro, senão associado)
//     é igual a PROTOCOLO | Cobertura | Proprietário                    (aba SIGA: X..AU, por AF | G | I)
//   · SETOR e POR TAREFA = aba TAREFAS pela tarefa                       (aba SIGA: AJ e AV)
//     tarefa vazia = "SEM TAREFA"; tarefa fora da lista = "SETOR DESCONHECIDO"
// Entra no painel quem tem processo aberto na aba SIGA: TAREFA SIGA (col X) preenchida, ou EVENTO SIGA /
// VEÍCULO SIGA (cols AC:AD) preenchidas (processo com a tarefa em branco no SIGA). Essas duas trazem da aba
// SIGA o evento detalhado e o veículo; sem elas, o evento é a Origem da INTEGRAÇÃO (COLISÃO, VIDROS...) e o
// veículo é o modelo do SGA (só associado). O Responsável do SIGA não é usado: o analista vem do SGA.
const TAREFA_INTEGRACAO = "TAREFA SIGA";
const OPCIONAIS_INTEGRACAO = {
  evento: ["EVENTO SIGA", "Evento"],
  veiculo: ["VEÍCULO SIGA", "VEICULO SIGA", "Veículo", "Veiculo"],
};
// Mesmos títulos da aba SIGA: as linhas montadas aqui passam por mapProcessoSiga sem nenhuma mudança.
const CAB_SIGA_INTEGRACAO = [
  "PROTOCOLO SIGA", "Data abertura", "Cobertura", "Evento", "Nome", "Veículo", "Placa SIGA", "Tarefa",
  "Dias em atraso", "Responsável", "Oficina", "Data entrada oficina", "Data início reparo",
  "ANALISTA", "DATA COMUNICADO EVENTO", "DIAS UTEIS COMUNICADO", "DATA AUTORIZADO", "DIAS UTEIS AUTORIZADO",
  "PLACA SGA", "ESTADO", "STATUS SGA", "PROTOCOLO SGA", "STATUS SIGA", "CLASSIFICAÇÃO NEGATIVA", "MÊS REF SIGA",
  "SETOR", "OFICINA SGA", "CNPJ", "Regulador", "VOLUNTARIO", "COOPERATIVA", "PARTICIPAÇÃO", "CIDADE",
  "DATA EVENTO", "CONSULTOR TECNICO", "POR TAREFA", "CAMPO ADICIONAL",
];

/** A INTEGRAÇÃO já traz a tarefa do SIGA (coluna TAREFA SIGA)? Sem ela o painel continua na aba SIGA. */
export function integracaoTemTarefa(integracao) {
  return acharCol((integracao && integracao[0]) || [], [TAREFA_INTEGRACAO]) >= 0;
}

// Título "espremido" (sem acento, só A-Z0-9): casa os títulos com letras espaçadas do SGA ("D A T A  D A ...").
const espremer = (v) => norm(v).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z0-9]/g, "");
function indexadorEspremido(cabecalho) {
  const idx = new Map();
  cabecalho.forEach((h, i) => { const k = espremer(h); if (k && !idx.has(k)) idx.set(k, i); });
  return (linha, ...nomes) => {
    for (const n of nomes) {
      const i = idx.get(espremer(n));
      if (i != null && linha[i] != null && String(linha[i]).trim() !== "") return linha[i];
    }
    return "";
  };
}
// Domingo de Páscoa (algoritmo de Gauss/Computus), em timestamp UTC à meia-noite.
function pascoaUtc(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(ano, mes - 1, dia);
}
// Feriados NACIONAIS (os que o NETWORKDAYS do relatório desconta): fixos + Sexta-feira Santa.
// Consciência Negra (20/11) virou nacional só a partir de 2024 (Lei 14.759/2024). Carnaval e
// Corpus Christi são ponto facultativo, não feriado nacional, então ficam de fora.
const _feriadosCache = new Map();
function feriadosNacionais(ano) {
  if (_feriadosCache.has(ano)) return _feriadosCache.get(ano);
  const d = (m, dia) => Date.UTC(ano, m - 1, dia);
  const lista = [d(1, 1), d(4, 21), d(5, 1), d(9, 7), d(10, 12), d(11, 2), d(11, 15), d(12, 25),
    pascoaUtc(ano) - 2 * 864e5];
  if (ano >= 2024) lista.push(d(11, 20));
  _feriadosCache.set(ano, lista);
  return lista;
}
// Quantos feriados nacionais caem em dia útil (seg–sex) dentro de [a, b] inclusive.
function feriadosUteisEntre(a, b) {
  let n = 0;
  for (let ano = new Date(a).getUTCFullYear(); ano <= new Date(b).getUTCFullYear(); ano++) {
    for (const f of feriadosNacionais(ano)) {
      if (f >= a && f <= b) { const dow = new Date(f).getUTCDay(); if (dow !== 0 && dow !== 6) n++; }
    }
  }
  return n;
}
// Dias úteis como o NETWORKDAYS do Google: seg a sex, contando o 1º e o último dia, descontando os
// feriados nacionais que caem no período; negativo se o início vier depois.
function diasUteis(inicioIso, fimIso) {
  if (!inicioIso || !fimIso) return "";
  const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  let a = utc(inicioIso), b = utc(fimIso), sinal = 1;
  if (a > b) { [a, b] = [b, a]; sinal = -1; }
  const dias = Math.round((b - a) / 864e5) + 1;
  let n = Math.floor(dias / 7) * 5;
  const semana = new Date(a).getUTCDay();
  for (let i = 0; i < dias % 7; i++) { const d = (semana + i) % 7; if (d !== 0 && d !== 6) n++; }
  n -= feriadosUteisEntre(a, b);
  return String(sinal * n);
}

/** Monta, a partir da INTEGRAÇÃO + SGA + TAREFAS, as linhas que a aba SIGA entregava ao painel ([cabeçalho, ...linhas]).
 *  opts.statusExtra (Set de STATUS SIGA normalizados): em vez dos ATIVOS (com tarefa aberta), devolve os
 *  INATIVOS (sem tarefa) cujo STATUS SIGA está no conjunto — usado para mostrar fechados (cancelado/arquivado)
 *  só nos gráficos de status. opts.excluirNumeros: protocolos SIGA a pular (os que já entram como ativos). */
export function linhasSigaDaIntegracao(integracao, sga, tarefas, opts = {}) {
  const modoExtra = opts.statusExtra instanceof Set;
  const excluir = opts.excluirNumeros instanceof Set ? opts.excluirNumeros : null;
  const cabI = (integracao && integracao[0]) || [];
  const gi = indexador(cabI);
  const opcional = {};
  for (const [campo, nomes] of Object.entries(OPCIONAIS_INTEGRACAO)) opcional[campo] = acharCol(cabI, nomes) >= 0 ? nomes : null;

  // SGA: 1ª linha por PROTOCOLO | TIPO EVENTO | NOME (o XLOOKUP da aba SIGA também pega a primeira)
  const gs = indexadorEspremido((sga && sga[0]) || []);
  const sgaPorChave = new Map();
  for (const linha of (sga || []).slice(1)) {
    const g = (...n) => gs(linha, ...n);
    const k = [g("PROTOCOLO"), g("TIPO EVENTO"), g("NOME TERCEIRO") || g("NOME ASSOCIADO")].map(norm).join("|");
    if (!sgaPorChave.has(k)) sgaPorChave.set(k, linha);
  }

  // TAREFAS: A = tarefa, B = SETOR, C = POR TAREFA (por posição, como o PROCV da aba SIGA)
  const daTarefa = new Map();
  for (const linha of (tarefas || []).slice(1)) {
    const t = norm(linha[0]);
    if (t && !daTarefa.has(t)) daTarefa.set(t, [trim(linha[1]), trim(linha[2])]);
  }

  const hoje = hojeIso();   // mesmo "hoje" do TODAY() da planilha, que está no fuso GMT
  const vistos = new Set();
  const linhas = [];
  for (const linha of (integracao || []).slice(1)) {
    const g = (...n) => trim(gi(linha, ...n));
    const numero = g("Numero", "Número", "PROTOCOLO SIGA");
    if (!numero || vistos.has(norm(numero))) continue;
    if (excluir && excluir.has(norm(numero))) continue;
    const tarefa = g(TAREFA_INTEGRACAO);
    const evento = opcional.evento ? g(...opcional.evento) : "";
    const veiculo = opcional.veiculo ? g(...opcional.veiculo) : "";
    const temAberto = !!(tarefa || evento || veiculo);
    if (modoExtra) {
      if (temAberto) continue;   // ativo entra pelo fluxo normal, não como extra
      const stSiga = norm(g("STATUS SIGA", "Situação Evento", "Situacao Evento"));
      if (!opts.statusExtra.has(stSiga)) continue;   // só os status alvo (cancelado/arquivado)
    } else if (!temAberto) {
      continue;   // sem processo aberto na aba SIGA
    }
    vistos.add(norm(numero));

    const protocoloSga = g("PROTOCOLO") || (g("Integração", "Integracao").match(/\d+/) || [""])[0];
    const cobertura = g("Cobertura");
    const nome = g("Proprietário", "Proprietario");
    const s = protocoloSga ? sgaPorChave.get([protocoloSga, cobertura, nome].map(norm).join("|")) : null;
    const gS = (...n) => (s ? trim(gs(s, ...n)) : "");

    const abertura = paraIso(g("Abertura", "Data abertura"));
    const comunicado = gS("DATA COMUNICADO EVENTO");
    const autorizado = gS("DATA DA AUTORIZACAO", "DATA AUTORIZACAO");
    const [setor, porTarefa] = !tarefa ? ["SEM TAREFA", "SEM TAREFA"]
      : (daTarefa.get(norm(tarefa)) || ["SETOR DESCONHECIDO", "SETOR DESCONHECIDO"]);
    linhas.push([
      numero, g("Abertura", "Data abertura"), cobertura, evento || g("Origem"), nome,
      // sem VEÍCULO SIGA: modelo do SGA só para o associado (no SGA o modelo é sempre o veículo do associado;
      // para terceiro ele seria o carro de outra pessoa, então fica em branco)
      veiculo || (norm(cobertura) === "ASSOCIADO" ? gS("MODELO VEICULO") : ""), g("Placa"), tarefa,
      g("Dias em atraso"), "", g("Oficina"), g("Entrada Oficina", "Data entrada oficina"),
      g("Data início reparo", "Data inicio reparo"),
      gS("ANALISTA RESPONSAVEL"), comunicado, diasUteis(paraIso(comunicado), hoje),
      autorizado, diasUteis(paraIso(autorizado), hoje),
      gS("PLACA TERCEIRO") || gS("PLACA"), gS("ASSOCIADO ESTADO"), gS("STATUS SGA", "SITUACAO EVENTO"),
      protocoloSga, g("STATUS SIGA", "Situação Evento", "Situacao Evento"),
      gS("MOTIVO NEGADO", "CLASSIFICACAO"), abertura ? `${abertura.slice(5, 7)}/${abertura.slice(0, 4)}` : "",
      setor, gS("NOME FANTASIA OFICINA", "NOME FANTASIA FORNECEDOR", "NOME FORNECEDOR", "OFICINAS"), gS("CNPJ"),
      gS("VISTORIADOR"), gS("VOLUNTARIO"), gS("COOPERATIVA"), gS("PARTICIPACAO"), gS("ASSOCIADO CIDADE"),
      gS("DATA EVENTO"), gS("CONSULTOR TECNICO", "CONTATO"), porTarefa, gS("CAMPO ADICIONAL EVENTO"),
    ]);
  }
  return [CAB_SIGA_INTEGRACAO, ...linhas];
}

const STATUS_APENAS_SGA = new Set(["EXCLUIR", "ONLINE", "NOTIFICADO"]);
// processo criado só pela aba SGA por causa de um status exclusivo (EXCLUIR/ONLINE/NOTIFICADO).
// O negado não se funde com ele: são cadastros distintos do mesmo envolvido (mostra as duas linhas).
const ehExclusivoSoSga = (p) => p._somenteSGA === true && STATUS_APENAS_SGA.has(norm(p.statusSga));
const chaveProcesso = (protocolo, cobertura, nome) => {
  const partes = [protocolo, cobertura, nome].map(norm);
  return partes.every(Boolean) ? partes.join("|") : "";
};

// Cada linha do SGA é um item (associado ou terceiro). Só incorpora os três
// status pedidos e nunca supõe status, tarefa ou protocolo SIGA inexistentes.
export function incorporarStatusSga(processos, tabela) {
  const get = indexador(tabela[0] || []);
  // "DATA DA AUTORIZACAO" vem com as letras espaçadas no cabeçalho do SGA; casa "espremendo"
  // o cabeçalho (só A-Z0-9), igual ao tratamento de "DATA DA ANALISE DO REGULADOR".
  const iAutorizacaoSga = (tabela[0] || []).findIndex((v) => norm(v).replace(/[^A-Z0-9]/g, "") === "DATADAAUTORIZACAO");
  const dataAutorizadoSga = (linha) => (iAutorizacaoSga >= 0 ? paraIso(linha[iAutorizacaoSga]) : "");
  const porChave = new Map();
  for (const p of processos) {
    const k = chaveProcesso(p.protocoloSga, p.cobertura, p.nome);
    if (k) (porChave.get(k) || porChave.set(k, []).get(k)).push(p);
  }
  for (const linha of tabela.slice(1)) {
    const g = (...nomes) => get(linha, ...nomes);
    const statusSga = norm(g("STATUS SGA", "SITUACAO EVENTO", "SITUAÇÃO EVENTO"));
    if (!STATUS_APENAS_SGA.has(statusSga)) continue;
    const protocoloSga = trim(g("PROTOCOLO"));
    const nome = trim(g("NOME TERCEIRO")) || trim(g("NOME ASSOCIADO"));
    const cobertura = tipoEvento(g("TIPO EVENTO"));
    const chave = chaveProcesso(protocoloSga, cobertura, nome);
    if (!chave) continue; // sem identificação suficiente não inventa vínculo
    const existentes = porChave.get(chave);
    if (existentes) {
      for (const p of existentes) {
        p.statusSga = statusSga;
        p._analistasSGA = true;
        const atual = sinais(p.statusSiga, statusSga);
        p._negado = atual.negado;
        p._concluido = atual.concluido;
        if (p.setor === "REGULADORES") p.statusRegulacao = atual.statusRegulacao;
      }
      continue;
    }
    const terceiro = !!trim(g("NOME TERCEIRO"));
    const placa = trim(terceiro ? g("PLACA TERCEIRO") : g("PLACA"));
    const dataComunicado = paraIso(g("DATA COMUNICADO EVENTO"));
    const p = {
      ...mapProcessoSiga(() => ""),
      setor: "SEM SETOR SIGA", protocoloSiga: "", protocoloSga, nome, cobertura,
      evento: norm(g("MOTIVO EVENTO")), statusSga, statusSiga: "", placaSiga: "", placaSga: placa,
      analista: trim(g("ANALISTA RESPONSAVEL", "ANALISTA RESPONSÁVEL")),
      cidade: trim(g("ASSOCIADO CIDADE")), uf: norm(g("ASSOCIADO ESTADO")),
      cooperativa: trim(g("COOPERATIVA")), participacao: paraNumero(g("PARTICIPAÇÃO", "PARTICIPACAO")),
      dataComunicado, competencia: dataComunicado ? dataComunicado.slice(0, 7) : "",
      dataAutorizado: dataAutorizadoSga(linha),
      dataEvento: paraIso(g("DATA EVENTO")), marca: norm(g("MARCA VEICULO")), modelo: norm(g("MODELO VEICULO")),
      veiculo: trim(g("MODELO VEICULO")), oficinaSga: trim(g("NOME FANTASIA OFICINA", "NOME FANTASIA FORNECEDOR", "NOME FORNECEDOR", "NOME FANTASIA")),
      campoAdicional: trim(g("CAMPO ADICIONAL EVENTO")), consultor: trim(g("VOLUNTARIO", "VOLUNTÁRIO")),
      consultorTecnico: trim(g("CONTATO")), classif: trim(g("MOTIVO NEGADO", "CLASSIFICACAO")),
      diasAberto: null, _somenteSGA: true, _analistasSGA: true,
    };
    processos.push(p);
    porChave.set(chave, [p]);
  }

  // --- Negados do SGA: traz cada ENVOLVIDO negado, vindo da base do SGA. ---
  // A aba SIGA (base do painel) só tem os eventos recentes do SIGA, onde negado é raro; a
  // negativa de verdade fica no SGA (coluna STATUS SGA = NEGADO). Conta POR ENVOLVIDO (igual aos
  // exclusivos): associado e terceiro do mesmo protocolo são processos SEPARADOS, cada um com o
  // seu próprio status — ex.: associado AUTORIZADO + terceiro NEGADO viram 2 processos, e o
  // negado do terceiro NÃO contamina o associado. O envolvido que já está na base é só marcado
  // como negado (não duplica); os demais entram como item só-SGA (origem "Somente SGA"), com o
  // setor atribuído pelo evento (vidros -> VIDROS; demais -> ANALISTAS): o negado é decidido na
  // análise e "some" do SIGA ao ser encerrado, então o painel precisa mostrá-lo no dashboard do
  // setor que o decidiu, puxando os dados do SGA.
  for (const linha of tabela.slice(1)) {
    const g = (...nomes) => get(linha, ...nomes);
    if (norm(g("STATUS SGA", "SITUACAO EVENTO", "SITUAÇÃO EVENTO")) !== "NEGADO") continue;
    const protocoloSga = trim(g("PROTOCOLO"));
    const terceiro = !!trim(g("NOME TERCEIRO"));
    const nome = terceiro ? trim(g("NOME TERCEIRO")) : trim(g("NOME ASSOCIADO"));
    const cobertura = tipoEvento(g("TIPO EVENTO"));   // tipo de evento (associado/terceiro/patrimonial)
    const chave = chaveProcesso(protocoloSga, cobertura, nome);
    if (!chave) continue;   // sem identificação suficiente não inventa vínculo
    const existentes = porChave.get(chave);
    // NEGADO e EXCLUIR/ONLINE/NOTIFICADO são cadastros DIFERENTES do mesmo envolvido: não se fundem.
    // Só marca negado num processo que NÃO é um exclusivo só-SGA (base/ativo); se a única coisa que
    // existe pra esse envolvido é um exclusivo, o negado entra como linha SEPARADA (mostra as duas).
    const paraMarcar = existentes ? existentes.filter((p) => !ehExclusivoSoSga(p)) : [];
    if (paraMarcar.length) {   // já está na base: marca esse envolvido como negado, não duplica
      const motivo = trim(g("MOTIVO NEGADO", "CLASSIFICACAO"));
      for (const p of paraMarcar) {
        p.statusSga = "NEGADO"; p._negado = true; p._concluido = false;
        if (!trim(p.classif) && motivo) p.classif = motivo;   // traz o motivo da negativa (col Z do SGA)
        if (p.setor === "REGULADORES") p.statusRegulacao = "Negado";
      }
      continue;
    }
    const dataComunicado = paraIso(g("DATA COMUNICADO EVENTO"));
    const eventoNeg = norm(g("MOTIVO EVENTO"));
    const p = {
      ...mapProcessoSiga(() => ""),
      setor: eventoNeg === "VIDROS" ? "VIDROS" : "ANALISTAS", protocoloSiga: "", protocoloSga,
      nome, cobertura,
      evento: eventoNeg, statusSga: "NEGADO", statusSiga: "",
      placaSiga: "", placaSga: trim(terceiro ? g("PLACA TERCEIRO") : g("PLACA")),
      analista: trim(g("ANALISTA RESPONSAVEL", "ANALISTA RESPONSÁVEL")),
      cidade: trim(g("ASSOCIADO CIDADE")), uf: norm(g("ASSOCIADO ESTADO")),
      cooperativa: trim(g("COOPERATIVA")), participacao: paraNumero(g("PARTICIPAÇÃO", "PARTICIPACAO")),
      dataComunicado, competencia: dataComunicado ? dataComunicado.slice(0, 7) : "",
      dataAutorizado: dataAutorizadoSga(linha),
      dataEvento: paraIso(g("DATA EVENTO")),
      marca: norm(g("MARCA VEICULO")), modelo: norm(g("MODELO VEICULO")), veiculo: trim(g("MODELO VEICULO")),
      oficinaSga: trim(g("NOME FANTASIA OFICINA", "NOME FANTASIA FORNECEDOR", "NOME FORNECEDOR", "NOME FANTASIA")),
      classif: trim(g("MOTIVO NEGADO", "CLASSIFICACAO")),
      cnpj: trim(g("CNPJ", "CPF/CNPJ")), consultor: trim(g("VOLUNTARIO", "VOLUNTÁRIO")),
      diasAberto: null, _somenteSGA: true, _negadoSga: true, _negado: true, _concluido: false,
    };
    processos.push(p);
    if (existentes) existentes.push(p); else porChave.set(chave, [p]);   // mantém o exclusivo ao lado do negado
  }
  return processos;
}

function mapProcessoRegulador(get) {
  const p = mapProcessoSiga(get);
  p.setor = "REGULADORES";
  p.responsavel = trim(get("REGULADOR SGA", "Responsável", "Regulador")) || p.responsavel;   // orçamentista
  p.reguladorAnalista = nomeValido(get("REGULADOR ANALISTA")) || nomeValido(get("ID EXTERNO"));
  p.statusRegulacao = sinais(p.statusSiga, p.statusSga).statusRegulacao;                      // derivado (Fase 1)
  return p;
}

// Aba OFICINAS: a equipe acrescenta blocos novos no fim sem apagar as linhas antigas, então a mesma oficina
// (mesmo CNPJ/CPF; sem documento, mesmo nome) pode aparecer mais de uma vez. Junta numa linha só: a mais
// nova (mais abaixo) sobrepõe a antiga campo a campo, e campo vazio (ou "0") na nova não apaga o que havia.
export function mesclarOficinas(lista) {
  const vazio = (v) => { const s = String(v ?? "").trim(); return !s || s === "0"; };
  const chaveDe = (o) => { const d = String(o.cnpj || "").replace(/\D/g, ""); return d ? "d:" + d : "n:" + norm(o.nome || o.fantasia); };
  const porChave = new Map();
  for (const o of lista) {
    const k = chaveDe(o), atual = porChave.get(k);
    if (!atual) { porChave.set(k, { ...o }); continue; }
    for (const [campo, v] of Object.entries(o)) if (!vazio(v)) atual[campo] = v;
    atual.oficina = atual.fantasia || atual.nome;
  }
  return [...porChave.values()];
}

/* ----------------------------------------------------------- carga completa */
// "Último registro" do topo: a data mais recente em que um registro entrou nas abas SGA (DATA COMUNICADO
// EVENTO) e INTEGRAÇÃO (Cadastro) — só essas duas. Datas depois de hoje são erro de digitação e ficam de fora.
export function ultimoRegistro(sga, integracao, hoje = hojeSaoPaulo()) {
  const maior = (tabela, nomes) => {
    const c = acharCol((tabela && tabela[0]) || [], nomes);
    let m = "";
    if (c >= 0) for (const l of tabela.slice(1)) { const d = paraIso(l[c]); if (d && d <= hoje && d > m) m = d; }
    return m;
  };
  const sgaIso = maior(sga, ["DATA COMUNICADO EVENTO"]);
  const integracaoIso = maior(integracao, ["Cadastro"]);
  const iso = sgaIso > integracaoIso ? sgaIso : integracaoIso;
  return { iso, br: iso ? isoParaBr(iso) : "Não informado", sga: isoParaBr(sgaIso), integracao: isoParaBr(integracaoIso) };
}

// "Última atualização" = quando a planilha foi modificada pela última vez (modifiedTime do Drive),
// não a célula _ATUALIZACAO_INTEGRADOR (que o integrador às vezes não regrava). Precisa de escopo
// Drive; se falhar (sem acesso/escopo), devolve "" e o chamador cai na célula do integrador.
async function modificadoEmDrive(saJson, sheetId) {
  try {
    const t = await obterToken(saJson, "https://www.googleapis.com/auth/drive.metadata.readonly");
    const url = `https://www.googleapis.com/drive/v3/files/${sheetId}?fields=modifiedTime&supportsAllDrives=true`;
    const j = await lerJson(url, { headers: { authorization: "Bearer " + t } });
    return j && j.modifiedTime ? j.modifiedTime : "";
  } catch (_) { return ""; }
}

// "Atualizado em" = última vez que os DADOS das abas SGA (A:AF) e INTEGRAÇÃO (A:S) mudaram — as colunas que o
// integrador grava. O Drive só sabe a modificação do arquivo inteiro (qualquer aba, qualquer pessoa), então o
// painel guarda uma impressão digital dessas duas abas na linha "SGA + INTEGRAÇÃO" da aba _ATUALIZACAO_INTEGRADOR
// (A = nome, B = hora, C = impressão). Quando a impressão muda, grava como hora a modificação do arquivo naquele
// momento (Drive), que é quando os dados foram gravados. Edições em outras abas não mexem nessa hora.
export const LINHA_CONTROLE = "SGA + INTEGRAÇÃO";
export function impressaoDados(sga, integracao) {
  const h = crypto.createHash("sha256");
  const parte = (tabela, n) => {
    for (const l of tabela || []) {
      const x = (l || []).slice(0, n).map((v) => String(v ?? ""));
      while (x.length && x[x.length - 1] === "") x.pop();   // a API corta células vazias do fim da linha
      h.update(JSON.stringify(x) + "\n");
    }
  };
  parte(sga, 32);          // SGA A:AF
  h.update("|INTEGRAÇÃO|\n");
  parte(integracao, 19);   // INTEGRAÇÃO A:S (T em diante são fórmulas que dependem de outras abas)
  return h.digest("hex").slice(0, 32);
}
// hora com o fuso de Brasília (sem horário de verão desde 2019), como a linha "SGA" da mesma aba
const isoBrasilia = (d) => new Date(d.valueOf() - 3 * 3600e3).toISOString().slice(0, 19) + "-03:00";
async function horaDadosSgaIntegracao({ saJson, sheetSinistro, atualizacao, sga, integracao, modificadoDrive }) {
  if (!(sga.length > 1 && integracao.length > 1)) return "";   // leitura incompleta (integrador gravando?): não mexe
  if (!atualizacao.length) return "";   // não deu para ler a aba: gravar agora cairia em cima da linha 1
  const imp = impressaoDados(sga, integracao);
  const i = atualizacao.findIndex((l) => norm(l && l[0]) === norm(LINHA_CONTROLE));
  const hora = i >= 0 ? trim(atualizacao[i][1]) : "", salva = i >= 0 ? trim(atualizacao[i][2]) : "";
  if (hora && salva === imp) return hora;                    // dados iguais: mantém a hora gravada
  // impressão nova. Hora já preenchida sem impressão (marcação inicial feita à mão) = só registra a impressão.
  const nova = hora && !salva ? hora : isoBrasilia(modificadoDrive ? new Date(modificadoDrive) : new Date());
  const linha = i >= 0 ? i + 1 : atualizacao.length + 1;
  try {
    const t = await obterToken(saJson, "https://www.googleapis.com/auth/spreadsheets");
    const rng = encodeURIComponent(`_ATUALIZACAO_INTEGRADOR!A${linha}:C${linha}`);
    const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetSinistro}/values/${rng}?valueInputOption=RAW`, {
      method: "PUT", headers: { authorization: "Bearer " + t, "content-type": "application/json" },
      body: JSON.stringify({ values: [[LINHA_CONTROLE, nova, imp]] }),
    });
    const j = await r.json();
    if (j && j.error) return "";
  } catch (_) { return ""; }
  return nova;
}

export async function carregarTudo(cfg) {
  const { saJson, sheetSinistro, sheetReguladores, sheetConsultores } = cfg;
  const token = await obterToken(saJson);

  // Aba que o Google recusou (não existe, por exemplo) segue vazia. Já a que não respondeu interrompe a carga: a tela
  // mantém os últimos dados, em vez de mostrar zeros como se fossem de verdade.
  const vazia = (e) => { if (e && e.semResposta) throw e; return []; };
  // Lê as abas necessárias EM PARALELO (corta a latência e evita timeout da função na Vercel).
  const [baseAna, baseVis, reg, ofiAba, sgaCompleta, atualizacao, consultores, integracao, tarefas, modificadoDrive, regularizadores] = await Promise.all([
    lerAba(token, sheetSinistro, "BASE REGULADOR ANALISTA").catch(vazia),
    lerAba(token, sheetSinistro, "BASE VISTORIA INICIAL").catch(vazia),
    sheetReguladores ? lerAba(token, sheetReguladores, "REGULADORES").catch(vazia) : Promise.resolve([]),
    lerAba(token, sheetSinistro, "OFICINAS").catch(vazia),
    lerAba(token, sheetSinistro, "SGA!A:AL"),
    lerAba(token, sheetSinistro, "_ATUALIZACAO_INTEGRADOR!A1:C20").catch(vazia),
    sheetConsultores ? lerAba(token, sheetConsultores, "CONSULTORES TEC.") : Promise.resolve([]),
    lerAba(token, sheetSinistro, "INTEGRAÇÃO!A:AF").catch(vazia),
    lerAba(token, sheetSinistro, "TAREFAS!A:C").catch(vazia),
    modificadoEmDrive(saJson, sheetSinistro),
    lerListaRegularizado(token, cfg).then((l) => l.nomes).catch(() => null),   // null = não deu para ler agora (a tela mantém a lista anterior)
  ]);

  // SGA A:AF = colunas que o Integrador grava (todo o painel usa só elas). AH:AL são colunas auxiliares da
  // planilha (NOME, PLACA, COMPETENCIA, STATUS SIGA, chave): lidas à parte, pelo título, só para o Sinistro.
  const sga = sgaCompleta.map((l) => (l || []).slice(0, 32));
  const iCompetenciaSga = acharCol(sgaCompleta[0] || [], ["COMPETENCIA", "COMPETÊNCIA"]);
  const iStatusSigaSga = acharCol(sgaCompleta[0] || [], ["STATUS SIGA"]);

  // Gerencial / analistas / consultores: base = aba INTEGRAÇÃO (processos com tarefa aberta no SIGA), com as
  // mesmas relações da aba SIGA (ver linhasSigaDaIntegracao). Se a INTEGRAÇÃO não tiver a coluna TAREFA SIGA
  // ou a aba TAREFAS não vier, lê a aba SIGA, como antes.
  const baseProcessos = integracaoTemTarefa(integracao) && tarefas.length > 1 ? "INTEGRAÇÃO" : "SIGA";
  const siga = baseProcessos === "INTEGRAÇÃO"
    ? linhasSigaDaIntegracao(integracao, sga, tarefas)
    : await lerAba(token, sheetSinistro, "SIGA");
  const getSiga = indexador(siga[0] || []);
  // orçamentista do regulador = coluna AM do SIGA (índice 38). Guardado por protocolo
  // para preencher os processos dos reguladores (col AM do SIGA ou col T do SGA).
  const orcSigaAM = new Map();
  const gerais = [];
  for (const linha of siga.slice(1)) {
    const p = mapProcessoSiga((...nomes) => getSiga(linha, ...nomes));
    if (!p.protocoloSiga) continue;
    gerais.push(p);
    const am = trim(getSiga(linha, "Regulador", "REGULADOR SGA"));
    if (am) orcSigaAM.set(norm(p.protocoloSiga), am);
  }

  // BASE REGULADOR ANALISTA (NUMERO -> REGULADOR ANALISTA): casa o analista por protocolo
  const baseAnalista = new Map(), analises = [];
  { const getB = indexador(baseAna[0] || []);
    for (const linha of baseAna.slice(1)) {
      const num = norm(getB(linha, "NUMERO", "ID EXTERNO", "PROTOCOLO"));
      const an = trim(getB(linha, "REGULADOR ANALISTA"));
      const data = paraIso(getB(linha, "DATA DA ANALISE", "DATA DA ANÁLISE"));
      if (num && an) baseAnalista.set(num, an);
      if (num && an && data) analises.push({ protocolo: num, pessoa: an, data });
    } }
  const analistaDe = (p) => baseAnalista.get(norm(p.protocoloSiga)) || "";

  // BASE VISTORIA INICIAL (NUMERO = PROTOCOLO SIGA): data da vistoria inicial, regulador, e quem regularizou a
  // pendência na regulação e quando
  const baseVistoria = new Map(), baseVistoriaPessoa = new Map(), baseRegularizado = new Map(), baseDataRegularizacao = new Map(), vistorias = [], regularizacoes = [];
  { const getV = indexador(baseVis[0] || []);
    for (const linha of baseVis.slice(1)) {
      const num = norm(getV(linha, ...COLS_VISTORIA.numero));
      if (!num) continue;
      const dt = paraIso(getV(linha, ...COLS_VISTORIA.data)), pessoa = trim(getV(linha, ...COLS_VISTORIA.pessoa));
      const regularizou = trim(getV(linha, ...COLS_VISTORIA.regularizado)), dtReg = paraIso(getV(linha, ...COLS_VISTORIA.dataRegularizacao));
      if (dt) baseVistoria.set(num, dt);
      if (pessoa) baseVistoriaPessoa.set(num, pessoa);
      if (regularizou) baseRegularizado.set(num, regularizou);
      if (dtReg) baseDataRegularizacao.set(num, dtReg);
      if (dt) vistorias.push({ protocolo: num, pessoa, data: dt });
      if (dtReg && regularizou) regularizacoes.push({ protocolo: num, pessoa: regularizou, data: dtReg });
    } }
  const vistoriaDe = (p) => baseVistoria.get(norm(p.protocoloSiga)) || "";

  // Reguladores: aba REGULADORES (tem REGULADOR ANALISTA e REGULADOR SGA)
  const getReg = indexador(reg[0] || []);
  // orçamentista do regulador = coluna T do SGA (índice 19), guardado por protocolo
  const orcSgaColT = new Map();
  const reguladores = reg.slice(1).map((linha) => {
    const p = mapProcessoRegulador((...nomes) => getReg(linha, ...nomes));
    const t = trim(getReg(linha, "REGULADOR SGA", "Regulador"));
    if (p.protocoloSiga && t) orcSgaColT.set(norm(p.protocoloSiga), t);
    return p;
  }).filter((p) => p.protocoloSiga);

  // protocolo SIGA -> processo da aba SIGA: traz "Regulador"/AM (= orçamentista),
  // Tarefa (etapa), datas e dias em atraso — campos que a aba REGULADORES pode não ter
  const sigaPorProtocolo = new Map(), sigaPorTarefa = new Map();
  for (const p of gerais) {
    const k = norm(p.protocoloSiga);
    if (k) { if (!sigaPorProtocolo.has(k)) sigaPorProtocolo.set(k, p); sigaPorTarefa.set(k + "|" + norm(p.tarefa), p); }
  }

  // base final: tudo do gerencial que NÃO é regulador + os reguladores
  const naoReg = gerais.filter((p) => p.setor !== "REGULADORES");
  const processos = naoReg.concat(reguladores.length ? reguladores : gerais.filter((p) => p.setor === "REGULADORES"));
  const LIXO = new Set(["", "#N/A", "N/A", "#REF!", "-", "NÃO INFORMADO", "NAO INFORMADO"]);
  const limpo = (v) => { const s = trim(v); return LIXO.has(s.toUpperCase()) ? "" : s; };
  for (const p of processos) {
    p._vistoriaAnalistas = vistoriaDosAnalistas(p);
    if (p._vistoriaAnalistas) {
      p.responsavel = limpo(orcSgaColT.get(norm(p.protocoloSiga)) || '') || limpo(p.regulador);
      p.dataRegulagem = vistoriaDe(p);
    }
    // regulador analista pela BASE (NUMERO -> analista): preenche sempre (resolve coluna duplicada/vazia)
    if (!p.reguladorAnalista) p.reguladorAnalista = analistaDe(p);
    if (p.setor === "REGULADORES") {
      const k = norm(p.protocoloSiga);
      const base = sigaPorTarefa.get(k + "|" + norm(p.tarefa)) || sigaPorProtocolo.get(k);
      p.setorAtual = base ? trim(base.setor) : "";   // setor atual do processo no SIGA (p/ o BI considerar só quem ainda está com os reguladores)
      // orçamentista do regulador: SÓ coluna T do SGA ou coluna AM do SIGA (fontes confirmadas
      // pelo usuário), ignorando "Não informado"/lixo. Sem fallback por cabeçalho (trazia nome
      // errado/de outro setor). Vazio nas duas => "" => cai em "Sem orçamentista".
      p.responsavel = limpo(orcSgaColT.get(norm(p.protocoloSiga)) || "")
                   || limpo(orcSigaAM.get(norm(p.protocoloSiga)) || "");
      if (base) {
        p.porTarefa = base.porTarefa;
        p.consultor = base.consultor;
        p.consultorTecnico = base.consultorTecnico;
        if (!p.cnpj) p.cnpj = base.cnpj;
        p.campoAdicional = base.campoAdicional;
        if (!trim(p.tarefa)) p.tarefa = base.tarefa;                            // tarefa (etapa) vem da aba SIGA
        if (!p.diasAtraso) p.diasAtraso = base.diasAtraso;                      // dias em atraso (coluna O)
        if (!trim(p.diasAtrasoSiga)) p.diasAtrasoSiga = base.diasAtrasoSiga;
        if (!trim(p.dataComunicado)) p.dataComunicado = base.dataComunicado;
        if (!trim(p.dataAutorizado)) p.dataAutorizado = base.dataAutorizado;
        if (!trim(p.diasUteisAutorizado)) p.diasUteisAutorizado = base.diasUteisAutorizado;
      }
      if (!p.dataRegulagem) p.dataRegulagem = vistoriaDe(p);
    }
  }
  // Reúne dados de cada item SGA pela chave composta, sem misturar associado e terceiro.
  const getSga = indexador(sga[0] || []), itensSga = new Map(), analisesSga = [], analisesOrc = [], hojeBr = hojeSaoPaulo(), terceirosPorProtocolo = new Map();
  const colDataAnalise = (sga[0] || []).findIndex((v) => norm(v).replace(/[^A-Z0-9]/g, '') === 'DATADAANALISEDOREGULADOR');
  const colDataAutoriz = (sga[0] || []).findIndex((v) => norm(v).replace(/[^A-Z0-9]/g, '') === 'DATADAAUTORIZACAO');
  for (const linha of sga.slice(1)) {
    const g = (...n) => getSga(linha, ...n);
    const k = chaveProcesso(g('PROTOCOLO'), g('TIPO EVENTO'), g('NOME TERCEIRO') || g('NOME ASSOCIADO'));
    if (k) { const a = itensSga.get(k) || []; a.push(linha); itensSga.set(k, a); }
    const pessoa = nomeValido(g('ID EXTERNO'));
    const data = colDataAnalise >= 0 ? paraIso(linha[colDataAnalise]) : '';
    const conta = k && data && norm(g('STATUS SGA', 'SITUACAO EVENTO', 'SITUAÇÃO EVENTO')) !== 'EXCLUIR';   // EXCLUIR não entra em nenhum número
    if (conta && pessoa) analisesSga.push({ protocolo: k, pessoa, data });
    // mesma data (coluna L), pelo regulador orçamentista = VISTORIADOR (coluna T); sem nome -> "Não informado" no card.
    // Data depois de hoje é erro de digitação no SGA e fica de fora.
    if (conta && data <= hojeBr) analisesOrc.push({ protocolo: k, pessoa: limpo(g('VISTORIADOR')), data });
    // nome do terceiro por protocolo (coluna NOME TERCEIRO do SGA) p/ busca e lista
    const protTerc = norm(g('PROTOCOLO')), nomeTerc = trim(g('NOME TERCEIRO'));
    if (protTerc && nomeTerc) { const s = terceirosPorProtocolo.get(protTerc) || new Set(); s.add(nomeTerc); terceirosPorProtocolo.set(protTerc, s); }
  }
  for (const p of processos) {
    // nome do terceiro = terceiros do protocolo, tirando o próprio nome do processo (associado)
    const terc = terceirosPorProtocolo.get(norm(p.protocoloSga));
    if (terc) p.nomeTerceiro = [...terc].filter((t) => norm(t) !== norm(p.nome)).join(" / ");
    const itens = itensSga.get(chaveProcesso(p.protocoloSga, p.cobertura, p.nome)) || [];
    if (itens.length !== 1) continue;
    const g = (...n) => getSga(itens[0], ...n);
    p.analista = trim(g('ANALISTA RESPONSAVEL', 'ANALISTA RESPONSÁVEL')) || p.analista;
    p.oficinaSga = trim(g('NOME FANTASIA OFICINA', 'NOME FANTASIA FORNECEDOR', 'NOME FORNECEDOR', 'NOME FANTASIA')) || p.oficinaSga;
    p.cnpj = trim(g('CNPJ', 'CPF/CNPJ')) || p.cnpj;
    if (colDataAutoriz >= 0) { const d = paraIso(itens[0][colDataAutoriz]); if (d) p.dataAutorizado = d; }  // data da autorização vem do SGA
  }
  incorporarStatusSga(processos, sga);

  // INTEGRAÇÃO ("SIGA + mais um pouco") é a fonte OFICIAL das colunas que ela carrega.
  // Casa com o processo pelo protocolo SIGA (col A "Numero"). O recorte de QUAIS processos
  // são ativos continua vindo da aba SIGA — a INTEGRAÇÃO não define isso, porque o status
  // "aberto" dela inclui muito histórico antigo nunca encerrado. Para cada processo ativo,
  // os campos abaixo passam a vir da INTEGRAÇÃO quando ela tem valor (se divergir do SIGA, a
  // INTEGRAÇÃO ganha); o statusSga e a divergência SIGA×SGA seguem iguais. Regulador (coluna
  // vazia na INTEGRAÇÃO) e "Dias em atraso" (usa "-" como sentinela) continuam vindo do SIGA.
  {
    const getInt = indexador(integracao[0] || []);
    const rowInteg = new Map();        // protocolo SIGA (col A "Numero") -> linha  (processos ativos)
    // p/ os só-SGA: protocolo SGA (col T "PROTOCOLO") + cobertura + Proprietário -> linha, a mesma chave do
    // Integrador (PROTOCOLO|NOME). Só protocolo + cobertura não basta: um protocolo pode ter 2+ terceiros, e a
    // 1ª linha seria de OUTRA pessoa (ex.: terceiro negado recebendo o status SIGA de outro terceiro).
    const rowIntegChave = new Map();
    const rowIntegTCob = new Map();    // protocolo + cobertura -> linha; null quando há mais de um envolvido
    for (const linha of integracao.slice(1)) {
      const prot = norm(getInt(linha, "Numero", "PROTOCOLO SIGA"));
      if (prot && !rowInteg.has(prot)) rowInteg.set(prot, linha);
      const protSga = norm(getInt(linha, "PROTOCOLO"));
      if (protSga) {
        const k = protSga + "|" + norm(tipoEvento(getInt(linha, "Cobertura")));
        const kNome = k + "|" + norm(getInt(linha, "Proprietário", "Proprietario"));
        if (!rowIntegChave.has(kNome)) rowIntegChave.set(kNome, linha);
        rowIntegTCob.set(k, rowIntegTCob.has(k) ? null : linha);
      }
    }
    // Preenche os campos que a INTEGRAÇÃO carrega. recomputaSinais só nos ATIVOS (lado SIGA):
    // nos só-SGA é só exibição — não recalcula negado/concluído (senão um exclusivo com STATUS
    // SIGA = NEGADO na INTEGRAÇÃO viraria negado, e a classificação só-SGA mudaria).
    const aplicarInteg = (p, linha, recomputaSinais) => {
      const pega = (...nomes) => trim(getInt(linha, ...nomes));
      if (!recomputaSinais) {
        // só-SGA (negado/exclusivo): o processo EXISTE na INTEGRAÇÃO (col A "Numero"), só não tem
        // tarefa aberta no SIGA. Mostra o protocolo SIGA e tira o rótulo "Somente SGA" (Origem passa
        // a indicar INTEGRAÇÃO). Não vira "ativo": _somenteSGA/flags continuam como estão.
        const numero = pega("Numero", "PROTOCOLO SIGA");
        if (numero) p.protocoloSiga = numero;
        p._naIntegracao = true;
      }
      const status = pega("STATUS SIGA", "Situação Evento", "SITUACAO EVENTO");
      if (status) {
        p.statusSiga = status;
        if (recomputaSinais) {
          const s = sinais(p.statusSiga, p.statusSga);
          p._negado = s.negado;
          p._concluido = s.concluido;
          if (p.setor === "REGULADORES") p.statusRegulacao = s.statusRegulacao;
        }
      }
      const cobertura = pega("Cobertura"); if (cobertura) p.cobertura = tipoEvento(cobertura);
      const placa = pega("Placa"); if (placa) p.placaSiga = placa;
      const oficina = pega("Oficina"); if (oficina) p.oficina = oficina;
      const abertura = paraIso(pega("Abertura")); if (abertura) { p.abertura = abertura; p.competencia = abertura.slice(0, 7); }
      const entradaOfi = paraIso(pega("Entrada Oficina")); if (entradaOfi) p.dataEntradaOficina = entradaOfi;
      const inicioReparo = paraIso(pega("Data início reparo", "Data inicio reparo")); if (inicioReparo) p.dataInicioReparo = inicioReparo;
    };
    for (const p of processos) {
      if (p.protocoloSiga) {                                 // ativo: casa pelo protocolo SIGA (col A)
        const linha = rowInteg.get(norm(p.protocoloSiga));
        if (linha) aplicarInteg(p, linha, true);
      } else if (p.protocoloSga) {                           // só-SGA (negado/exclusivo): col T + cobertura + nome
        const k = norm(p.protocoloSga) + "|" + norm(p.cobertura);
        const linha = rowIntegChave.get(k + "|" + norm(p.nome)) || rowIntegTCob.get(k);
        if (linha) aplicarInteg(p, linha, false);            // só exibição: não mexe nas flags
      }
    }
  }

  // Fechados "só para os gráficos de status": processos CANCELADO/ARQUIVADO sem tarefa aberta no SIGA
  // (ficam FORA da contagem operacional), montados da INTEGRAÇÃO + SGA. Vão num array SEPARADO
  // (statusExtra) que o cliente mescla apenas no gráfico "Por status (SGA)" e na matriz SIGA×SGA — nunca
  // nos indicadores, na lista ou na tabela por pessoa. Só com base INTEGRAÇÃO (a aba SIGA não lista inativos).
  // Exclui protocolos que já estão em `processos` (ativos e só-SGA negado/exclusivo) p/ não duplicar.
  const statusExtra = [];
  if (baseProcessos === "INTEGRAÇÃO") {
    const ALVO = new Set(["CANCELADO", "ARQUIVADO", "ARQUIVADO POR COTA"]);
    const jaNoPainel = new Set(processos.map((p) => norm(p.protocoloSiga)).filter(Boolean));
    const extraSiga = linhasSigaDaIntegracao(integracao, sga, tarefas, { statusExtra: ALVO, excluirNumeros: jaNoPainel });
    const getExtra = indexador(extraSiga[0] || []);
    for (const linha of extraSiga.slice(1)) {
      const p = mapProcessoSiga((...n) => getExtra(linha, ...n));
      if (!p.protocoloSiga) continue;
      p._soStatus = true;
      // membership nos dashboards de status (o cliente filtra statusExtra por _grupos)
      const grupos = ["sinistro"];
      if (trim(p.analista)) grupos.push("analistas");
      if (trim(p.consultorTecnico)) grupos.push("consultores");
      p._grupos = grupos;
      statusExtra.push(p);
    }
  }

  // Complementa oficina SIGA e marcos do reparo com a fonte mantida pelos consultores.
  // A chave usa protocolo + tarefa; placa desempata quando há mais de uma linha para a mesma tarefa.
  if (consultores.length > 1) {
    const getConsultor = indexador(consultores[0] || []);
    const semAcento = (v) => norm(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const porProtocoloConsultor = new Map();
    for (const linha of consultores.slice(1)) {
      const get = (...nomes) => getConsultor(linha, ...nomes);
      const protocolo = semAcento(get("PROTOCOLO SIGA"));
      if (!protocolo) continue;
      const registros = porProtocoloConsultor.get(protocolo) || [];
      registros.push({
        tarefa: semAcento(get("Tarefa", "TAREFA")),
        placa: semAcento(get("Placa", "PLACA")),
        oficina: trim(get("OFICINA SIGA", "OFICINA")),
        entrada: paraIso(get("DATA ENTRADA OFICINA")),
        inicio: paraIso(get("DATA INÍCIO REPARO", "DATA INICIO REPARO")),
        liberacao: paraIso(get("DATA LIBERAÇÃO", "DATA LIBERACAO")),
      });
      porProtocoloConsultor.set(protocolo, registros);
    }
    for (const p of processos) {
      const registros = porProtocoloConsultor.get(semAcento(p.protocoloSiga)) || [];
      if (!registros.length) continue;
      const tarefa = semAcento(p.tarefa), placa = semAcento(p.placaSiga);
      let candidatos = tarefa ? registros.filter((r) => r.tarefa === tarefa) : registros;
      if (placa) {
        const porPlaca = candidatos.filter((r) => r.placa === placa);
        if (porPlaca.length) candidatos = porPlaca;
      }
      if (candidatos.length !== 1) continue;
      const r = candidatos[0];
      if (r.oficina) p.oficina = r.oficina;
      p.dataEntradaOficina = r.entrada;
      p.dataInicioReparo = r.inicio;
      p.dataEntregaVeiculo = r.liberacao;
    }
  }
  const distintos = (arr, campo, filtro) => [...new Set(arr.filter(filtro || (() => true)).map((p) => limpo(p[campo])).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  // setores reais, por frequência (desc)
  const contSetor = new Map();
  for (const p of processos) { const s = trim(p.setor); if (s) contSetor.set(s, (contSetor.get(s) || 0) + 1); }
  const setoresReais = [...contSetor.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const ehAnalista = (p) => p.setor === "ANALISTAS" || p.setor === "VIDROS" || p._analistasSGA;
  // aba OFICINAS (cadastro) -> lista detalhada p/ a página de Oficinas. CNPJ = coluna E (índice 4).
  const getOfi = indexador(ofiAba[0] || []);
  const E_CNPJ = 4;
  // A aba recebe blocos novos no fim: a linha mais nova de uma oficina sobrepõe a antiga (mesclarOficinas).
  const oficinas = mesclarOficinas(ofiAba.slice(1).map((linha) => {
    const g = (...n) => getOfi(linha, ...n);
    const nome = limpo(g("Nome", "Razão social", "Razao social"));
    const fantasia = limpo(g("Nome fantasia", "Nome Fantasia", "Fantasia"));
    return {
      nome, fantasia, oficina: fantasia || nome,
      cnpj: cnpjFmt(trim(linha[E_CNPJ] == null ? "" : linha[E_CNPJ]) || g("Cpf/cnpj", "CPF/CNPJ", "CNPJ", "CPF")),
      telefone: limpo(g("Telefone", "Fone", "Celular")),
      email: limpo(g("E-mail contato", "Email contato", "E-mail", "Email")),
      cep: limpo(g("Cep", "CEP")),
      logradouro: limpo(g("Logradouro", "Endereço", "Endereco")),
      numero: limpo(g("Nº", "N°", "Numero", "Número")),
      complemento: limpo(g("Complemento")),
      bairro: limpo(g("Bairro")),
      cidade: limpo(g("Cidade")),
      uf: limpo(g("Estado", "UF")).toUpperCase().replace(/^0$/, ""),
      segmento: limpo(g("Segmento")),
      site: limpo(g("Site", "Website")),
      situacao: limpo(g("Situação", "Situacao", "Status")).toUpperCase(),
      consultor: limpo(g("Consultor Técnico", "Consultor Tecnico", "Consultor", "Contato")),
    };
  }).filter((o) => o.nome || o.fantasia || o.cnpj));

  const doc = (v) => trim(v).replace(/\D/g, "");
  const oficinasPorDoc = new Map();
  for (const o of oficinas) { const k = doc(o.cnpj); if (k) { const a = oficinasPorDoc.get(k) || []; a.push(o); oficinasPorDoc.set(k, a); } }
  const contados = new Set();
  for (const p of processos) {
    const candidatas = oficinasPorDoc.get(doc(p.cnpj)) || [];
    if (candidatas.length === 1) {
      p.consultorTecnico = candidatas[0].consultor;
      // Oficina SGA pelo cadastro (casando por CNPJ) quando o SGA não trouxe nome.
      // Marca _oficinaSgaCadastro: é a MESMA oficina do SIGA (mesmo CNPJ), só o nome
      // difere — então não conta como divergência de oficina no painel.
      if (!trim(p.oficinaSga) && candidatas[0].oficina) { p.oficinaSga = candidatas[0].oficina; p._oficinaSgaCadastro = true; }
      const chave = doc(p.cnpj) + '|' + (p.protocoloSiga || p.protocoloSga);
      // "Processos vinculados" da página Oficinas: EXCLUIR (status SGA) não conta
      if (norm(p.statusSga) !== "EXCLUIR" && !contados.has(chave)) { contados.add(chave); candidatas[0].quantidade = (candidatas[0].quantidade || 0) + 1; }
    } else if (doc(p.cnpj)) p.consultorTecnico = "";
  }
  marcarDuplicadosConsultores(processos);
  // Sinistro = 1 linha por envolvido. A aba REGULADORES guarda histórico: o processo que já passou para outro setor
  // (SALVADO, REGRESSO, ANALISTAS...) aparece no setor atual E na linha antiga dos reguladores. No Sinistro fica só
  // a do setor atual; o dashboard dos reguladores continua igual (ele já usa o setor atual, soSetorProprio).
  {
    const envolvido = (p) => (chaveProcesso(p.protocoloSga, p.cobertura, p.nome) ? [p.protocoloSiga, p.protocoloSga, p.cobertura, p.nome].map(norm).join("|") : "");
    const atuais = new Set(processos.filter((p) => p.setor !== "REGULADORES").map(envolvido).filter(Boolean));
    for (const p of processos) p._duplicadoSinistro = p.setor === "REGULADORES" && !p._duplicadoConsultores && atuais.has(envolvido(p));
  }

  // Competência (filtro e gráfico "Eventos por mês" do Sinistro) = coluna COMPETENCIA (AJ) da aba SGA, que é o mês
  // da DATA COMUNICADO EVENTO (MM/AAAA). Processo sem linha no SGA: mês da data de comunicado, se houver.
  const mesAj = (v) => { const m = trim(v).match(/^(\d{1,2})\/(\d{4})$/); return m ? `${m[2]}-${m[1].padStart(2, "0")}` : ""; };
  const competenciaDaLinha = (i) => (iCompetenciaSga >= 0 ? mesAj((sgaCompleta[i] || [])[iCompetenciaSga]) : "");
  const linhasSgaPorChave = new Map();   // chave do envolvido -> índices das linhas na aba SGA (na ordem da aba)
  for (let i = 1; i < sga.length; i++) {
    const g = (...n) => getSga(sga[i], ...n);
    const k = chaveProcesso(g("PROTOCOLO"), tipoEvento(g("TIPO EVENTO")), trim(g("NOME TERCEIRO")) || trim(g("NOME ASSOCIADO")));
    if (k) (linhasSgaPorChave.get(k) || linhasSgaPorChave.set(k, []).get(k)).push(i);
  }
  for (const p of processos) {
    const i = (linhasSgaPorChave.get(chaveProcesso(p.protocoloSga, p.cobertura, p.nome)) || [])[0];
    p.competencia = (i ? competenciaDaLinha(i) : "") || (p.dataComunicado ? p.dataComunicado.slice(0, 7) : "");
    if (!i) continue;
    // Campo em branco no processo: completa com a linha dele no SGA. A aba REGULADORES não traz DATA EVENTO nem
    // CIDADE, e os processos dos outros setores e os negados do SGA chegavam sem orçamentista e sem regulador analista.
    const g = (...n) => getSga(sga[i], ...n);
    if (!p.dataEvento) p.dataEvento = paraIso(g("DATA EVENTO"));
    if (!trim(p.cidade)) p.cidade = trim(g("ASSOCIADO CIDADE"));
    if (!trim(p.responsavel)) p.responsavel = limpo(g("VISTORIADOR"));
    if (!trim(p.reguladorAnalista)) p.reguladorAnalista = nomeValido(g("ID EXTERNO"));
  }

  // Visão Sinistro = a aba SGA inteira: 1 item por linha, como o relatório do SGA. As linhas que já são processo
  // do painel (ativo no SIGA, negado ou status exclusivo) ficam representadas por ele; as demais (finalizados,
  // cancelados, arquivados etc.) entram em historicoSga, que só o dashboard do Sinistro carrega (?historico=1).
  const historicoSga = [];
  {
    const representadas = new Map();   // chave -> quantas linhas do SGA os processos do painel já representam
    for (const p of processos) {
      if (p._duplicadoConsultores || p._duplicadoSinistro) continue;   // o Sinistro esconde essas cópias (1 linha por evento)
      const k = chaveProcesso(p.protocoloSga, p.cobertura, p.nome);
      if (k) representadas.set(k, (representadas.get(k) || 0) + 1);
    }
    // protocolo SIGA (INTEGRAÇÃO col A) do envolvido: PROTOCOLO SGA (col T) + cobertura + proprietário
    const getI = indexador(integracao[0] || []), numeroPorChave = new Map();
    for (const linha of integracao.slice(1)) {
      const k = chaveProcesso(getI(linha, "PROTOCOLO"), tipoEvento(getI(linha, "Cobertura")), getI(linha, "Proprietário", "Proprietario"));
      const numero = trim(getI(linha, "Numero", "Número", "PROTOCOLO SIGA"));
      if (k && numero && !numeroPorChave.has(k)) numeroPorChave.set(k, numero);
    }
    for (let i = 1; i < sga.length; i++) {
      const linha = sga[i];
      if (!(linha || []).some((v) => trim(v))) continue;   // linha em branco no meio da aba
      const g = (...n) => trim(getSga(linha, ...n));
      const terceiro = !!g("NOME TERCEIRO");
      const nome = terceiro ? g("NOME TERCEIRO") : g("NOME ASSOCIADO");
      const protocoloSga = g("PROTOCOLO"), cobertura = tipoEvento(g("TIPO EVENTO"));
      const k = chaveProcesso(protocoloSga, cobertura, nome);
      if (k && representadas.get(k) > 0) { representadas.set(k, representadas.get(k) - 1); continue; }
      const statusSga = norm(g("STATUS SGA", "SITUACAO EVENTO", "SITUAÇÃO EVENTO"));
      const stSiga = iStatusSigaSga >= 0 ? norm((sgaCompleta[i] || [])[iStatusSigaSga]) : "";
      const statusSiga = LIXO.has(stSiga) ? "" : stSiga;
      const { negado, concluido } = sinais(statusSiga, statusSga);
      const dataComunicado = paraIso(g("DATA COMUNICADO EVENTO"));
      const numero = (k && numeroPorChave.get(k)) || "";
      // consultor técnico = cadastro OFICINAS pelo CNPJ da oficina (mesma regra dos processos); sem cadastro único, o do SGA
      const cnpj = g("CNPJ", "CPF/CNPJ"), cadastro = oficinasPorDoc.get(doc(cnpj)) || [];
      historicoSga.push({
        ...mapProcessoSiga(() => ""),
        setor: "SEM SETOR SIGA", protocoloSiga: numero, protocoloSga, nome, cobertura,
        evento: norm(g("MOTIVO EVENTO")), statusSga, statusSiga,
        placaSga: terceiro ? g("PLACA TERCEIRO") : g("PLACA"),
        analista: g("ANALISTA RESPONSAVEL", "ANALISTA RESPONSÁVEL"),
        cidade: g("ASSOCIADO CIDADE"), uf: norm(g("ASSOCIADO ESTADO")),
        cooperativa: g("COOPERATIVA"), participacao: paraNumero(g("PARTICIPAÇÃO", "PARTICIPACAO")),
        dataComunicado, competencia: competenciaDaLinha(i) || (dataComunicado ? dataComunicado.slice(0, 7) : ""),
        dataAutorizado: colDataAutoriz >= 0 ? paraIso(linha[colDataAutoriz]) : "",
        dataEvento: paraIso(g("DATA EVENTO")),
        marca: norm(g("MARCA VEICULO")), modelo: norm(g("MODELO VEICULO")), veiculo: g("MODELO VEICULO"),
        oficinaSga: g("NOME FANTASIA OFICINA", "NOME FANTASIA FORNECEDOR", "NOME FORNECEDOR", "NOME FANTASIA"),
        cnpj, regulador: g("VISTORIADOR"),
        voluntario: g("VOLUNTARIO", "VOLUNTÁRIO"), consultor: g("VOLUNTARIO", "VOLUNTÁRIO"),
        consultorTecnico: cadastro.length === 1 ? cadastro[0].consultor : g("CONSULTOR TECNICO", "CONTATO"),
        classif: g("MOTIVO NEGADO", "CLASSIFICACAO"),
        responsavel: limpo(g("VISTORIADOR")),   // regulador orçamentista = coluna T do SGA (como nos processos dos reguladores)
        campoAdicional: g("CAMPO ADICIONAL EVENTO"), reguladorAnalista: nomeValido(g("ID EXTERNO")),
        diasAberto: null, _somenteSGA: true, _historico: true, _naIntegracao: !!numero, _negado: negado, _concluido: concluido,
      });
    }
  }
  // Vistoria inicial e "Regularizado por" aparecem em qualquer processo que esteja na base, mesmo depois que ele muda
  // de tarefa ou de setor (em branco, alguém poderia preencher por cima do que já está na planilha).
  for (const p of processos) {
    if (!p.dataRegulagem) p.dataRegulagem = vistoriaDe(p);
    p.regularizadoPor = baseRegularizado.get(norm(p.protocoloSiga)) || "";
    p.dataRegularizacao = baseDataRegularizacao.get(norm(p.protocoloSiga)) || "";
  }
  // A coluna REGULADOR ANALISTA da base acompanha o "Reg. orçamentista" do painel: se estiver diferente ou em branco,
  // vale o painel e a planilha é corrigida. Sem nome no painel (ou com mais de um), a planilha fica como está.
  const orcamentistaDe = new Map();
  for (const grupo of [processos.filter((p) => p.setor === "REGULADORES" || p._vistoriaAnalistas), processos, historicoSga]) {
    const nomes = new Map();
    for (const p of grupo) {
      const k = norm(p.protocoloSiga), nome = nomeValido(p.responsavel);
      if (!k || !nome || orcamentistaDe.has(k)) continue;
      if (!nomes.has(k)) nomes.set(k, new Map());
      nomes.get(k).set(norm(nome), nome);
    }
    for (const [k, n] of nomes) orcamentistaDe.set(k, n.size === 1 ? [...n.values()][0] : "");
  }
  for (const v of vistorias) v.pessoa = orcamentistaDe.get(v.protocolo) || v.pessoa;
  for (const p of processos) { const k = norm(p.protocoloSiga); if (baseVistoria.has(k) || baseVistoriaPessoa.has(k)) p.responsavelVistoria = orcamentistaDe.get(k) || baseVistoriaPessoa.get(k) || ""; }
  if (reg.length > 1 && sga.length > 1) {   // leitura incompleta (integrador gravando?): não mexe
    await corrigirReguladores(cfg, baseVis, orcamentistaDe).catch((e) => console.error("BASE VISTORIA INICIAL, coluna do regulador:", e && e.message));
  }
  const listas = {
    analistas: distintos(processos, "analista", (p) => ehAnalista(p) && !p._analistasSGA),
    reguladores: distintos(processos, "responsavel", (p) => p.setor === "REGULADORES"),
    reguladoresAnalistas: distintos(processos, "reguladorAnalista", (p) => p.setor === "REGULADORES"),
    consultores: distintos(processos, "consultorTecnico", (p) => !p._duplicadoConsultores && (p.porTarefa === "CONSULTORES" || (!p.porTarefa && p.setor === "CONSULTORES")) && p.evento !== "VIDROS"),
    marcas: distintos(processos, "marca"),
    eventos: distintos(processos, "evento"),
    cooperativas: distintos(processos, "cooperativa"),
    situacoes: [], concluido: "Concluído",
    statusReg: ["Em regulação", "Regularizado", "Negado"],
    regularizadores,
    oficinas,
    setores: setoresReais.length ? setoresReais : ["ANALISTAS", "VIDROS", "REGULADORES", "CONSULTORES"],
  };
  // "Atualizado em" = última mudança nos dados de SGA e INTEGRAÇÃO (ver horaDadosSgaIntegracao). Se não deu para
  // saber (leitura incompleta, sem permissão de escrita), cai na modificação da planilha (Drive) e, por último,
  // na célula ATUALIZADO_EM da linha "SGA" de _ATUALIZACAO_INTEGRADOR.
  const horaDados = await horaDadosSgaIntegracao({ saJson, sheetSinistro, atualizacao, sga, integracao, modificadoDrive });
  const linhaSga = atualizacao.find((l) => norm(l && l[0]) === "SGA");
  const registrado = trim(horaDados) || trim(modificadoDrive) || trim(linhaSga && linhaSga[1]);
  const dataRegistro = registrado ? new Date(registrado) : null;
  const gerado = dataRegistro && !Number.isNaN(dataRegistro.valueOf())
    ? { iso: dataRegistro.toISOString(), br: dataRegistro.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }) }
    : { iso: '', br: 'Não informado' };
  return { processos, listas, gerado, ultimoRegistro: ultimoRegistro(sga, integracao),
    analises: analisesSga.length ? analisesSga : analises, analisesOrc, vistorias, regularizacoes, baseProcessos, statusExtra, historicoSga };
}

/** Histórico do Sinistro em colunas: { campos, linhas, padrao } (cada linha = valores na ordem de campos).
 *  padrao = os demais campos de um processo, vazios — o cliente remonta cada item com ele. */
export const CAMPOS_HISTORICO = ["setor", "protocoloSiga", "protocoloSga", "nome", "cobertura", "evento", "statusSga", "statusSiga",
  "placaSga", "analista", "cidade", "uf", "cooperativa", "participacao", "dataComunicado", "competencia", "dataAutorizado",
  "dataEvento", "marca", "modelo", "veiculo", "oficinaSga", "cnpj", "regulador", "voluntario", "consultor", "consultorTecnico",
  "classif", "campoAdicional", "reguladorAnalista", "responsavel", "_naIntegracao", "_negado", "_concluido"];
export function historicoEmColunas(itens) {
  const padrao = { ...mapProcessoSiga(() => ""), diasAberto: null, _somenteSGA: true, _historico: true };
  for (const c of CAMPOS_HISTORICO) delete padrao[c];
  return { campos: CAMPOS_HISTORICO, padrao, linhas: (itens || []).map((p) => CAMPOS_HISTORICO.map((c) => (p[c] == null ? "" : p[c]))) };
}

/* ----------------------------------------------------------- gravação na BASE VISTORIA INICIAL */
const ABA_VISTORIA = "BASE VISTORIA INICIAL";
const COLS_VISTORIA = {   // títulos aceitos em cada coluna (o primeiro é o usado quando a coluna precisa ser criada)
  numero: ["NUMERO", "PROTOCOLO SIGA", "PROTOCOLO"],
  pessoa: ["REGULADOR ANALISTA", "REGULADOR", "RESPONSAVEL"],
  data: ["DATA DA ANALISE", "DATA DA REGULAGEM", "DATA"],
  regularizado: ["REGULARIZADO POR"],
  dataRegularizacao: ["DATA DA REGULARIZAÇÃO", "DATA DA REGULARIZACAO"],
};
const celulaVistoria = (col, linha) => `'${ABA_VISTORIA}'!${colLetra(col)}${linha}`;
const ESCOPO_ESCRITA = "https://www.googleapis.com/auth/spreadsheets";

/** Grava `nomes` (protocolo -> regulador) na coluna REGULADOR ANALISTA, só nas linhas diferentes. Relê a aba logo antes
 *  de gravar, porque alguém pode ter reordenado as linhas desde a primeira leitura. */
async function corrigirReguladores({ saJson, sheetSinistro }, lida, nomes) {
  const diferentes = (tabela) => {
    const header = tabela[0] || [], colNum = acharCol(header, COLS_VISTORIA.numero), col = acharCol(header, COLS_VISTORIA.pessoa);
    if (colNum < 0 || col < 0) return [];
    return tabela.flatMap((l, i) => { const nome = i && l ? nomes.get(norm(l[colNum])) : ""; return nome && norm(l[col]) !== norm(nome) ? [{ range: celulaVistoria(col, i + 1), values: [[nome]] }] : []; });
  };
  if (!diferentes(lida).length) return;
  const token = await obterToken(saJson, ESCOPO_ESCRITA);
  const data = diferentes(await lerAba(token, sheetSinistro, ABA_VISTORIA));
  if (!data.length) return;
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetSinistro}/values:batchUpdate`, {
    method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ valueInputOption: "RAW", data }),
  });
  const j = await r.json(); if (j.error) throw new Error(j.error.message);
}

// writes = [{ protocolo (SIGA), dataIso, responsavel, regularizadoPor, dataRegularizacao }]: só os campos que vierem são
// gravados, casando por NUMERO = PROTOCOLO SIGA. Atualiza a linha ou cria uma nova.
export async function salvarVistoria(cfg, writes, opts = {}) {
  const { saJson, sheetSinistro } = cfg;
  if (!Array.isArray(writes) || !writes.length) return { ok: true, atualizados: 0, criados: 0 };
  // dry-run usa escopo de leitura (não grava); real usa escopo de escrita
  const token = await obterToken(saJson, opts.dryRun ? undefined : ESCOPO_ESCRITA);
  const tabela = await lerAba(token, sheetSinistro, ABA_VISTORIA);
  const header = tabela[0] && tabela[0].length ? tabela[0] : ["NUMERO", "REGULADOR ANALISTA", "DATA DA ANALISE"];
  const colNum = acharCol(header, COLS_VISTORIA.numero), colData = acharCol(header, COLS_VISTORIA.data), colResponsavel = acharCol(header, COLS_VISTORIA.pessoa);
  if (colNum < 0 || colData < 0 || colResponsavel < 0) throw new Error('A base de vistoria não tem as colunas de número, data e responsável esperadas.');
  const linhaDe = new Map();
  for (let i = 1; i < tabela.length; i++) { const n = norm((tabela[i] || [])[colNum]); if (n && !linhaDe.has(n)) linhaDe.set(n, i + 1); }
  const dataColLetra = colLetra(colData);

  const updates = [], novos = [];
  // colunas da regularização: na primeira gravação, o título entra na primeira coluna livre da aba
  let largura = Math.max(header.length, ...tabela.map((l) => (l || []).length));
  const colunaOuNova = (titulos, campo) => {
    let c = acharCol(header, titulos);
    if (c < 0 && writes.some((w) => w[campo] != null)) { c = largura++; updates.push({ range: celulaVistoria(c, 1), values: [[titulos[0]]] }); }
    return c;
  };
  const colRegularizado = colunaOuNova(COLS_VISTORIA.regularizado, "regularizadoPor"), colDataReg = colunaOuNova(COLS_VISTORIA.dataRegularizacao, "dataRegularizacao");
  for (const w of writes) {
    const prot = trim(w.protocolo); if (!prot) continue;
    const valores = [[colData, w.dataIso, isoParaBr], [colResponsavel, w.responsavel, trim], [colRegularizado, w.regularizadoPor, trim], [colDataReg, w.dataRegularizacao, isoParaBr]]
      .filter(([, v]) => v != null).map(([c, v, formato]) => [c, formato(v)]);
    const row = linhaDe.get(norm(prot));
    if (row) for (const [c, v] of valores) updates.push({ range: celulaVistoria(c, row), values: [[v]] });
    else {
      const nova = new Array(largura).fill(""); nova[colNum] = prot;
      for (const [c, v] of valores) nova[c] = v;
      novos.push(nova);
    }
  }
  if (opts.dryRun) {
    return { ok: true, dryRun: true, colNum, colData, dataColLetra, totalLinhas: tabela.length - 1,
             updates: updates.map((u) => u.range + " = " + u.values[0][0]), criariaLinhas: novos.length, novos: novos.map((n) => n.join("|")) };
  }
  if (updates.length) {
    const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetSinistro}/values:batchUpdate`, {
      method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
      body: JSON.stringify({ valueInputOption: "USER_ENTERED", data: updates }),
    });
    const j = await r.json(); if (j.error) throw new Error("gravação (update): " + j.error.message);
  }
  if (novos.length) {
    const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetSinistro}/values/${encodeURIComponent(ABA_VISTORIA)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
      method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
      body: JSON.stringify({ values: novos }),
    });
    const j = await r.json(); if (j.error) throw new Error("gravação (append): " + j.error.message);
  }
  return { ok: true, atualizados: updates.length, criados: novos.length };
}

/* ----------------------------------------------------------- lista de nomes do "Regularizado por" */
// Fica na aba LISTA REGULARIZADO POR do gerencial (coluna A), criada na primeira gravação. Enquanto ela não
// existe, valem os nomes do HISTÓRICO REGULARIZAÇÕES (planilha dos reguladores) dos últimos 3 meses.
export const ABA_LISTA_REGULARIZADO = "LISTA REGULARIZADO POR";
const listaDeNomes = (nomes) => [...new Set(nomes.map(norm).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
/** Nome aceito na lista, em maiúsculas; "" se não servir (começa por letra, então nunca vira fórmula na planilha). */
export const nomeDeLista = (v) => { const s = norm(v); return /^\p{L}[\p{L}\p{M}\p{N} .'’()-]{1,79}$/u.test(s) ? s : ""; };

async function lerListaRegularizado(token, { sheetSinistro, sheetReguladores }) {
  try {
    const linhas = await lerAba(token, sheetSinistro, ABA_LISTA_REGULARIZADO);
    return { existe: true, linhas: linhas.length, nomes: listaDeNomes(linhas.slice(1).map((l) => l && l[0])) };
  } catch (e) {
    if (!/Unable to parse range/i.test(String(e && e.message))) throw e;   // só segue quando a aba ainda não existe
  }
  const historico = sheetReguladores ? await lerAba(token, sheetReguladores, "HISTÓRICO REGULARIZAÇÕES") : [];
  const get = indexador(historico[0] || []), desde = new Date(hojeSaoPaulo() + "T12:00:00Z");
  desde.setUTCMonth(desde.getUTCMonth() - 3);
  const corte = desde.toISOString().slice(0, 10);
  const nomes = historico.slice(1).filter((l) => paraIso(get(l, "DATA DA REGULARIZAÇÃO")) >= corte).map((l) => nomeDeLista(get(l, "REGULARIZADO POR")));
  return { existe: false, linhas: 0, nomes: listaDeNomes(nomes) };
}

/** Aplica { adicionar, excluir, renomear: [{ de, para }] } sobre a lista que está na planilha agora (assim duas pessoas
 *  editando ao mesmo tempo não apagam a mudança uma da outra) e devolve a lista final. Sem mudanças, só garante a aba. */
export async function salvarListaRegularizado(cfg, { adicionar = [], excluir = [], renomear = [] } = {}) {
  const token = await obterToken(cfg.saJson, "https://www.googleapis.com/auth/spreadsheets");
  const atual = await lerListaRegularizado(token, cfg);
  const fora = new Set(excluir.map(norm)), troca = new Map(renomear.map((r) => [norm(r.de), nomeDeLista(r.para)]));
  const nomes = listaDeNomes([...atual.nomes.filter((n) => !fora.has(n)).map((n) => troca.get(n) || n), ...adicionar.map(nomeDeLista)]);
  if (atual.existe && nomes.join("\n") === atual.nomes.join("\n")) return nomes;
  const api = `https://sheets.googleapis.com/v4/spreadsheets/${cfg.sheetSinistro}`;
  const enviar = async (url, method, corpo) => (await fetch(url, { method, headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: JSON.stringify(corpo) })).json();
  if (!atual.existe) {
    const j = await enviar(`${api}:batchUpdate`, "POST", { requests: [{ addSheet: { properties: { title: ABA_LISTA_REGULARIZADO } } }] });
    if (j.error && !/already exists/i.test(j.error.message)) throw new Error("criação da lista: " + j.error.message);
  }
  // grava a coluna inteira de uma vez; as linhas que sobraram da lista anterior ficam em branco
  const valores = [["REGULARIZADO POR"], ...nomes.map((n) => [n])];
  while (valores.length < atual.linhas) valores.push([""]);
  const j = await enviar(`${api}/values/${encodeURIComponent(`'${ABA_LISTA_REGULARIZADO}'!A1:A${valores.length}`)}?valueInputOption=RAW`, "PUT", { values: valores });
  if (j.error) throw new Error("gravação da lista: " + j.error.message);
  return nomes;
}

/* ----------------------------------------------------------- transcrições (aba oculta TRANSCRICOES) */
// Substitui o Supabase. Mesmas colunas da tabela antiga; metadados guardados como JSON em texto.
const ABA_TRANSCRICOES = "TRANSCRICOES";
const CAMPOS_TRANSCRICAO = ["id", "criado_em", "usuario", "nome_arquivo", "referencia", "metadados", "texto"];
const LIMITE_CELULA = 49000; // o Sheets aceita até 50.000 caracteres por célula

function linhaParaTranscricao(r) {
  const o = Object.fromEntries(CAMPOS_TRANSCRICAO.map((c, j) => [c, r[j] == null ? "" : String(r[j])]));
  let metadados = {};
  try { metadados = JSON.parse(o.metadados || "{}") || {}; } catch { metadados = {}; }
  return { id: Number(o.id), criado_em: o.criado_em, usuario: o.usuario, nome_arquivo: o.nome_arquivo, referencia: o.referencia, metadados, texto: o.texto };
}

export async function lerTranscricoes(cfg) {
  const token = await obterToken(cfg.saJson, "https://www.googleapis.com/auth/spreadsheets.readonly");
  const valores = await lerAba(token, cfg.sheetSinistro, ABA_TRANSCRICOES);
  return valores.slice(1).filter((r) => r.some((v) => v !== "")).map(linhaParaTranscricao);
}

export async function salvarTranscricao(cfg, registro) {
  if (registro.texto.length > LIMITE_CELULA) throw new Error("Transcrição longa demais para salvar na planilha.");
  const token = await obterToken(cfg.saJson, "https://www.googleapis.com/auth/spreadsheets");
  // id sequencial = maior id existente + 1 (sem coluna de auto-incremento na planilha)
  const ids = (await lerAba(token, cfg.sheetSinistro, ABA_TRANSCRICOES)).slice(1).map((r) => Number(r[0])).filter(Number.isFinite);
  const id = (ids.length ? Math.max(...ids) : 0) + 1;
  const linha = [id, new Date().toISOString(), registro.usuario, registro.nome_arquivo, registro.referencia, JSON.stringify(registro.metadados || {}), registro.texto];
  // RAW: o texto transcrito nunca é interpretado como fórmula
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${cfg.sheetSinistro}/values/${encodeURIComponent(ABA_TRANSCRICOES)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ values: [linha] }),
  });
  const j = await r.json(); if (j.error) throw new Error("gravação da transcrição: " + j.error.message);
  return linhaParaTranscricao(linha);
}

// Edição (PATCH): só o dono ou administrador altera a linha. `montar(metadadosAtuais)` devolve
// { referencia, texto, metadados }. Devolve null se o registro não existe ou não é do usuário.
export async function atualizarTranscricao(cfg, id, usuario, admin, montar) {
  const token = await obterToken(cfg.saJson, "https://www.googleapis.com/auth/spreadsheets");
  const valores = await lerAba(token, cfg.sheetSinistro, ABA_TRANSCRICOES);
  const idx = valores.findIndex((r, i) => i > 0 && Number(r[0]) === Number(id));
  if (idx < 0) return null;
  const atual = linhaParaTranscricao(valores[idx]);
  if (!admin && atual.usuario !== usuario) return null;
  const { referencia, texto, metadados } = montar(atual.metadados);
  if (texto.length > LIMITE_CELULA) throw new Error("Transcrição longa demais para salvar na planilha.");
  const linha = idx + 1; // lerAba começa na linha 1 da planilha; idx é a posição no array
  const faixa = `${ABA_TRANSCRICOES}!E${linha}:G${linha}`; // colunas referencia, metadados, texto
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${cfg.sheetSinistro}/values/${encodeURIComponent(faixa)}?valueInputOption=RAW`, {
    method: "PUT", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ values: [[referencia, JSON.stringify(metadados), texto]] }),
  });
  const j = await r.json(); if (j.error) throw new Error("atualização da transcrição: " + j.error.message);
  return { ...atual, referencia, texto, metadados };
}

export const _internos = { paraIso, isoParaBr, paraNumero, sinais, indexador, acharCol, colLetra, mapProcessoSiga };

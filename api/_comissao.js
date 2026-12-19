/* ------------------------------------------------------------------------- *
 * _comissao.js — comissão dos analistas e dos reguladores (não é rota; usado por api/comissao.js).
 *
 * Analistas (base: aba SGA do gerencial, uma linha = um evento):
 *   - mês = DATA COMUNICADO EVENTO; pessoa = ANALISTA RESPONSAVEL; situação = STATUS SGA;
 *   - arquivado, cancelado e EXCLUIR não contam ("ARQUIVADO CONSIDERAR" e "CANCELADO CONSIDERAR" contam);
 *   - tem direito quem completa 3 meses de casa até o último dia do mês;
 *   - os eventos de quem não tem direito são divididos igualmente entre quem tem direito e teve evento no mês.
 * Reguladores: só as vistorias digitadas no painel.
 *
 * O que é digitado fica em duas abas do gerencial, criadas na primeira gravação. O integrador do computador
 * não mexe nelas, então a atualização da base não apaga nada.
 * ------------------------------------------------------------------------- */
import { obterToken, lerAba, nomeDeLista, hojeSaoPaulo, _internos } from "./_core.js";
const { indexador, paraIso, isoParaBr } = _internos;

export const VALORES = { evento: 5, vistoriaAnalistas: 5, vistoriaReguladores: 30 };   // em reais
export const MESES_DE_CASA = 3;
const MESES_NA_TELA = 13;
export const ABA_ADMISSAO = "COMISSÃO ADMISSÃO", ABA_VISTORIAS = "COMISSÃO VISTORIAS";
const TITULOS = {
  [ABA_ADMISSAO]: ["ANALISTA", "DATA DE ADMISSÃO", "ATUALIZADO EM", "ATUALIZADO POR"],
  [ABA_VISTORIAS]: ["MÊS", "FUNÇÃO", "NOME", "VISTORIAS", "ATUALIZADO EM", "ATUALIZADO POR"],
};
const FUNCAO = { analistas: "ANALISTA", reguladores: "REGULADOR" };

const norm = (v) => String(v ?? "").trim().toUpperCase().replace(/\s+/g, " ");
const semNome = (v) => !v || v === "NÃO INFORMADO" || v === "NAO INFORMADO";
const centavos = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
const porNome = (a, b) => a.localeCompare(b, "pt-BR");

/** "2026-11" + n meses. */
export function somarMeses(mes, n) {
  const t = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
/** Dia em que a pessoa completa os 3 meses (31/08 -> 30/11). */
export function completaEm(admissao) {
  const mes = somarMeses(admissao.slice(0, 7), MESES_DE_CASA);
  const ultimo = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
  return `${mes}-${String(Math.min(Number(admissao.slice(8, 10)), ultimo)).padStart(2, "0")}`;
}
/** Arquivado, cancelado e EXCLUIR ficam fora; os "... CONSIDERAR" contam. */
export function contaNaComissao(statusSga) {
  const s = norm(statusSga);
  return s !== "EXCLUIR" && (!/^(ARQUIVAD|CANCELAD)/.test(s) || / CONSIDERAR$/.test(s));
}

/* ----------------------------------------------------------- cálculo */
/** Comissão dos analistas num mês. eventos, vistorias: Map nome -> quantidade; admissoes: Map nome -> "aaaa-mm-dd".
 *  direito: "sim", "nao" ou "pendente" (sem data de admissão: não calcula nem divide os eventos dela). */
export function calcularAnalistas(mes, eventos, vistorias, admissoes) {
  const nomes = [...new Set([...eventos.keys(), ...vistorias.keys()])].sort(porNome);
  const linhas = nomes.map((nome) => {
    const admissao = admissoes.get(nome) || "", completa = admissao ? completaEm(admissao) : "";
    return { nome, admissao, completa, direito: !admissao ? "pendente" : completa.slice(0, 7) <= mes ? "sim" : "nao",
      eventos: eventos.get(nome) || 0, vistorias: vistorias.get(nome) ?? null };
  });
  const aDividir = linhas.reduce((s, l) => s + (l.direito === "nao" ? l.eventos : 0), 0);
  const recebem = linhas.filter((l) => l.direito === "sim" && l.eventos > 0).length;
  const parte = recebem ? centavos((aDividir * VALORES.evento) / recebem) : 0;
  for (const l of linhas) {
    const sim = l.direito === "sim";
    l.valorEventos = sim ? l.eventos * VALORES.evento : 0;
    l.divisao = sim && l.eventos > 0 ? parte : 0;
    l.valorVistorias = sim ? (l.vistorias || 0) * VALORES.vistoriaAnalistas : 0;
    l.total = centavos(l.valorEventos + l.divisao + l.valorVistorias);
  }
  return { linhas, aDividir, recebem, pendentes: linhas.filter((l) => l.direito === "pendente").map((l) => l.nome) };
}
/** Comissão dos reguladores num mês: vistorias digitadas x valor. */
export function calcularReguladores(vistorias) {
  const linhas = [...vistorias.keys()].sort(porNome).map((nome) => ({ nome, vistorias: vistorias.get(nome), total: vistorias.get(nome) * VALORES.vistoriaReguladores }));
  return { linhas };
}

/* ----------------------------------------------------------- leitura */
async function lerSeExistir(token, sheet, aba) {
  try { return await lerAba(token, sheet, aba); }
  catch (e) { if (/Unable to parse range/i.test(String(e && e.message))) return null; throw e; }   // a aba só nasce na primeira gravação
}
// "11/2026" (como o painel grava), "2026-11" ou uma data qualquer do mês -> "2026-11"
function lerMes(v) {
  const s = String(v ?? "").trim(), m = s.match(/^(\d{1,2})\/(\d{4})$/);
  return m ? `${m[2]}-${m[1].padStart(2, "0")}` : /^\d{4}-\d{2}$/.test(s) ? s : paraIso(s).slice(0, 7);
}
// Linha repetida (duas pessoas incluindo o mesmo nome ao mesmo tempo): vale a última.
export function lerAdmissoes(linhas) {
  const get = indexador((linhas && linhas[0]) || []), m = new Map();
  for (const l of (linhas || []).slice(1)) { const nome = norm(get(l, "ANALISTA")); if (nome) m.set(nome, paraIso(get(l, "DATA DE ADMISSÃO"))); }
  for (const [k, v] of m) if (!v) m.delete(k);
  return m;
}
export function lerVistorias(linhas, tipo) {   // Map mês -> Map nome -> quantidade
  const get = indexador((linhas && linhas[0]) || []), m = new Map();
  for (const l of (linhas || []).slice(1)) {
    const mes = lerMes(get(l, "MÊS")), nome = norm(get(l, "NOME")), q = String(get(l, "VISTORIAS")).trim();
    if (!mes || !nome || norm(get(l, "FUNÇÃO")) !== FUNCAO[tipo]) continue;
    if (!m.has(mes)) m.set(mes, new Map());
    if (/^\d+$/.test(q)) m.get(mes).set(nome, Number(q)); else m.get(mes).delete(nome);
  }
  return m;
}
/** Linhas da aba SGA que contam, a partir do primeiro mês da tela. */
export function eventosDoSga(sga, desde) {
  const get = indexador(sga[0] || []), saida = [];
  for (const l of sga.slice(1)) {
    const data = paraIso(get(l, "DATA COMUNICADO EVENTO")), status = norm(get(l, "STATUS SGA"));
    if (!data || data.slice(0, 7) < desde || !contaNaComissao(status)) continue;
    const terceiro = String(get(l, "NOME TERCEIRO")).trim(), pessoa = norm(get(l, "ANALISTA RESPONSAVEL")), vistoriador = norm(get(l, "VISTORIADOR"));
    saida.push({ analista: semNome(pessoa) ? "" : pessoa, status, data, protocolo: String(get(l, "PROTOCOLO")).trim(), nome: terceiro || String(get(l, "NOME ASSOCIADO")).trim(),
      placa: String(terceiro ? get(l, "PLACA TERCEIRO") : get(l, "PLACA")).trim(), tipo: norm(get(l, "TIPO EVENTO")), evento: norm(get(l, "MOTIVO EVENTO")),
      vistoriador: semNome(vistoriador) ? "" : vistoriador });
  }
  return saida;
}

const TTL = 30_000;   // a aba SGA é grande: 30s de cache, como em /api/dados. O que é digitado é sempre lido na hora.
let cacheSga = { t: 0, linhas: null };
async function lerSga(token, sheet) {
  if (!cacheSga.linhas || Date.now() - cacheSga.t > TTL) cacheSga = { t: Date.now(), linhas: await lerAba(token, sheet, "SGA!A:AL") };
  return cacheSga.linhas;
}

/** Tudo o que a tela de comissão de `tipo` ("analistas" ou "reguladores") precisa. */
export async function carregarComissao({ saJson, sheetSinistro }, tipo, token) {
  token = token || await obterToken(saJson);
  const ehAnalista = tipo === "analistas";
  const [sga, abaVistorias, abaAdmissao] = await Promise.all([lerSga(token, sheetSinistro), lerSeExistir(token, sheetSinistro, ABA_VISTORIAS),
    ehAnalista ? lerSeExistir(token, sheetSinistro, ABA_ADMISSAO) : null]);
  const atual = hojeSaoPaulo().slice(0, 7), meses = Array.from({ length: MESES_NA_TELA }, (_, i) => somarMeses(atual, -i));
  // dois meses a mais para trás: a lista do mês mais antigo também olha 3 meses
  const eventos = eventosDoSga(sga, somarMeses(atual, 1 - MESES_NA_TELA - 2)), vistorias = lerVistorias(abaVistorias, tipo), admissoes = lerAdmissoes(abaAdmissao);
  const campo = ehAnalista ? "analista" : "vistoriador", porMes = new Map();   // mês -> Map nome -> eventos
  for (const e of eventos) {
    const mes = e.data.slice(0, 7);
    if (!porMes.has(mes)) porMes.set(mes, new Map());
    if (e[campo]) porMes.get(mes).set(e[campo], (porMes.get(mes).get(e[campo]) || 0) + 1);
  }
  const vazio = new Map(), comissao = {}, equipe = {};
  for (const mes of meses) {
    const digitadas = vistorias.get(mes) || vazio;
    comissao[mes] = ehAnalista ? calcularAnalistas(mes, porMes.get(mes) || vazio, digitadas, admissoes) : calcularReguladores(digitadas);
    // quem aparece na base (ou nas vistorias digitadas) nos 3 meses que terminam neste
    const tres = [somarMeses(mes, -2), somarMeses(mes, -1), mes], nomes = new Set();
    for (const m of tres) for (const n of [...(porMes.get(m) || vazio).keys(), ...(vistorias.get(m) || vazio).keys()]) nomes.add(n);
    equipe[mes] = [...nomes].sort(porNome).map((nome) => (ehAnalista
      ? { nome, eventos: tres.map((m) => (porMes.get(m) || vazio).get(nome) || 0), admissao: admissoes.get(nome) || "", completa: admissoes.get(nome) ? completaEm(admissoes.get(nome)) : "" }
      : { nome }));
  }
  const saida = { tipo, valores: VALORES, mesAtual: atual, meses, comissao, equipe };
  if (ehAnalista) {
    saida.admissoes = Object.fromEntries([...admissoes].map(([nome, admissao]) => [nome, { admissao, completa: completaEm(admissao) }]));
    const campos = ["analista", "status", "data", "protocolo", "nome", "placa", "tipo", "evento"], desde = meses[meses.length - 1];
    saida.eventos = { campos, linhas: eventos.filter((e) => e.data.slice(0, 7) >= desde).map((e) => campos.map((c) => e[c])) };
  }
  return saida;
}

/* ----------------------------------------------------------- gravação */
// Troca a linha que casa com `mesma` ou inclui uma nova no fim. Relê a aba antes, para não desfazer o que outra pessoa gravou.
async function gravarLinha({ sheetSinistro }, token, aba, mesma, valores) {
  const api = `https://sheets.googleapis.com/v4/spreadsheets/${sheetSinistro}`, ate = String.fromCharCode(64 + valores.length);
  const enviar = async (url, method, corpo) => {
    const j = await (await fetch(url, { method, headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: JSON.stringify(corpo) })).json();
    if (j.error) throw new Error(`gravação na aba ${aba}: ${j.error.message}`);
  };
  const trocar = (n, linha) => enviar(`${api}/values/${encodeURIComponent(`'${aba}'!A${n}:${ate}${n}`)}?valueInputOption=RAW`, "PUT", { values: [linha] });
  const linhas = await lerSeExistir(token, sheetSinistro, aba);
  if (!linhas) {
    try { await enviar(`${api}:batchUpdate`, "POST", { requests: [{ addSheet: { properties: { title: aba, gridProperties: { frozenRowCount: 1 } } } }] }); }
    catch (e) { if (!/already exists|já existe/i.test(String(e && e.message))) throw e; }
  }
  if (!linhas || !linhas.length) await trocar(1, TITULOS[aba]);
  const i = (linhas || []).findLastIndex((l, k) => k > 0 && mesma(l || []));
  if (i > 0) return trocar(i + 1, valores);
  return enviar(`${api}/values/${encodeURIComponent(aba)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, "POST", { values: [valores] });
}
const agoraBr = () => new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).replace(",", "");

// "2026-02-30" não existe, mas o Date.parse aceita e joga para março: confere a volta
const diaExiste = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso)) && new Date(iso).toISOString().slice(0, 10) === iso;
/** Confere o que veio da tela. Devolve { erro } ou { admissao } / { vistorias } prontos para gravar. */
export function conferirGravacao(corpo, tipo) {
  const pedido = (tipo === "analistas" && corpo && corpo.admissao) || (corpo && corpo.vistorias);
  if (!pedido) return { erro: "Nada para gravar." };
  const nome = nomeDeLista(pedido.nome);
  if (!nome) return { erro: "Nome inválido: comece com uma letra e use de 2 a 80 caracteres." };
  if (pedido === corpo.admissao) {
    const data = String(pedido.data || "").trim();
    if (data && (!diaExiste(data) || data < "1980-01-01" || data > hojeSaoPaulo()))
      return { erro: "Data de admissão inválida. Use uma data até hoje e confira o ano." };
    return { admissao: { nome, data } };
  }
  const mes = String(pedido.mes || ""), atual = hojeSaoPaulo().slice(0, 7), q = String(pedido.quantidade ?? "").trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) || mes > atual || mes <= somarMeses(atual, -MESES_NA_TELA)) return { erro: "Mês inválido." };
  if (q && !/^\d{1,4}$/.test(q)) return { erro: "Quantidade inválida. Use só números." };
  return { vistorias: { mes, nome, quantidade: q === "" ? "" : Number(q) } };
}
/** Grava a data de admissão ou a quantidade de vistorias e devolve a tela recalculada. */
export async function salvarComissao(cfg, tipo, { admissao, vistorias }, usuario) {
  const token = await obterToken(cfg.saJson, "https://www.googleapis.com/auth/spreadsheets"), quem = norm(usuario).replace(/^[^\p{L}\p{N}]+/u, "");
  if (admissao) await gravarLinha(cfg, token, ABA_ADMISSAO, (l) => norm(l[0]) === admissao.nome, [admissao.nome, isoParaBr(admissao.data), agoraBr(), quem]);
  else await gravarLinha(cfg, token, ABA_VISTORIAS, (l) => lerMes(l[0]) === vistorias.mes && norm(l[1]) === FUNCAO[tipo] && norm(l[2]) === vistorias.nome,
    [`${vistorias.mes.slice(5, 7)}/${vistorias.mes.slice(0, 4)}`, FUNCAO[tipo], vistorias.nome, vistorias.quantidade, agoraBr(), quem]);
  return carregarComissao(cfg, tipo, token);
}

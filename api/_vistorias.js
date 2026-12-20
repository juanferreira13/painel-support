/* ------------------------------------------------------------------------- *
 * _vistorias.js — vistorias presenciais da planilha ANALISTAS (SHEET_VISTORIAS). Não é rota.
 *
 * Há uma aba por mês ("VISTORIA PRESENCIAL OUTUBRO"...); a do mês corrente não traz o mês no nome. Como nos
 * quadros da própria planilha, conta a linha cuja DATA REALIZADA é do mês da aba.
 * Só as colunas A:I são lidas: os quadros ao lado repetem os títulos ANALISTA e REGULADOR.
 * ------------------------------------------------------------------------- */
import { lerJson, _internos } from "./_core.js";
const { indexador, paraIso } = _internos;

const NOMES_MESES = ["JANEIRO", "FEVEREIRO", "MARCO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
const semAcento = (v) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase().replace(/\s+/g, " ");
export const ehAbaDeVistoria = (titulo) => /VISTORIA/.test(semAcento(titulo)) && !/^COPIA/.test(semAcento(titulo));
const mesDoTitulo = (titulo) => NOMES_MESES.findIndex((m) => semAcento(titulo).includes(m)) + 1;   // 0 = sem mês no nome
function maisFrequente(valores) {
  const n = new Map();
  for (const v of valores) if (v) n.set(v, (n.get(v) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
}
function lerLinhas(linhas) {
  const get = indexador(linhas[0] || []), texto = (l, c) => String(get(l, c)).trim();
  return linhas.slice(1).map((l) => ({ data: paraIso(get(l, "DATA REALIZADA")), tipo: semAcento(l[0]),   // o título da 1ª coluna muda de aba para aba
    nome: texto(l, "NOME"), placa: texto(l, "PLACA"), analista: semAcento(get(l, "ANALISTA")), regulador: semAcento(get(l, "REGULADOR")), obs: texto(l, "OBS") }))
    .filter((v) => v.nome || v.placa);
}
/** abas: [{ titulo, linhas }] -> Map "aaaa-mm" -> { aba, linhas, semData, foraDoMes }. */
export function organizarVistorias(abas) {
  const meses = new Map(), semMes = [];
  const guardar = (mes, titulo, lidas, principal) => {
    const linhas = lidas.filter((v) => v.data.slice(0, 7) === mes);
    if (!linhas.length || (meses.get(mes)?.linhas.length || 0) >= linhas.length) return;   // duas abas do mesmo mês: vale a mais completa
    meses.set(mes, { aba: titulo.trim(), linhas, semData: principal ? lidas.filter((v) => !v.data) : [], foraDoMes: principal ? lidas.filter((v) => v.data && v.data.slice(0, 7) !== mes) : [] });
  };
  for (const { titulo, linhas } of abas) {
    const lidas = lerLinhas(linhas), n = String(mesDoTitulo(titulo)).padStart(2, "0");
    if (n === "00") { semMes.push({ titulo, lidas }); continue; }
    const ano = maisFrequente(lidas.filter((v) => v.data.slice(5, 7) === n).map((v) => v.data.slice(0, 4)));
    if (ano) guardar(`${ano}-${n}`, titulo, lidas, true);
  }
  // a aba sem mês no nome vale para os meses que ainda não têm aba própria
  const comAba = new Set(meses.keys());
  for (const { titulo, lidas } of semMes) {
    const datas = lidas.map((v) => v.data.slice(0, 7)), principal = maisFrequente(datas);
    for (const mes of new Set(datas)) if (mes && !comAba.has(mes)) guardar(mes, titulo, lidas, mes === principal);
  }
  return meses;
}
/** "MILENA" -> "LILLYAN MILENA DIAS LOPES": a planilha usa o primeiro nome. Só troca se um único nome da base tiver
 *  todas as palavras; em caso de dúvida olha os `preferidos` (quem trabalhou no período) e, se continuar, não troca. */
export function nomeCompleto(curto, nomes, preferidos = new Set()) {
  const partes = semAcento(curto).split(" ");
  let achados = [...new Set(nomes)].filter((n) => { const p = semAcento(n).split(" "); return partes.every((x) => p.includes(x)); });
  if (achados.length > 1) achados = achados.filter((n) => preferidos.has(n));
  return achados.length === 1 ? achados[0] : semAcento(curto);
}
/** Lê as abas de vistoria da planilha (só leitura). */
export async function lerPlanilhaVistorias(token, sheet) {
  const api = `https://sheets.googleapis.com/v4/spreadsheets/${sheet}`;
  const pedir = async (url) => {
    const j = await lerJson(url, { headers: { authorization: "Bearer " + token } }, { reforco: 4000, limite: 9000 });   // são duas leituras seguidas
    if (j.error) throw new Error("planilha de vistorias: " + j.error.message);
    return j;
  };
  const titulos = (await pedir(`${api}?fields=sheets.properties.title`)).sheets.map((s) => s.properties.title).filter(ehAbaDeVistoria);
  if (!titulos.length) throw new Error("planilha de vistorias: nenhuma aba de vistoria encontrada");
  const faixas = titulos.map((t) => "ranges=" + encodeURIComponent(`'${t.replace(/'/g, "''")}'!A:I`)).join("&");
  const j = await pedir(`${api}/values:batchGet?${faixas}&valueRenderOption=FORMATTED_VALUE`);
  return organizarVistorias(titulos.map((titulo, i) => ({ titulo, linhas: j.valueRanges[i].values || [] })));
}

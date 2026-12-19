/* ------------------------------------------------------------------------- *
 * /api/comissao — dashboards "Comissão Analistas" e "Comissão Reguladores".
 *
 * GET  ?tipo=analistas|reguladores  -> meses, cálculo da comissão, equipe e (analistas) os eventos que contam
 * POST ?tipo=...  { admissao: { nome, data } }                (só analistas; data ISO, vazia apaga)
 *                 { vistorias: { mes, nome, quantidade } }    (vazia apaga)
 *   Só a coordenação (papel gerencial) grava. Devolve o mesmo que o GET, já recalculado.
 *
 * Cada papel só recebe a comissão da própria função (ver PERMISSOES em _auth.js).
 * ------------------------------------------------------------------------- */
import { carregarComissao, conferirGravacao, salvarComissao } from "./_comissao.js";
import { autenticarReq } from "./_auth.js";

export const maxDuration = 30;

function json(res, status, obj) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "private, no-store, max-age=0");
  res.end(JSON.stringify(obj));
}
async function lerCorpo(req) {
  if (req.body) return typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  const partes = [];
  for await (const c of req) partes.push(c);
  return JSON.parse(Buffer.concat(partes).toString("utf8") || "{}");
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") return json(res, 405, { erro: "Método não permitido." });
  const auth = await autenticarReq(req, process.env);
  if (!auth) return json(res, 401, { erro: "Autenticação necessária." });
  const tipo = new URL(req.url || "/", "http://x").searchParams.get("tipo");
  if (tipo !== "analistas" && tipo !== "reguladores") return json(res, 400, { erro: "Informe o tipo: analistas ou reguladores." });
  if (!auth.permitidos.includes("comissao-" + tipo)) return json(res, 403, { erro: "Sem acesso a esta comissão." });
  const { GOOGLE_SERVICE_ACCOUNT_JSON: saJson, SHEET_SINISTRO: sheetSinistro } = process.env;
  if (!saJson || !sheetSinistro) return json(res, 501, { configurado: false, erro: "GOOGLE_SERVICE_ACCOUNT_JSON / SHEET_SINISTRO ausentes." });
  const cfg = { saJson, sheetSinistro }, podeEditar = auth.papel === "gerencial";
  if (req.method === "GET") {
    try {
      const saida = await carregarComissao(cfg, tipo);
      if (!podeEditar) delete saida.admissoes;   // a lista completa só serve para editar
      return json(res, 200, { ...saida, podeEditar });
    }
    catch (e) { return json(res, 502, { erro: "Falha ao ler o Google Sheets: " + (e && e.message || e) }); }
  }
  if (!podeEditar) return json(res, 403, { erro: "Só a coordenação pode alterar a comissão." });
  if (!String(req.headers?.["content-type"] || "").toLowerCase().startsWith("application/json")) return json(res, 415, { erro: "Envie JSON." });
  try { if (req.headers?.origin && new URL(req.headers.origin).host !== req.headers.host) return json(res, 403, { erro: "Origem não autorizada." }); }
  catch { return json(res, 403, { erro: "Origem não autorizada." }); }
  let corpo;
  try { corpo = await lerCorpo(req); } catch (_) { return json(res, 400, { erro: "JSON inválido." }); }
  const pedido = conferirGravacao(corpo, tipo);
  if (pedido.erro) return json(res, 400, { erro: pedido.erro });
  try { return json(res, 200, { ...(await salvarComissao(cfg, tipo, pedido, auth.user)), podeEditar }); }
  catch (e) { return json(res, 502, { erro: "Falha ao gravar no Google Sheets: " + (e && e.message || e) }); }
}

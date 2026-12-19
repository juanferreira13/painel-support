/* ------------------------------------------------------------------------- *
 * /api/salvar — grava no Sheets o que os reguladores preenchem no painel.
 *
 * POST { registros: [{ protocolo, campo, valor }] }
 * Campos: "dataRegulagem" (data da vistoria inicial, ISO aaaa-mm-dd), "responsavelVistoria" (o Reg.
 * orçamentista do painel), "regularizadoPor" (um nome da lista, sempre com "dataRegularizacao"; vazio limpa
 * os dois). Escreve na aba BASE VISTORIA INICIAL do gerencial, casando por PROTOCOLO SIGA — o integrador
 * propaga a data da vistoria para a aba VISTORIA INICIAL.
 *
 * POST { lista: { adicionar: [nome], excluir: [nome], renomear: [{ de, para }] } }
 * Muda a lista de nomes do "Regularizado por" (aba LISTA REGULARIZADO POR) e devolve { lista }.
 * Protegido pela senha do site (middleware).
 * ------------------------------------------------------------------------- */
import { salvarVistoria, salvarListaRegularizado, nomeDeLista, hojeSaoPaulo } from "./_core.js";
import { autenticarReq } from "./_auth.js";

function json(res, status, obj) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(obj));
}

async function lerCorpo(req) {
  if (req.body) return typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const txt = Buffer.concat(chunks).toString("utf8").trim();
  return txt ? JSON.parse(txt) : {};
}

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { erro: "use POST" });
  const auth = await autenticarReq(req, process.env);
  if (!auth) return json(res, 401, { erro: "Autenticação necessária." });
  if (!auth.permitidos.includes('reguladores')) return json(res, 403, { erro: "Sem acesso à vistoria." });
  if (!String(req.headers?.['content-type'] || '').toLowerCase().startsWith('application/json')) return json(res, 415, { erro: 'Envie JSON.' });
  try { if (req.headers?.origin && new URL(req.headers.origin).host !== req.headers.host) return json(res, 403, { erro: 'Origem não autorizada.' }); }
  catch { return json(res, 403, { erro: 'Origem não autorizada.' }); }
  const saJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const sheetSinistro = process.env.SHEET_SINISTRO;
  if (!saJson || !sheetSinistro) return json(res, 501, { configurado: false, erro: "GOOGLE_SERVICE_ACCOUNT_JSON / SHEET_SINISTRO ausentes." });

  let corpo;
  try { corpo = await lerCorpo(req); } catch (_) { return json(res, 400, { erro: "JSON inválido" }); }
  const cfg = { saJson, sheetSinistro, sheetReguladores: process.env.SHEET_REGULADORES || "" };
  if (corpo && corpo.lista) {
    const de = (k) => (Array.isArray(corpo.lista[k]) ? corpo.lista[k].slice(0, 200) : []);
    const adicionar = de("adicionar"), excluir = de("excluir"), renomear = de("renomear").filter((r) => r && r.de);
    if ([...adicionar, ...renomear.map((r) => r.para)].some((n) => !nomeDeLista(n))) return json(res, 400, { erro: "Nome inválido: comece com uma letra e use de 2 a 80 caracteres." });
    try { return json(res, 200, { ok: true, lista: await salvarListaRegularizado(cfg, { adicionar, excluir, renomear }) }); }
    catch (e) { return json(res, 502, { erro: "Falha ao gravar a lista no Sheets: " + (e && e.message || e) }); }
  }
  const registros = Array.isArray(corpo && corpo.registros) ? corpo.registros : [];

  // ano de 2020 a 2099: "0002" é o ano pela metade, e o SIGA não tem processo antes de 2020
  const dataValida = (v) => /^20[2-9]\d-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
  // Último valor de cada campo por protocolo vence.
  const porProt = new Map();
  for (const r of registros) {
    if (!r || !['dataRegulagem', 'responsavelVistoria', 'regularizadoPor', 'dataRegularizacao'].includes(r.campo)) continue;
    const prot = String(r.protocolo || "").trim();
    if (prot) {
      const item = porProt.get(prot) || { protocolo: prot };
      if (r.campo === 'dataRegulagem') {
        const valor = String(r.valor || '').trim();
        if (valor && !dataValida(valor)) return json(res, 400, { erro: 'Data de vistoria inválida. Confira o ano.' });
        item.dataIso = valor;
      } else if (r.campo === 'dataRegularizacao') {
        const valor = String(r.valor || '').trim();
        if (valor && (!dataValida(valor) || valor > hojeSaoPaulo())) return json(res, 400, { erro: 'Data da regularização inválida. Use uma data até hoje.' });
        item.dataRegularizacao = valor;
      } else if (r.campo === 'regularizadoPor') item.regularizadoPor = String(r.valor || '').trim().toUpperCase().replace(/\s+/g, ' ');   // conferido com a lista abaixo
      else item.responsavel = String(r.valor || '').trim().slice(0, 150);
      porProt.set(prot, item);
    }
  }
  const writes = [...porProt.values()];
  for (const w of writes) {   // quem regularizou e a data andam juntos: um não fica sem o outro
    if (w.regularizadoPor && !w.dataRegularizacao) return json(res, 400, { erro: 'Informe a data da regularização. Se a janela não pedir a data, aperte Ctrl+F5 para atualizar o painel.' });
    if (w.regularizadoPor === '') w.dataRegularizacao = '';
    else if (w.dataRegularizacao === '') return json(res, 400, { erro: 'A data da regularização é obrigatória.' });
  }
  if (!writes.length) return json(res, 200, { ok: true, atualizados: 0, criados: 0, ignorados: registros.length });

  try {
    const nomes = writes.map((w) => w.regularizadoPor).filter(Boolean);
    if (nomes.length) {   // só nomes da lista (a primeira gravação também cria a aba da lista)
      const lista = await salvarListaRegularizado(cfg);
      if (nomes.some((n) => !lista.includes(n))) return json(res, 400, { erro: "Esse nome não está na lista. Acesse a lista e acrescente o nome." });
    }
    const r = await salvarVistoria(cfg, writes);
    return json(res, 200, r);
  } catch (e) {
    return json(res, 502, { erro: "Falha ao gravar no Sheets: " + (e && e.message || e) });
  }
}

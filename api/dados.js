/* ------------------------------------------------------------------------- *
 * /api/dados — devolve os processos do painel lidos do Google Sheets.
 *
 * GET /api/dados?setor=sinistro|analistas|reguladores|consultores
 * GET /api/dados?historico=1 — só as linhas do SGA que não são processo do painel (finalizados, cancelados...),
 *   em colunas; o dashboard do Sinistro soma com os processos para mostrar a aba SGA inteira.
 * Lê com a conta de serviço (env GOOGLE_SERVICE_ACCOUNT_JSON) e faz cache curto
 * em memória por instância. Não configurado -> 501 (o site cai no modo demo).
 * ------------------------------------------------------------------------- */
import { carregarTudo, historicoEmColunas } from "./_core.js";
import { autenticarReq } from "./_auth.js";

export const maxDuration = 30;   // Vercel: dá folga pra leitura do Sheets (evita cair no demo por timeout)

const TODOS = ["sinistro", "analistas", "reguladores", "consultores"];

const tarefasAcompanhamentoReguladores = new Set(["LAUDO DO COMITE", "ANALISAR PARECER DO COMITE"]);
const tarefaNormalizada = (p) => String(p.tarefa || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();

const FONTE = { tipo: "sheets", rotulo: "Dados ao vivo (Sheets)", live: true };
// Negado que só existe no SGA (encerrado no SIGA, sumiu de lá): aparece em TODOS os dashboards de
// setor, puxado do SGA — inclusive os negados de vidros em consultores (a pedido do usuário). O
// restante de vidros (não-negado) continua fora de consultores (vidros não passa por consultores).
const negadoSoSga = (p) => p._somenteSGA === true && p._negado === true;
export const GRUPOS = {
  sinistro: () => true,
  analistas: (p) => p.setor === "ANALISTAS" || p.setor === "VIDROS" || !!p._analistasSGA,
  reguladores: (p) => p.setor === "REGULADORES" || p._vistoriaAnalistas === true || tarefasAcompanhamentoReguladores.has(tarefaNormalizada(p)) || negadoSoSga(p),
  consultores: (p) => !p._duplicadoConsultores && ((p.evento !== "VIDROS" && (p.porTarefa === "CONSULTORES" || (!p.porTarefa && p.setor === "CONSULTORES"))) || negadoSoSga(p)),
};

const TTL = 30_000;             // 30s de cache por instância quente
let cache = { t: 0, dados: null, erro: null };

function json(res, status, obj) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "private, no-store, max-age=0");
  res.end(JSON.stringify(obj));
}

export default async function handler(req, res) {
  const saJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const sheetSinistro = process.env.SHEET_SINISTRO;
  const sheetReguladores = process.env.SHEET_REGULADORES || "";
  const sheetConsultores = process.env.SHEET_CONSULTORES || "";
  if (!saJson || !sheetSinistro) {
    return json(res, 501, { configurado: false, erro: "Defina GOOGLE_SERVICE_ACCOUNT_JSON e SHEET_SINISTRO nas variáveis da Vercel." });
  }
  // Papel do usuário logado (cookie de sessão ou Basic) -> setores que ele pode
  // ver. O servidor é a fronteira de privacidade: só manda os dados permitidos.
  const auth = await autenticarReq(req, process.env);
  if (!auth) return json(res, 401, { erro: "Autenticação necessária." });
  const permitidos = auth.permitidos;
  const papel = auth.papel;
  const vePermitido = (p) => permitidos.some((k) => GRUPOS[k] && GRUPOS[k](p));

  try {
    const agora = Date.now();
    if (!cache.dados || agora - cache.t > TTL) {
      cache = { t: agora, dados: await carregarTudo({ saJson, sheetSinistro, sheetReguladores, sheetConsultores }), erro: null };
    }
    const { processos, listas, gerado, ultimoRegistro, analises, analisesOrc, vistorias, regularizacoes, statusExtra, historicoSga } = cache.dados;
    if (new URL(req.url || "/", "http://x").searchParams.get("historico")) {
      // histórico completo do SGA: para qualquer papel com acesso a algum setor (mesma base em todas as telas)
      return json(res, 200, { gerado, historico: permitidos.length ? historicoEmColunas(historicoSga) : null });
    }
    // "Atualizado em" do topo = última mudança nos dados de SGA e INTEGRAÇÃO (impressão digital guardada em
    // _ATUALIZACAO_INTEGRADOR, ver carregarTudo); sem ela, a modificação da planilha no Drive.
    // Qualquer papel com acesso a algum setor recebe a MESMA base (aba SGA inteira + processos do SIGA), para
    // que os números batam em todos os dashboards. Quem não tem papel nenhum já recebe 401 acima.
    const saida = permitidos.length ? processos : processos.filter(vePermitido);
    // statusExtra = fechados (cancelado/arquivado) só p/ os gráficos de status; permissão pelos _grupos.
    const vePermitidoExtra = (p) => permitidos.some((k) => (p._grupos || []).includes(k));
    const saidaExtra = (statusExtra || []).filter(vePermitidoExtra);
    const veReguladores = permitidos.includes('reguladores');
    return json(res, 200, { chave: permitidos[0], papel, permitidos, processos: saida, gerado, ultimoRegistro, listas, fonte: FONTE,
      statusExtra: saidaExtra,
      analises: veReguladores ? analises : [], analisesOrc: veReguladores ? analisesOrc : [], vistorias: veReguladores ? vistorias : [], regularizacoes: veReguladores ? regularizacoes : [] });
  } catch (e) {
    cache = { t: 0, dados: null, erro: String(e && e.message || e) };
    return json(res, 502, { erro: "Falha ao ler o Google Sheets: " + (e && e.message || e) });
  }
}

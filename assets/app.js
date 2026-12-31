/* ------------------------------------------------------------------------- *
 * app.js — shell (menu lateral + topo + roteador) e todas as telas:
 *   • Início (hero)
 *   • Dashboard: analistas, reguladores, consultores
 *   • Preenchimento: analistas, reguladores, consultores
 * ------------------------------------------------------------------------- */
(function () {
  "use strict";
  const GS = window.GS;
  const { el, svgIcone, aoAtivar, comDica, nf, pct, pct1, moeda, dataBr, momentoBr, norm, vazio, plural, mesRotulo, ICONES } = GS;
  const G = GS.graficos;

  /* Filtros multivalorados (Onda 3): os campos de filtro viram arrays.
     [] = sem filtro; senão, o valor do processo precisa estar no array. */
  const temFil = (v) => (Array.isArray(v) ? v.length > 0 : v != null && v !== "");
  const casa = (v, x) => (Array.isArray(v) ? v.includes(x) : v === x);
  const alterna = (arr, k) => { const i = arr.indexOf(k); if (i >= 0) arr.splice(i, 1); else arr.push(k); };
  const igual = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const porArr = (arr, ...vals) => { arr.length = 0; for (const v of vals) arr.push(v); };
  const CAMPOS_MULTI = ["pessoa", "reguladorAnalista", "setor", "fsiga", "fsga", "evento", "cobertura", "marca", "modelo", "uf", "cidade", "cooperativa", "oficina", "tarefa", "competencia", "motivoNeg"];
  // Estilo do popover de múltipla seleção (injetado uma vez, pra não mexer no estilo.css).
  function garantirEstiloMulti() {
    if (document.getElementById("gs-multi-css")) return;
    const st = document.createElement("style"); st.id = "gs-multi-css";
    st.textContent = `
      .campo-multi { position: relative; }
      .multi { position: relative; }
      .multi-botao { font: 400 13px var(--fonte); text-transform: none; letter-spacing: 0; color: var(--tinta);
        background: var(--superficie); border: 1px solid var(--eixo); border-radius: 18px; padding: 6px 28px 6px 12px; min-width: 120px;
        max-width: 230px; height: 34px; cursor: pointer; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        background-image: linear-gradient(45deg, transparent 50%, var(--mudo) 50%), linear-gradient(135deg, var(--mudo) 50%, transparent 50%);
        background-position: calc(100% - 15px) 15px, calc(100% - 10px) 15px; background-size: 5px 5px, 5px 5px; background-repeat: no-repeat; }
      .multi-botao.ativo { border-color: var(--verde-600); color: var(--verde-700); font-weight: 600; }
      .multi-botao:focus-visible { outline: 2px solid var(--verde); outline-offset: 1px; }
      .multi-pop { position: absolute; top: calc(100% + 4px); left: 0; z-index: 60; min-width: 100%; max-width: 280px;
        max-height: 320px; overflow: auto; background: var(--superficie); border: 1px solid var(--eixo); border-radius: 12px;
        box-shadow: 0 10px 28px rgba(0,0,0,.16); padding: 6px; }
      .multi-pop[hidden] { display: none; }
      .multi-opc { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; cursor: pointer;
        font: 400 13px var(--fonte); text-transform: none; letter-spacing: 0; color: var(--tinta); white-space: nowrap; }
      .multi-opc:hover { background: var(--plano); }
      .multi-opc input { width: 15px; height: 15px; min-width: 15px; accent-color: var(--verde-600); margin: 0; }
      .multi-limpar { display: block; width: 100%; margin-top: 4px; padding: 6px 8px; border: 0; border-top: 1px solid var(--linha);
        background: none; color: var(--verde-700); font: 600 12px var(--fonte); cursor: pointer; text-align: left; }
      .multi-limpar:hover { color: var(--verde-900); }
      .multi-acoes { display: flex; gap: 4px; margin-top: 4px; border-top: 1px solid var(--linha); }
      .multi-acoes .multi-limpar { margin-top: 0; border-top: 0; flex: 1; text-align: center; }`;
    document.head.appendChild(st);
  }

  /* ===================================================== modelo de pendência (analistas/consultores) */
  const PEND = {
    "PREENCHER": { rotulo: "A preencher", plural: "A preencher", classe: "preencher", cor: "var(--aviso)", icone: "preencher" },
    "ATRASADO": { rotulo: "Atrasado", plural: "Atrasados", classe: "atrasado", cor: "var(--critico)", icone: "atraso" },
    "EM DIA": { rotulo: "Em dia", plural: "Em dia", classe: "emdia", cor: "var(--cinza)", icone: "relogio" },
    "CONCLUÍDO": { rotulo: "Concluído", plural: "Concluídos", classe: "concluido", cor: "var(--bom)", icone: "concluido" },
    "SEM TAREFA": { rotulo: "Sem tarefa SIGA", plural: "Sem tarefa SIGA", classe: "emdia", cor: "var(--cinza)", icone: "info" },
  };
  const ORDEM_PEND = { "ATRASADO": 0, "PREENCHER": 1, "EM DIA": 2, "CONCLUÍDO": 3, "SEM TAREFA": 4 };
  function selo(k) { const s = el("span", { class: "selo" }); s.append(svgIcone(ICONES[PEND[k].icone], PEND[k].cor), el("span", null, PEND[k].rotulo)); return s; }
  function pendencia(p, dados) {
    if (GS.FONTE.live) {   // dados reais: atraso = coluna "Dias em atraso" (SIGA O) > 0
      if (p._somenteSGA) return "SEM TAREFA";
      // Encerrados (finalizado×finalizado / negado×negado) = CONCLUÍDO: ficam visíveis
      // na lista (pra conferir quem esqueceu de encerrar a tarefa), mas FORA dos atrasados.
      if (p._concluido) return "CONCLUÍDO";
      if (norm(p.statusSiga) === "NEGADO" && norm(p.statusSga) === "NEGADO") return "CONCLUÍDO";
      if (p._negado) return "EM DIA";   // negado em só um dos sistemas = divergência (segue o status divergente)
      return (p.diasAtraso || 0) > 0 ? "ATRASADO" : "EM DIA";
    }
    const s = norm(p.situacao);
    if (!s) return "PREENCHER";
    if (s === dados.listas.concluido) return "CONCLUÍDO";
    return p.prazo && p.prazo < GS.HOJE ? "ATRASADO" : "EM DIA";
  }
  // Atraso unificado (gerencial + BIs): coluna "Dias em atraso" (SIGA O) > 0, fora concluído/negado.
  function estaAtrasado(p, dados) {
    if (p.setor === "REGULADORES") {
      if (norm(p.statusRegulacao) === "Regularizado") return false;
      if (p.statusSiga === "NEGADO" || p.statusSga === "NEGADO") return false;
      return (p.diasAtraso || 0) > 0;
    }
    return pendencia(p, dados) === "ATRASADO";
  }
  const pessoaDe = (p, cfg) => {
    if (cfg.pessoaCampo === "consultorTecnico") return norm(p.consultorTecnico) || "(sem consultor técnico)";
    // Analistas: campo Analista vazio NÃO cai pro responsável do SIGA — vira "(sem analista)",
    // pra o processo contar certo no indicador "Sem analista" (pendência 5.7).
    if (cfg.pessoaCampo === "analista") return norm(p.analista) || "(sem analista)";
    return norm(p[cfg.pessoaCampo]) || p.responsavel || "(sem responsável)";
  };
  function valorColuna(p, col, cfg) {
    if (col.key === "origemProcesso") return p._somenteSGA ? (p._naIntegracao ? "SGA + Integração" : "Somente SGA") : "SIGA";
    if (col.key === "analistaEff" || col.key === "consultorEff") return pessoaDe(p, cfg);
    if (col.key === "diasUteisAut") { const v = diasUteisDesde(p.dataAutorizado); return v === null ? "" : v; }
    if (col.tipo === "data") return dataBr(p[col.key]);
    if (col.tipo === "moeda") { const v = p[col.key]; return v ? moeda.format(v) : ""; }
    if (col.tipo === "mes") { const v = p[col.key]; return v ? v.slice(5, 7) + "/" + v.slice(0, 4) : ""; }
    const v = p[col.key];
    return v === null || v === undefined ? "" : v;
  }
  const statusNorm = (v) => GS.semAcento(v).trim().replace(/\s+/g, " ");
  // Protocolo do SGA = ano (4 dígitos) + número sequencial, que continua de um ano para o outro
  // (ex.: 20239806 -> 202410064). A ordem e os pulos usam o número sequencial.
  const partesProtocolo = (v) => { const m = String(v == null ? "" : v).trim().match(/^(\d{4})(\d+)$/); return m ? { ano: m[1], seq: Number(m[2]) } : null; };
  const STATUS_FILA = ["ONLINE", "NOTIFICADO"];
  // Pulos na sequência dos protocolos em ONLINE/NOTIFICADO (todos os da base, sem os outros filtros).
  // Para cada protocolo da fila que vem depois de um "buraco", diz quantos números ficaram entre ele e o
  // anterior e, com a base do SGA inteira, quantos desses números estão no SGA (em outro status) e quantos
  // não aparecem no SGA. Quebra = nenhum número do buraco está no SGA (a sequência pulou sem explicação).
  function calcularPulos(processos, baseCompleta) {
    const fila = new Map(), noSga = new Set();
    for (const p of processos) {
      const pr = partesProtocolo(p.protocoloSga); if (!pr) continue;
      noSga.add(pr.seq);
      if (STATUS_FILA.includes(statusNorm(p.statusSga)) && !fila.has(pr.seq)) fila.set(pr.seq, { protocolo: String(p.protocoloSga).trim(), ano: pr.ano });
    }
    const seqs = [...fila.keys()].sort((a, b) => a - b), pulos = new Map();
    for (let i = 1; i < seqs.length; i++) {
      const a = seqs[i - 1], b = seqs[i];
      if (b - a <= 1) continue;
      const antes = fila.get(a), depois = fila.get(b);
      let fora = 0; const foraEx = [];
      if (baseCompleta) for (let s = a + 1; s < b; s++) if (!noSga.has(s)) { fora++; if (foraEx.length < 5) foraEx.push(antes.ano === depois.ano ? antes.ano + s : "nº " + s); }
      const faltam = b - a - 1;
      pulos.set(depois.protocolo, { anterior: antes.protocolo, protocolo: depois.protocolo, faltam, fora, foraEx, quebra: baseCompleta && fora === faltam });
    }
    return { pulos, fila: seqs.length, protocolos: seqs.map((s) => fila.get(s).protocolo), baseCompleta };
  }
  const textoPulo = (u) => !u.baseCompleta
    ? `${nf.format(u.faltam)} protocolo(s) entre ${u.anterior} e ${u.protocolo}`
    : u.quebra
      ? `Falta${u.faltam > 1 ? "m" : ""} ${u.foraEx.join(", ")}${u.faltam > u.foraEx.length ? "…" : ""} entre ${u.anterior} e ${u.protocolo}: não está no SGA`
      : `${nf.format(u.faltam)} protocolo(s) entre ${u.anterior} e ${u.protocolo}: ${nf.format(u.faltam - u.fora)} no SGA em outro status${u.fora ? `, ${nf.format(u.fora)} não está(ão) no SGA` : ""}`;
  // Equivalências SIGA×SGA só para COMPARAÇÃO (não muda o rótulo exibido nos gráficos): o SGA detalha
  // CANCELADO/ARQUIVADO em CONSIDERAR/DESCONSIDERAR, que no SIGA são apenas CANCELADO/ARQUIVADO —
  // colapsa para não acusar divergência de status indevida.
  const statusComparavel = (v) => {
    const s = statusNorm(v);
    if (s === "CANCELADO CONSIDERAR" || s === "CANCELADO DESCONSIDERAR") return "CANCELADO";
    if (s === "ARQUIVADO CONSIDERAR" || s === "ARQUIVADO DESCONSIDERAR") return "ARQUIVADO";
    return s;
  };
  const statusSemComparacao = new Set(["EXCLUIR", "NOTIFICADO", "NOTIFICADOS", "NOTIFICADA", "ONLINE"]);
  // Regra geral: processos com status SGA EXCLUIR / NOTIFICADO / ONLINE não entram
  // nos demais gráficos, indicadores e na lista — só no card "Status exclusivos do
  // SGA" (clicável). statusExclusivoDe devolve o status normalizado (p/ filtrar) ou "".
  const STATUS_EXCLUSIVO = ["EXCLUIR", "ONLINE", "NOTIFICADO"];
  const statusExclusivoDe = (p) => { const s = GS.semAcento(p.statusSga).trim(); return STATUS_EXCLUSIVO.includes(s) ? s : ""; };
  const ehStatusExclusivo = (p) => !!statusExclusivoDe(p);
  // EXCLUIR (status SGA) não entra em nenhum número do painel (indicadores, gráficos, matrizes, tabelas e
  // lista). Continua só no card "Status exclusivos do SGA" e no indicador EXCLUIR dos Analistas, e volta
  // à lista quando escolhido (clique no card ou EXCLUIR no filtro Status SGA).
  const ehExcluir = (p) => statusExclusivoDe(p) === "EXCLUIR";
  const pedeExcluir = (estado) => estado.fexcl === "EXCLUIR" || (temFil(estado.fsga) && [].concat(estado.fsga).some((s) => GS.semAcento(s).trim() === "EXCLUIR"));
  const divergente = (p) => {
    const siga = statusComparavel(p.statusSiga), sga = statusComparavel(p.statusSga);
    return !!siga && !!sga && siga !== sga && !statusSemComparacao.has(siga) && !statusSemComparacao.has(sga);
  };
  const classeStatusMatriz = (a, b) => {
    const siga = statusComparavel(a), sga = statusComparavel(b);
    if (!siga || !sga || statusSemComparacao.has(siga) || statusSemComparacao.has(sga)) return "";
    return siga === sga ? "status-ok" : "status-divergente";
  };
  const negadoEmAlgumSistema = (p) => statusNorm(p.statusSiga) === "NEGADO" || statusNorm(p.statusSga) === "NEGADO";
  const motivoNegativaValido = (v) => !!norm(v) && !["NAO INFORMADO", "N/A", "NA", "#N/A", "-", "0"].includes(statusNorm(v));
  const negadoSemMotivo = (p) => negadoEmAlgumSistema(p) && !motivoNegativaValido(p.classif);
  // Matriz SIGA × SGA do Sinistro e dos Analistas: CANCELADO e ARQUIVADO com as variações (CONSIDERAR, DESCONSIDERAR, POR COTA) num grupo só.
  const grupoStatus = (v) => { const s = statusNorm(v); return s.startsWith("CANCELADO") ? "CANCELADOS" : s.startsWith("ARQUIVADO") ? "ARQUIVADOS" : v; };
  const rotuloCompetencia = (c) => (/^\d{4}-\d{2}$/.test(c) ? c.slice(5, 7) + "/" + c.slice(0, 4) : c);
  const acompanhamentoDiretoria = (p) => ["LAUDO DO COMITE", "ANALISAR PARECER DO COMITE"].includes(statusNorm(p.tarefa));
  const vidro = (p) => statusNorm(p.setor) === "VIDROS" || statusNorm(p.evento) === "VIDROS";
  const dataValida = (v) => {
    const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  };
  // Dias úteis autorizados = DIATRABALHOTOTAL(data da autorização; HOJE()), como na planilha do SIGA:
  // segunda a sexta, contando o primeiro e o último dia, sem feriados; vazio quando não há data.
  const diasUteisDesde = (iso) => {
    if (!dataValida(iso)) return null;
    const h = GS.isoDia(new Date());
    let a = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)), b = Date.UTC(+h.slice(0, 4), +h.slice(5, 7) - 1, +h.slice(8, 10)), sinal = 1;
    if (a > b) { [a, b] = [b, a]; sinal = -1; }
    const dias = Math.round((b - a) / 864e5) + 1, semana = new Date(a).getUTCDay();
    let n = Math.floor(dias / 7) * 5;
    for (let i = 0; i < dias % 7; i++) { const d = (semana + i) % 7; if (d !== 0 && d !== 6) n++; }
    return sinal * n;
  };
  const numeroOuNulo = (v) => { const n = parseFloat(String(v == null ? "" : v).replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const statusIsDocPendente = (v) => ["DOC PENDENTE", "DOCUMENTO PENDENTE", "DOCUMENTOS PENDENTES"].includes(statusNorm(v));
  const semAutorizacaoVidros = (p) => vidro(p) && !statusIsDocPendente(p.statusSiga) && !statusIsDocPendente(p.statusSga) && !negadoEmAlgumSistema(p) && !dataValida(p.dataAutorizado);
  const semAutorizacaoRegulador = (p) => statusNorm(p.setor) === "REGULADORES" && !negadoEmAlgumSistema(p) && !(GS.semAcento(p.tarefa).includes("ANALISE") && GS.semAcento(p.tarefa).includes("PROCESSO")) && !dataValida(p.dataAutorizado);
  const oficinaNormalizada = (v) => GS.semAcento(v).replace(/[^A-Z0-9]/g, "");
  // Divergência REAL de oficina: nome (fantasia) preenchido nos DOIS lados e diferente.
  // Oficina em branco num dos lados (o SGA não traz oficina p/ consultores/analistas) é
  // ausência, NÃO divergência — não marca processo autorizado/consistente como divergente.
  const oficinaDivergente = (p) => {
    const a = oficinaNormalizada(p.oficina);
    if (!a) return false;
    if (p._oficinaSgaCadastro) {
      // Oficina SGA veio do cadastro pelo CNPJ (o SGA não trouxe nome): a oficina do SIGA diverge
      // se o nome dela não é o nome (razão social ou fantasia) cadastrado para esse mesmo CNPJ.
      const d = docDigitos(p.cnpj);
      const nomes = (d && GS.DB && GS.DB.listas && GS.DB.listas.oficinas || [])
        .filter((o) => docDigitos(o.cnpj) === d)
        .flatMap((o) => [oficinaNormalizada(o.nome), oficinaNormalizada(o.fantasia)]).filter(Boolean);
      if (!nomes.length) return false;
      return !nomes.some((n) => n === a || n.includes(a) || a.includes(n));
    }
    const b = oficinaNormalizada(p.oficinaSga);
    return !!b && a !== b;
  };
  // Nome fantasia da oficina de um processo: prioriza o cadastro (aba OFICINAS) casando por CNPJ
  // -> nome curto e padronizado; sem cadastro, cai p/ a oficina SGA e depois a SIGA (que às vezes
  // vem como razão social longa/truncada). Mapa CNPJ->fantasia cacheado pela fonte (listas.oficinas).
  const docDigitos = (v) => String(v == null ? "" : v).replace(/\D/g, "");
  let _fantasiaMapa = null, _fantasiaFonte = null;
  function fantasiaOficina(p) {
    const ofis = (GS.DB && GS.DB.listas && GS.DB.listas.oficinas) || [];
    if (_fantasiaFonte !== ofis) {
      _fantasiaMapa = new Map();
      for (const o of ofis) { const k = docDigitos(o.cnpj); if (k && !_fantasiaMapa.has(k)) _fantasiaMapa.set(k, o.fantasia || o.nome || ""); }
      _fantasiaFonte = ofis;
    }
    return _fantasiaMapa.get(docDigitos(p.cnpj)) || p.oficinaSga || p.oficina || "";
  }
  // Oficina sem consultor técnico: processo com oficina, mas sem consultor (vazio ou "não encontrado" no cadastro).
  const semConsultorTecnico = (p) => { const c = GS.semAcento(p.consultorTecnico || "").trim(); return !c || c === "NAO ENCONTRADO"; };
  const oficinaSemConsultor = (p) => !!fantasiaOficina(p) && semConsultorTecnico(p);
  function etapasDatasConsultor(p) {
    const tarefa = GS.semAcento(p.tarefa);
    return {
      entrada: tarefa.includes("ENTRADA DO VEICULO NA OFICINA") || tarefa.includes("EXECUCAO DO REPARO") || tarefa.includes("CONFIRMAR ENTREGA DO VEICULO"),
      reparo: tarefa.includes("EXECUCAO DO REPARO") || tarefa.includes("CONFIRMAR ENTREGA DO VEICULO"),
      entrega: tarefa.includes("CONFIRMAR ENTREGA DO VEICULO") || tarefa.includes("ENTREGA DO VEICULO"),
    };
  }
  const semDataEntradaOficina = (p) => etapasDatasConsultor(p).entrada && !dataValida(p.dataEntradaOficina);
  const semDataInicioReparo = (p) => etapasDatasConsultor(p).reparo && !dataValida(p.dataInicioReparo);
  const semDataEntregaVeiculo = (p) => etapasDatasConsultor(p).entrega && !dataValida(p.dataEntregaVeiculo);

  /* ===================================================== menu lateral + topo */
  // Setores que o usuário logado pode ver (GS.PERMITIDOS vem do /api/dados).
  // null = sem restrição (modo demo / admin gerencial) => mostra tudo.
  function podeVer(chave) {
    const perm = GS.PERMITIDOS;
    return !perm || perm.indexOf(chave) >= 0;
  }
  function dashVisiveis() { return GS.DASH_ORDEM.filter(podeVer); }
  function montarNav() {
    return [
      { itens: [{ rota: "inicio", rotulo: "Início", icone: "inicio" }] },
      { rot: "Dashboards", itens: dashVisiveis().map((c) => ({ rota: "dashboard/" + c, rotulo: GS.SETORES[c].rotulo, icone: GS.SETORES[c].icone })) },
      { rot: "Cadastros", itens: [{ rota: "oficinas", rotulo: "Oficinas", icone: "oficina" }] },   // visível a todos os setores
      { itens: [{ rota: "transcricoes", rotulo: "Transcrições", icone: "preencher" }] },
      { rot: "Preenchimento", itens: GS.ORDEM_PREENCHIMENTO.filter(podeVer).map((c) => ({ rota: "preenchimento/" + c, rotulo: GS.SETORES[c].rotulo, icone: "preencher" })) },
    ];
  }

  const ROTULO_PAPEL = { gerencial: "Coordenação (vê tudo)", analistas: "Analistas", reguladores: "Reguladores", consultores: "Consultores" };

  // Logout: apaga o cookie de sessão em /api/logout e volta pra tela de login.
  // (No modo demo não há login nem /api/logout: a chamada falha e só recarrega.)
  function sair() {
    if (!window.confirm("Sair do painel? Vai ser preciso entrar com usuário e senha de novo.")) return;
    const finaliza = () => location.replace("/login.html");
    try { fetch("/api/logout", { method: "POST", cache: "no-store" }).then(finaliza, finaliza); }
    catch (_) { finaliza(); }
  }

  function construirShell() {
    const lateral = document.getElementById("lateral");
    const nav = lateral.querySelector("nav");
    nav.replaceChildren();
    for (const grupo of montarNav()) {
      if (!grupo.itens.length) continue;   // não mostra grupo vazio (ex.: Preenchimento quando não há)
      if (grupo.rot) nav.append(el("div", { class: "grupo-rot" }, grupo.rot));
      for (const it of grupo.itens) {
        const a = el("a", { class: "item", href: "#/" + it.rota, "data-rota": it.rota, title: it.rotulo, "aria-label": it.rotulo });
        a.append(svgIcone(ICONES[it.icone], "#e4e3e2", 17), el("span", null, it.rotulo));
        nav.append(a);
      }
    }
    // botão "Sair" (logout do Basic Auth) no rodapé do menu
    const velhoSair = lateral.querySelector(".sair-lat");
    if (velhoSair) velhoSair.remove();
    const blocoSair = el("div", { class: "sair-lat" });
    if (GS.PAPEL) blocoSair.append(el("div", { class: "papel-atual" }, "Acesso: " + (ROTULO_PAPEL[GS.PAPEL] || GS.PAPEL)));
    const btnSair = el("button", { class: "sair", type: "button" });
    btnSair.append(svgIcone(ICONES.sair, "#e4e3e2", 16), el("span", null, "Sair"));
    btnSair.addEventListener("click", sair);
    blocoSair.append(btnSair);
    lateral.insertBefore(blocoSair, lateral.querySelector(".rodape-lat"));

    // selo de fonte no topo (atualizado também quando a fonte ao vivo resolve)
    atualizarSeloFonte();
    // menu mobile
    const abrir = document.getElementById("abrir-menu");
    const fechar = () => document.body.classList.remove("menu-aberto");
    abrir.addEventListener("click", () => document.body.classList.toggle("menu-aberto"));
    lateral.querySelector(".fechar-lat").addEventListener("click", fechar);
    document.querySelector(".sombra-menu").addEventListener("click", fechar);
    // Tema claro/noturno: a preferência fica salva no navegador (a aplicação inicial está no <head> do index.html)
    // Atualizar: pede ao dashboard aberto que confira novos dados (sem recarregar a página nem perder filtros)
    document.getElementById("atualizar-agora").addEventListener("click", () => document.dispatchEvent(new Event("painel:atualizar")));
    const botaoTema = document.getElementById("alternar-tema");
    const aplicarTema = () => {
      const escuro = document.documentElement.dataset.tema === "escuro";
      botaoTema.textContent = escuro ? "Tema claro" : "Tema noturno";
      botaoTema.setAttribute("aria-pressed", String(escuro));
    };
    botaoTema.addEventListener("click", () => {
      const escuro = document.documentElement.dataset.tema !== "escuro";
      if (escuro) document.documentElement.dataset.tema = "escuro"; else delete document.documentElement.dataset.tema;
      try { localStorage.setItem("painel-tema", escuro ? "escuro" : "claro"); } catch (_) { /* navegador sem armazenamento */ }
      aplicarTema();
    });
    aplicarTema();
  }

  function atualizarSeloFonte() {
    const fonte = document.getElementById("selo-fonte");
    if (fonte) {
      fonte.className = "selo-fonte" + (GS.FONTE.live ? " live" : "");
      fonte.replaceChildren(el("span", { class: "ponto" }), el("span", null, GS.FONTE.rotulo));
    }
    const g = document.getElementById("gerado-topo");
    if (g) g.textContent = (GS.GERADO && GS.GERADO.br) || "";
    // "Último registro em": registro mais recente das abas SGA e INTEGRAÇÃO (só ao vivo)
    const u = GS.ULTIMO_REGISTRO, caixa = document.getElementById("registro-caixa"), r = document.getElementById("registro-topo");
    if (caixa && r) {
      caixa.hidden = !(u && u.iso);
      r.textContent = (u && u.br) || "";
      caixa.title = u && u.iso ? `Registro mais recente — SGA (data do comunicado): ${u.sga || "—"} · INTEGRAÇÃO (cadastro): ${u.integracao || "—"}` : "";
    }
  }
  GS.aoMudarFonte = atualizarSeloFonte;   // chamado por dados.js quando a fonte ao vivo resolve

  function marcarAtivo(rota) {
    for (const a of document.querySelectorAll(".lateral a.item")) {
      const r = a.getAttribute("data-rota");
      a.classList.toggle("ativo", r === rota || (rota.startsWith(r + "/") && r !== "inicio"));
    }
  }
  function trilha(partes) {
    const t = document.getElementById("trilha");
    const nos = [];
    partes.forEach((p, i) => {
      if (i) nos.push(el("span", { class: "sep" }, "›"));
      nos.push(i === partes.length - 1 ? el("b", null, p) : el("span", null, p));
    });
    t.replaceChildren(...nos);
  }

  /* ===================================================== blocos reutilizáveis */
  function abertura(cfg, titulo, lede) {
    const s = el("section", { class: "abertura" });
    const w = el("div", { class: "largura" });
    w.append(el("span", { class: "etiqueta" }, cfg.etiqueta), el("h1", null, titulo), el("p", { class: "lede" }, lede));
    s.append(w);
    return s;
  }
  function cartao(classe, titulo, sub) {
    const c = el("section", { class: "cartao " + (classe || "") });
    if (titulo) c.append(el("h2", null, titulo));
    if (sub) c.append(el("p", { class: "sub" }, sub));
    const corpo = el("div");
    c.append(corpo);
    return { c, corpo };
  }
  function indicadorFixo(rotulo, valor, nota, icone, cor) {
    const t = el("div", { class: "indicador" });
    const r = el("div", { class: "rotulo" });
    if (icone) r.append(svgIcone(ICONES[icone], cor || "var(--verde-600)", 15));
    r.append(el("span", null, rotulo));
    t.append(r, el("div", { class: "valor" }, valor), el("div", { class: "nota" }, nota));
    return t;
  }

  /* lista de processos: tabela ordenável e paginada */
  /* Data editável na lista. Para o navegador, "15/12/0002" já é uma data válida (o ano ainda sendo digitado). Por isso o
     campo não trava nem grava a cada mudança: grava a data completa ao sair do campo, com Enter ou depois de uma pausa,
     e nunca com o calendário aberto (ele muda o valor a cada troca de mês ou ano). */
  const DATA_MIN = "2020-01-01";   // o SIGA não tem processo antes de 2020
  function campoDataLista(p, col, aoEditar) {
    const MIN = DATA_MIN, MAX = "2099-12-31", PAUSA = 1500;
    const inp = el("input", { type: "date", class: "edit-cel", min: MIN, max: MAX, "aria-label": `${col.rot}. Protocolo ${p.protocoloSiga}` });
    inp.value = p[col.key] || "";
    let confirmado = inp.value, pedido = inp.value, espera = null, fila = Promise.resolve();   // confirmado = o que está na planilha
    const marcar = (classe, aviso) => {
      inp.classList.remove("salvo", "erro");
      if (classe) inp.classList.add(classe);
      inp.title = aviso || "";
    };
    const calendarioAberto = () => { try { return inp.matches(":open"); } catch (_) { return false; } };   // navegador antigo não tem :open
    const aguardar = () => { clearTimeout(espera); espera = setTimeout(() => (calendarioAberto() ? aguardar() : gravar(false)), PAUSA); };
    function gravar(saindo) {
      clearTimeout(espera);
      const v = inp.value;
      const pelaMetade = inp.validity.badInput;
      if (!pelaMetade && (v === pedido || (!v && !saindo))) return;   // nada mudou, ou apagou para digitar de novo
      if (pelaMetade || (v && (v < MIN || v > MAX))) {   // ano ainda sendo digitado ou fora do possível: nunca grava
        if (saindo) marcar("erro", "Data incompleta ou com o ano errado. Não foi salva.");
        return;
      }
      pedido = v;
      fila = fila.then(async () => {
        if (pedido !== v) return;   // já foi trocada por outra data antes de gravar
        let ok = true;
        try { ok = aoEditar ? await aoEditar(p, { [col.key]: v }) : true; } catch (_) { ok = false; }
        if (ok) confirmado = v;
        else if (pedido === v) pedido = confirmado;
        if (inp.value !== v) return;   // a pessoa continuou digitando
        if (!ok) { marcar("erro", GS.DB.erroAoSalvar || "Não foi possível salvar. Tente de novo."); return; }
        marcar("salvo");
        setTimeout(() => inp.classList.remove("salvo"), 2200);
      });
    }
    inp.addEventListener("input", () => { marcar(""); aguardar(); });
    inp.addEventListener("blur", () => gravar(true));
    inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !calendarioAberto()) gravar(true); });
    return inp;
  }

  function listaProcessos(corpo, processos, cfg, estado, aoEditar) {
    const COLS = colunasVisiveis(cfg, estado);
    estado.lista = estado.lista || { ordem: cfg.ordemPadrao || "diasAberto", desc: !cfg.ordemCrescente, pagina: 0, porPagina: 20 };
    const L = estado.lista;
    if (![10, 20, 40, 100].includes(Number(L.porPagina))) L.porPagina = 20;
    // a lista estava ordenada por uma coluna que saiu da tela: volta para a ordem padrão
    if (COLS.length < cfg.colunas.length && cfg.colunas.some((c) => c.key === L.ordem) && !COLS.some((c) => c.key === L.ordem)) { L.ordem = cfg.ordemPadrao || "diasAberto"; L.desc = !cfg.ordemCrescente; }
    const tabelaWrap = el("div", { class: "rolagem" });
    const table = el("table", { class: "lista" });
    const thead = el("thead"), trCab = el("tr");
    for (const col of COLS) {
      const th = el("th", { scope: "col", tabindex: "0", "aria-sort": L.ordem === col.key ? (L.desc ? "descending" : "ascending") : "none" }, col.rot);
      if (L.ordem === col.key) th.append(el("span", { class: "seta", "aria-hidden": "true" }, L.desc ? " ▼" : " ▲"));
      aoAtivar(th, () => { if (L.ordem === col.key) L.desc = !L.desc; else { L.ordem = col.key; L.desc = false; } L.pagina = 0; desenhar(); });
      trCab.append(th);
    }
    thead.append(trCab);
    const tbody = el("tbody");
    table.append(thead, tbody);
    tabelaWrap.append(table);
    const info = el("span");
    const pag = el("span", { class: "paginas" });
    const seletorWrap = el("label", { class: "lista-tamanho" });
    seletorWrap.append(el("span", null, (cfg.unidade || "Processos") + " por página"));
    const seletor = el("select", { "aria-label": "Quantidade por página" });
    for (const qtd of [10, 20, 40, 100]) seletor.append(el("option", { value: String(qtd) }, String(qtd)));
    seletor.value = String(L.porPagina);
    seletorWrap.append(seletor);
    const ant = el("button", { class: "botao claro", type: "button" }, "Anterior");
    const prox = el("button", { class: "botao claro", type: "button" }, "Próxima");
    const numPag = el("span");
    pag.append(ant, numPag, prox);
    const rodape = el("div", { class: "rodape-lista" });
    rodape.append(info, seletorWrap, pag);
    seletor.addEventListener("change", () => { L.porPagina = Number(seletor.value); L.pagina = 0; desenhar(); });
    ant.addEventListener("click", () => { L.pagina--; desenhar(); });
    prox.addEventListener("click", () => { L.pagina++; desenhar(); });

    function ordenadas() {
      const sinal = L.desc ? -1 : 1;
      const get = (p) => (L.ordem === "analistaEff" || L.ordem === "consultorEff") ? pessoaDe(p, cfg)
        : L.ordem === "diasUteisAut" ? diasUteisDesde(p.dataAutorizado)
        : L.ordem === "diasAtrasoSiga" ? numeroOuNulo(p.diasAtrasoSiga)
        : p[L.ordem];
      if (L.ordem === "protocoloSga") {   // pela sequência do SGA (o ano na frente muda o tamanho do número)
        const seq = (p) => { const pr = partesProtocolo(p.protocoloSga); return pr ? pr.seq : Infinity; };
        return [...processos].sort((a, b) => sinal * (seq(a) - seq(b) || String(a.protocoloSga || "").localeCompare(String(b.protocoloSga || ""))));
      }
      return [...processos].sort((a, b) => {
        const x = get(a), y = get(b);
        if (typeof x === "number" || typeof y === "number") return sinal * ((x ?? -1) - (y ?? -1));
        return sinal * String(x ?? "").localeCompare(String(y ?? ""), "pt-BR", { numeric: true });
      });
    }
    function desenhar() {
      const ord = ordenadas();
      const paginas = Math.max(1, Math.ceil(ord.length / L.porPagina));
      L.pagina = Math.min(Math.max(0, L.pagina), paginas - 1);
      const inicio = L.pagina * L.porPagina, pagina = ord.slice(inicio, inicio + L.porPagina);
      tbody.replaceChildren(...pagina.map((p) => {
        const pulo = estado._pulos && estado._pulos.pulos.get(String(p.protocoloSga || "").trim());
        const tr = el("tr", pulo && pulo.quebra ? { class: "linha-quebra" } : null);
        for (const col of COLS) {
          const td = el("td", col.classe ? { class: col.classe } : null);
          if (col.editavel === "lista" && p.protocoloSiga && !p._historico) {
            const valor = norm(p[col.key]);
            const b = el("button", { type: "button", class: "cel-escolha" + (valor ? "" : " vazia"), "data-protocolo": p.protocoloSiga, title: "Clique 2x para " + (valor ? "mudar" : "escolher"),
              "aria-label": `${col.rot}: ${valor || "em branco"}. Clique duas vezes para ${valor ? "mudar" : "escolher"}` }, valor || "Clique 2x");
            const abrir = () => janelaRegularizado(p, async (valores) => {
              const ok = aoEditar ? await aoEditar(p, valores) : true;
              if (!ok) return false;
              desenhar();
              const novo = [...tbody.querySelectorAll(".cel-escolha")].find((x) => x.dataset.protocolo === p.protocoloSiga);
              if (novo) { novo.classList.add("salvo"); setTimeout(() => novo.classList.remove("salvo"), 2200); setTimeout(() => novo.focus(), 0); }   // o foco só volta depois que a janela fecha
              return true;
            });
            // dois cliques (ou dois toques no celular); pelo teclado, Enter
            let ultimo = 0;
            b.addEventListener("click", (ev) => { const agora = Date.now(); if (ev.detail === 0 || agora - ultimo < 500) { ultimo = 0; abrir(); } else ultimo = agora; });
            b.addEventListener("dblclick", abrir);
            td.append(b);
          } else if (col.editavel && col.editavel !== "lista" && p.protocoloSiga && !p._historico) {   // registro só do SGA não tem onde gravar
            td.append(campoDataLista(p, col, aoEditar));
          } else {
            const val = valorColuna(p, col, cfg);
            if (["oficina", "oficinaSga"].includes(col.key) && cfg.chave === "consultores" && oficinaDivergente(p) && val)
              td.append(el("span", { class: "difere-oficina", title: "Nome fantasia diferente entre SIGA e SGA" }, val));
            else if (col.difere && divergente(p) && val) td.append(el("span", { class: "difere", title: "Diferente do status no SIGA" }, val));
            else td.textContent = val === "" ? "—" : val;
            if (pulo && col.key === "protocoloSga") {
              td.append(el("span", { class: "selo-pulo" + (pulo.quebra ? " forte" : ""), title: textoPulo({ ...pulo, baseCompleta: estado._pulos.baseCompleta }) },
                pulo.quebra ? `⚠ falta ${pulo.foraEx[0]}${pulo.faltam > 1 ? " +" + (pulo.faltam - 1) : ""}` : `↑ pulo de ${nf.format(pulo.faltam)}`));
            }
          }
          tr.append(td);
        }
        return tr;
      }));
      if (!pagina.length) { const tr = el("tr"); tr.append(el("td", { colspan: COLS.length, class: "vazio" }, "Nenhum processo com os filtros atuais.")); tbody.append(tr); }
      info.textContent = ord.length ? `Mostrando ${nf.format(inicio + 1)}–${nf.format(inicio + pagina.length)} de ${nf.format(ord.length)}` : "";
      numPag.textContent = ` ${L.pagina + 1} / ${paginas} `;
      ant.disabled = L.pagina === 0; prox.disabled = L.pagina >= paginas - 1;
      estado.ordenadas = ord;
    }
    corpo.replaceChildren(tabelaWrap, rodape);
    desenhar();
  }

  /* tabela por pessoa (analista/regulador/consultor) */
  // `sub` (opcional) abre cada linha em sub-linhas (ex.: as oficinas de cada consultor) com as mesmas colunas:
  // { abertos: Set, de: (p) => nome da sub-linha, vazio, chave (filtro da sub-linha), alternar(nome), aoClicar(sub) }
  function tabelaPessoas(corpo, processos, cfg, colunasDef, estado, aoClicar, nomeDe, chaveAtiva, sub) {
    const nome_ = nomeDe || ((p) => pessoaDe(p, cfg));
    const ativaKey = chaveAtiva || "pessoa";
    const m = new Map();
    for (const p of processos) { const nome = nome_(p); (m.get(nome) || m.set(nome, []).get(nome)).push(p); }
    if (!m.size) { corpo.replaceChildren(el("div", { class: "vazio" }, "Nenhum processo com os filtros atuais.")); return; }
    const t = el("table", { class: "dados" });
    const cab = el("tr");
    // cabeçalho de status não quebra (o CSS deixa th com white-space:normal): com muitos status ao vivo
    // a quebra desalinhava tudo. Em uma linha só, a tabela cresce na largura natural e rola em .rolagem.
    colunasDef.forEach((cd, i) => cab.append(el("th", i === 0 ? { scope: "col" } : { scope: "col", style: "white-space:nowrap" }, cd.rot)));
    t.appendChild(el("thead")).append(cab);
    const tb = t.appendChild(el("tbody"));
    const linhas = [...m.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "pt-BR"));
    const celulas = (tr, g) => colunasDef.forEach((cd, i) => {
        if (i === 0) return;
        if (cd.prog) {
          const [feito, tot] = cd.prog(g);
          const td = el("td");
          const prog = el("span", { class: "progresso" }), trilho = el("span", { class: "trilho" }), barra = el("span", { class: "barra" });
          barra.style.width = (tot ? 100 * feito / tot : 0) + "%"; trilho.append(barra);
          prog.append(trilho, el("span", { class: "pct" }, pct(feito, tot)));
          td.append(prog); tr.append(td); return;
        }
        const v = cd.valor(g);
        tr.append(el("td", v ? null : { class: "zero" }, nf.format(v)));
      });
    for (const [nome, g] of linhas) {
      const aberto = !!(sub && sub.abertos.has(nome));
      const tr = el("tr", { tabindex: "0", role: "button", class: casa(estado[ativaKey], nome) ? "ativa" : "", "aria-label": `${nome}: ${g.length} processos. Filtrar` });
      const td0 = el("td");
      if (sub) {
        const bt = el("button", { type: "button", class: "abre-sub", "aria-expanded": String(aberto), title: (aberto ? "Fechar" : "Ver") + " as oficinas",
                                  "aria-label": (aberto ? "Fechar" : "Ver") + " as oficinas de " + nome }, aberto ? "▾" : "▸");
        bt.addEventListener("click", (ev) => { ev.stopPropagation(); sub.alternar(nome); });
        bt.addEventListener("keydown", (ev) => ev.stopPropagation());
        td0.append(bt);
      }
      td0.append(nome);
      tr.append(td0);
      celulas(tr, g);
      if (aoClicar) aoAtivar(tr, () => aoClicar(nome));
      tb.append(tr);
      if (!aberto) continue;
      const ms = new Map();
      for (const p of g) { const k = sub.de(p) || sub.vazio; (ms.get(k) || ms.set(k, []).get(k)).push(p); }
      for (const [k, gs] of [...ms.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "pt-BR"))) {
        const clicavel = k !== sub.vazio;
        const st = el("tr", Object.assign({ class: "sub-linha" + (clicavel && casa(estado[sub.chave], k) ? " ativa" : "") },
          clicavel ? { tabindex: "0", role: "button", "aria-label": `${k}: ${gs.length} processos. Filtrar pela oficina` } : null));
        st.append(el("td", null, "↳ " + k));
        celulas(st, gs);
        if (clicavel) aoAtivar(st, () => sub.aoClicar(k));
        tb.append(st);
      }
    }
    // Rolagem horizontal (igual às demais tabelas largas): ao vivo a tabela por analista ganha uma
    // coluna por status do SGA; com muitos status os cabeçalhos quebravam e desalinhavam. Em .rolagem
    // a tabela mantém a largura natural (cabeçalhos numa linha) e rola no lugar de espremer.
    const rolagem = el("div", { class: "rolagem" }); rolagem.append(t);
    corpo.replaceChildren(rolagem);
  }

  /* barras genéricas por campo. `limite` (sem ordemFixa) mostra o top N e agrupa o resto em "Outras".
     Com estado+ativoChave, "Outras" vira clicável: expande o gráfico com todas as categorias
     (cada uma clicável) e um "ver menos" para recolher. */
  const SENT_OUTRAS = "\u0000OUTRAS";
  // Informações do cartão "Distribuição dos eventos" (seletor). "mes" e "modelo" têm desenho próprio.
  const DIMENSOES_DIST = [["mes", "Eventos por mês"], ["setor", "Setor"], ["evento", "Tipo de evento"], ["marca", "Marca do veículo"],
    ["modelo", "Modelo do veículo"], ["uf", "Estado (UF)"], ["cidade", "Cidade"], ["cooperativa", "Cooperativa"]];
  const DIM_DIST = {
    setor: { campo: (p) => p.setor, ordem: (d) => (d.listas.setores || []).slice(), chave: "setor" },
    evento: { campo: (p) => p.evento || "", ordem: (d) => (d.listas.eventos || []).slice(), chave: "evento" },
    marca: { campo: (p) => p.marca || "", ordem: (d) => (d.listas.marcas || []).slice(), chave: "marca" },
    uf: { campo: (p) => p.uf || "", ordem: null, chave: "uf", limite: 14 },
    cidade: { campo: (p) => p.cidade || "", ordem: null, chave: "cidade", limite: 12 },
    cooperativa: { campo: (p) => p.cooperativa || "", ordem: (d) => (d.listas.cooperativas || []).slice(), chave: "cooperativa" },
  };
  function barrasPorCampo(corpo, processos, campoFn, ordemFixa, aoClicar, estado, ativoChave, limite) {
    const n = new Map();
    for (const p of processos) { const k = campoFn(p); n.set(k, (n.get(k) || 0) + 1); }
    const podeExpandir = !!(estado && ativoChave && limite && !ordemFixa);
    function desenhar() {
      let chaves = ordemFixa ? ordemFixa.slice() : [...n.keys()];
      for (const k of n.keys()) if (!chaves.includes(k)) chaves.push(k);
      const expandido = !!(podeExpandir && estado._expandir && estado._expandir[ativoChave]);
      const agrupavel = limite && !ordemFixa && chaves.length > limite;
      let resto = 0, restoN = 0;
      if (agrupavel && !expandido) {
        chaves.sort((a, b) => (n.get(b) || 0) - (n.get(a) || 0) || String(a).localeCompare(String(b), "pt-BR"));
        // mantém as chaves ativas (selecionadas) visíveis mesmo fora do top
        const ativas = estado ? (Array.isArray(estado[ativoChave]) ? estado[ativoChave] : temFil(estado[ativoChave]) ? [estado[ativoChave]] : []) : [];
        const topo = chaves.slice(0, limite);
        for (const k of ativas) if (chaves.includes(k) && !topo.includes(k)) topo.push(k);
        for (const k of chaves) if (!topo.includes(k)) { resto += n.get(k) || 0; restoN++; }
        chaves = topo;
      }
      const itens = chaves.map((k) => ({ chave: k, nome: k === "" ? "(não preenchido)" : k, valor: n.get(k) || 0, ativa: estado && casa(estado[ativoChave], k) }));
      if (resto) itens.push(podeExpandir ? { chave: SENT_OUTRAS, nome: `Outras (${restoN}) — clique para ver todas`, valor: resto } : { nome: "Outras", valor: resto });
      else if (expandido && agrupavel) itens.push({ chave: SENT_OUTRAS, nome: "▲ ver menos", valor: 0 });
      G.barras(corpo, itens, processos.length, podeExpandir ? manejar : aoClicar);
    }
    function manejar(chave) {
      if (chave === SENT_OUTRAS) {
        estado._expandir = estado._expandir || {};
        estado._expandir[ativoChave] = !estado._expandir[ativoChave];
        desenhar();
        return;
      }
      if (aoClicar) aoClicar(chave);
    }
    desenhar();
  }

  // Texto do modelo: usa o "Veículo" (descrição completa que aparece na lista, ex.:
  // "FUSION SEL 2.3 16V 162CV AUT") e cai para "Modelo" quando o Veículo falta.
  const modeloTexto = (p) => String(p.veiculo || "").trim() || String(p.modelo || "").trim();
  // Modelo principal = 1ª palavra do texto do modelo (ex.: "FUSION SEL 2.3 ..." -> "FUSION").
  const modeloPrincipal = (p) => { const m = modeloTexto(p); return m ? m.split(/\s+/)[0] : ""; };
  // Gráfico de modelo em dois níveis (item 2.6): por modelo principal e, ao clicar num
  // modelo, FILTRA o painel por aquele modelo e abre as versões — o operador pode então
  // clicar numa versão para refinar o filtro. "Voltar" remove o filtro de modelo.
  function modeloVeiculo(corpo, processos, estado, aoAtualizar, aoSincronizar) {
    const ordenar = (n) => [...n.keys()].sort((a, b) => (n.get(b) - n.get(a)) || String(a).localeCompare(String(b), "pt-BR"));
    const limparModelo = () => { if (Array.isArray(estado.modelo)) estado.modelo.length = 0; };
    const exp = estado.modeloExpandido;
    if (exp != null) {
      // nível 2: versões do modelo escolhido (o painel já está filtrado por este modelo)
      const doModelo = processos.filter((p) => modeloPrincipal(p) === exp);
      const n = new Map();
      for (const p of doModelo) { const k = modeloTexto(p); n.set(k, (n.get(k) || 0) + 1); }
      const itens = ordenar(n).map((k) => ({ chave: k, nome: k === "" ? "(não preenchido)" : k, valor: n.get(k), ativa: casa(estado.modelo, k) }));
      const topo = el("div", { style: "display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap" });
      const voltar = el("button", { class: "botao claro", type: "button" }, "← Modelos");
      voltar.addEventListener("click", () => { estado.modeloExpandido = null; limparModelo(); if (aoSincronizar) aoSincronizar(); aoAtualizar(); });
      topo.append(voltar, el("strong", null, exp === "" ? "(não preenchido)" : exp), el("span", { class: "sub" }, "— filtrando; clique numa versão para refinar"));
      const cx = el("div");
      corpo.replaceChildren(topo, cx);
      G.barras(cx, itens, doModelo.length, (k) => { alterna(estado.modelo, k); if (aoSincronizar) aoSincronizar(); aoAtualizar(); });
      return;
    }
    // nível 1: por modelo principal (clique filtra o painel por aquele modelo e abre as versões)
    const n = new Map();
    for (const p of processos) { const k = modeloPrincipal(p); n.set(k, (n.get(k) || 0) + 1); }
    const chaves = ordenar(n);
    const LIM = 12, verTodos = !!estado._modeloVerTodos;
    const mostra = verTodos ? chaves : chaves.slice(0, LIM);
    const itens = mostra.map((k) => ({ chave: k, nome: k === "" ? "(não preenchido)" : k, valor: n.get(k) }));
    const cx = el("div");
    corpo.replaceChildren(cx);
    G.barras(cx, itens, processos.length, (k) => { estado.modeloExpandido = k; limparModelo(); if (aoSincronizar) aoSincronizar(); aoAtualizar(); });
    if (chaves.length > LIM) {
      const mais = el("button", { class: "botao claro", type: "button", style: "margin-top:8px" }, verTodos ? "▲ ver menos" : `▼ ver todos (${chaves.length})`);
      mais.addEventListener("click", () => { estado._modeloVerTodos = !verTodos; aoAtualizar(); });
      corpo.append(mais);
    }
  }
  /* detalhe de uma célula de matriz (vistorias/análises): lista os registros clicados */
  function detalheRegistros(container, registros, titulo, rotData, rotPessoa, limparFn) {
    const limpar = el("button", { class: "botao claro", type: "button" }, "Limpar seleção");
    limpar.addEventListener("click", limparFn);
    container.replaceChildren(el("p", null, titulo), limpar);
    if (!registros.length) return;
    const tabela = el("table", { class: "dados" });
    const cab = el("tr"); for (const c of ["Protocolo", rotData, rotPessoa]) cab.append(el("th", { scope: "col" }, c));
    tabela.appendChild(el("thead")).append(cab);
    const corpo = tabela.appendChild(el("tbody"));
    const LIM = 300, mostra = registros.length > LIM ? [...registros].sort((a, b) => b.data.localeCompare(a.data)).slice(0, LIM) : registros;
    if (mostra !== registros) container.append(el("p", { class: "sub" }, `Aqui aparecem os ${LIM} mais recentes; a lista de processos traz todos.`));
    for (const r of mostra) { const tr = el("tr"); tr.append(el("td", null, r.protocolo), el("td", null, dataBr(r.data)), el("td", null, r.pessoa || "Não informado")); corpo.append(tr); }
    const rolagem = el("div", { class: "rolagem" }); rolagem.append(tabela);
    container.append(rolagem);
  }

  /* exportação: CSV + PDF lado a lado no cabeçalho dos cartões de lista */
  function botoesExportar() {
    const csv = el("button", { class: "botao", type: "button" }, "Exportar CSV");
    const pdf = el("button", { class: "botao claro", type: "button" }, "Exportar PDF");
    const grupo = el("div", { class: "exportar-grupo" }); grupo.append(csv, pdf);
    return { csv, pdf, grupo };
  }
  // Filtros em uso, em texto, para o cabeçalho do PDF ("Estado: DF, GO", "Período: ...", "Busca: ...").
  function resumoFiltros(estado, extras) {
    const out = [];
    for (const id in (estado._multi || {})) {
      const c = estado._multi[id];
      if (c && c.arr && c.arr.length) out.push(`${c.rotulo}: ${c.arr.map((v) => c.rotDe(v)).join(", ")}`);
    }
    if (estado.dataDe || estado.dataAte) out.push(`Período: ${estado.dataDe ? dataBr(estado.dataDe) : "início"} a ${estado.dataAte ? dataBr(estado.dataAte) : "hoje"}`);
    if (estado.recorte) out.push(estado.recorte === "comTarefa" ? "Só com tarefa no SIGA" : "Sem finalizados e negados");
    for (const k of selecoesAtivas(estado)) out.push(`${SELECOES[k].rotulo}: ${rotuloCelula(estado[k])}`);
    if (estado.busca) out.push(`Busca: "${estado.busca}"`);
    return out.concat(extras || []);
  }

  /* filtros (barra) */
  // Fábrica de filtros de múltipla seleção, reutilizável (barra dos dashboards e página de Oficinas).
  // `w` é o container onde cada campo é anexado; os controles ficam em `estado._multi[id]`.
  // Devolve `campoMulti` (cria um campo) e `fecharPopovers` (fecha os popovers abertos).
  // `ajudaDe(id)` (opcional) devolve de onde vem a informação do filtro; com ela o nome do campo ganha um "?".
  // chave de comparação de textos de classificação: sem acento, maiúsculas e pontuação viram espaço
  const chaveSeg = (s) => GS.semAcento(String(s)).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
  function criadorMulti(w, estado, aoMudar, ajudaDe) {
    garantirEstiloMulti();
    if (!estado._multi) estado._multi = {};
    const popovers = [];
    const fecharPopovers = (menos) => { for (const p of popovers) if (p !== menos) p.fechar(); };
    // Campo da barra: nome (com o "?") e controle. O label aponta para o controle pelo id; o "?" não o aciona.
    function rotularCampo(id, rotulo, controle, classe) {
      controle.id = "filtro-" + id;
      const lab = el("label", { class: "campo" + (classe ? " " + classe : ""), for: controle.id });
      const nome = el("span", { class: "campo-nome" }, rotulo);
      const fonte = ajudaDe && ajudaDe(id);
      if (fonte) { nome.append(botaoAjuda(rotulo, fonte, () => fecharPopovers())); if (!controle.hasAttribute("aria-label")) controle.setAttribute("aria-label", rotulo); }
      lab.append(nome);
      return lab;
    }
    // `arr` é o array do estado, mutado no lugar; o 1º par ["", "Todos"] é só o rótulo do "sem filtro".
    // `aoAlterar` (opcional) roda a cada mudança, antes do aoMudar (ex.: Estado recompõe Cidade).
    function campoMulti(id, rotulo, pares, arr, aoAlterar, grupos) {
      const cx = el("div", { class: "multi" });
      const botao = el("button", { type: "button", class: "multi-botao", "aria-haspopup": "true", "aria-expanded": "false" });
      const lab = rotularCampo(id, rotulo, botao, "campo-multi");
      const pop = el("div", { class: "multi-pop", role: "group", "aria-label": rotulo });
      pop.hidden = true;
      const listaOpc = el("div", { class: "multi-lista" });
      let opcoesAtuais = [];
      const todosOpc = el("button", { type: "button", class: "multi-limpar" }, "Selecionar todos");
      todosOpc.addEventListener("click", () => { arr.length = 0; for (const [v] of opcoesAtuais) arr.push(v); sincroniza(); if (aoAlterar) aoAlterar(); aoMudar(); });
      const limparOpc = el("button", { type: "button", class: "multi-limpar" }, "Limpar");
      limparOpc.addEventListener("click", () => { arr.length = 0; sincroniza(); if (aoAlterar) aoAlterar(); aoMudar(); });
      const acoesOpc = el("div", { class: "multi-acoes" }); acoesOpc.append(todosOpc, limparOpc);
      // grupos (classificações): marca ou desmarca de uma vez as opções do grupo que existem nesta lista
      for (const g of grupos || []) {
        const bt = el("button", { type: "button", class: "multi-limpar", title: g.dica || g.rotulo }, g.rotulo);
        bt.addEventListener("click", () => {
          const membros = opcoesAtuais.map(([v]) => v).filter((v) => g.chaves.includes(chaveSeg(v)));
          const tudo = membros.length > 0 && membros.every((v) => arr.includes(v));
          if (tudo) { for (let i = arr.length - 1; i >= 0; i--) if (membros.includes(arr[i])) arr.splice(i, 1); }
          else for (const v of membros) if (!arr.includes(v)) arr.push(v);
          sincroniza(); if (aoAlterar) aoAlterar(); aoMudar();
        });
        acoesOpc.append(bt);
      }
      pop.append(listaOpc, acoesOpc);
      let caixas = [];
      // Monta as caixas a partir dos pares. O 1º par é o rótulo "Todos/Todas" (sentinela "" ou "*");
      // Status SGA tem "" como valor legítimo ("(não preenchido)") — por isso só descartamos o 1º.
      let chaveOpcoes = null;
      function montar(novosPares) {
        const opcoes = novosPares.slice(1);
        for (const k of arr) if (!opcoes.some(([v]) => v === k)) opcoes.push([k, k === "" ? "(não preenchido)" : k]);
        // Os filtros se recompõem a cada mudança (filtros interligados): se as opções não mudaram,
        // só sincroniza as marcações — não redesenha a lista aberta (mantém rolagem e foco).
        const chave = JSON.stringify(opcoes);
        if (chave === chaveOpcoes) { sincroniza(); return; }
        chaveOpcoes = chave;
        opcoesAtuais = opcoes;
        caixas = [];
        const linhas = opcoes.map(([v, t]) => {
          const cb = el("input", { type: "checkbox" }); cb.value = v; cb.checked = arr.includes(v); cb._rot = t;
          cb.addEventListener("change", () => {
            const i = arr.indexOf(v);
            if (cb.checked && i < 0) arr.push(v); else if (!cb.checked && i >= 0) arr.splice(i, 1);
            rotular(); if (aoAlterar) aoAlterar(); aoMudar();
          });
          const ol = el("label", { class: "multi-opc" }); ol.append(cb, el("span", null, t));
          caixas.push(cb); return ol;
        });
        listaOpc.replaceChildren(...linhas);
        rotular();
      }
      function rotular() {
        const rotDe = (v) => { const c = caixas.find((cb) => cb.value === v); return c ? c._rot : v; };
        botao.textContent = arr.length === 0 ? "Todos" : arr.length === 1 ? rotDe(arr[0]) : `${arr.length} selecionados`;
        botao.classList.toggle("ativo", arr.length > 0);
        botao.setAttribute("aria-label", `${rotulo}: ${arr.length === 0 ? "todos" : arr.length + " selecionados"}`);
      }
      function sincroniza() { for (const cb of caixas) cb.checked = arr.includes(cb.value); rotular(); }
      const ctrl = { fechar: () => { pop.hidden = true; botao.setAttribute("aria-expanded", "false"); }, sincroniza, recompor: montar,
                     rotulo, arr, rotDe: (v) => { const c = caixas.find((cb) => cb.value === v); return c ? c._rot : v; } };
      botao.addEventListener("click", () => { const abrir = pop.hidden; fecharPopovers(ctrl); pop.hidden = !abrir; botao.setAttribute("aria-expanded", String(abrir)); });
      montar(pares);
      popovers.push(ctrl);
      estado._multi[id] = ctrl;
      cx.append(botao, pop); lab.append(cx); w.append(lab);
    }
    return { campoMulti, fecharPopovers, rotularCampo };
  }
  // "?" ao lado do nome do filtro: abre um quadro com a planilha, a aba e o campo de onde vem a informação.
  let fecharAjuda = () => {};
  function botaoAjuda(rotulo, fonte, aoAbrir) {
    const b = el("button", { type: "button", class: "ajuda-botao", "aria-label": "De onde vem: " + rotulo, "aria-haspopup": "dialog", "aria-expanded": "false", title: "De onde vem esta informação" }, "?");
    b.addEventListener("click", () => {
      const aberto = b.getAttribute("aria-expanded") === "true";
      fecharAjuda(); aoAbrir();
      if (aberto) return;
      const q = el("div", { class: "ajuda-quadro", role: "dialog", "aria-label": "De onde vem: " + rotulo, tabindex: "-1" });
      q.append(el("strong", null, rotulo));
      for (const f of fonte.de) {
        if (f.quando) q.append(el("p", { class: "ajuda-quando" }, f.quando));
        const dl = el("dl");
        for (const [t, v] of [["Planilha", f.planilha], ["Aba", f.aba], ["Campo", f.campo + " (coluna " + f.coluna + ")"]]) dl.append(el("dt", null, t), el("dd", null, v));
        q.append(dl);
      }
      if (fonte.obs) q.append(el("p", { class: "ajuda-obs" }, fonte.obs));
      b.closest(".filtros").append(q);
      // abaixo do "?" e sempre dentro da janela; sem espaço embaixo, abre para cima
      const r = b.getBoundingClientRect(), altura = q.offsetHeight, abaixo = window.innerHeight - r.bottom - 18;
      q.style.left = Math.max(12, Math.min(r.left - 12, document.documentElement.clientWidth - q.offsetWidth - 12)) + "px";
      if (altura > abaixo && r.top > abaixo) { q.style.maxHeight = r.top - 18 + "px"; q.style.top = Math.max(12, r.top - 6 - altura) + "px"; }
      else { q.style.maxHeight = abaixo + "px"; q.style.top = r.bottom + 6 + "px"; }
      b.setAttribute("aria-expanded", "true");
      const fora = (ev) => { if (!q.contains(ev.target) && ev.target !== b) fecharAjuda(); };
      const tecla = (ev) => { if (ev.key === "Escape") { fecharAjuda(); b.focus(); } };
      const rolou = () => fecharAjuda();
      fecharAjuda = () => {
        q.remove(); b.setAttribute("aria-expanded", "false"); fecharAjuda = () => {};
        document.removeEventListener("mousedown", fora); document.removeEventListener("keydown", tecla);
        window.removeEventListener("scroll", rolou); window.removeEventListener("resize", rolou);
      };
      document.addEventListener("mousedown", fora); document.addEventListener("keydown", tecla);
      window.addEventListener("scroll", rolou); window.addEventListener("resize", rolou);
      q.focus({ preventScroll: true });
    });
    return b;
  }
  function construirFiltros(cfg, dados, estado, aoMudar) {
    const sec = el("section", { class: "filtros", "aria-label": "Filtros" });
    const w = el("div", { class: "largura" });
    const selects = {};
    estado._multi = {};
    const { campoMulti, fecharPopovers, rotularCampo } = criadorMulti(w, estado, aoMudar, (id) => GS.fonteFiltro(cfg, id));
    function campoSelect(id, rotulo, pares, valorAtual, onChange) {
      const s = el("select");
      const lab = rotularCampo(id, rotulo, s);
      s.replaceChildren(...pares.map(([v, t]) => el("option", { value: v }, t)));
      s.value = valorAtual === null ? "*" : valorAtual;
      s.addEventListener("change", onChange || aoMudar);
      lab.append(s); selects[id] = s; w.append(lab);
    }
    function campoData(id, rotulo, valorAtual, onChange) {
      const inp = el("input", { type: "date", min: "2015-01-01", max: "2099-12-31" });
      const lab = rotularCampo(id, rotulo, inp);
      inp.value = valorAtual || "";
      inp.addEventListener("change", onChange || aoMudar);
      lab.append(inp); selects[id] = inp; w.append(lab);
    }
    // 3.1 — opções dependentes do período: só entram valores que têm processo no período (De/Até)
    // escolhido. dcampoFiltro acompanha o "Data por" do gerencial; nos demais é fixo (cfg.dataCampo).
    const ordPt = (a, b) => a.localeCompare(b, "pt-BR");
    const dcampoFiltro = () => cfg.dataCampo || estado.dataCampo || "abertura";
    // Filtros interligados: ao montar as opções de um filtro, `baseFaceta` guarda os processos que passam
    // por TODOS os outros filtros (período, busca, cartões e os demais campos) — só ele mesmo fica de fora.
    let baseFaceta = null;
    const noPeriodo = () => {
      if (baseFaceta) return baseFaceta;
      const dc = dcampoFiltro(), de = estado.dataDe, ate = estado.dataAte;
      if ((!de && !ate) || selecoesAtivas(estado).length) return dados.processos;
      return dados.processos.filter((p) => { const v = p[dc] || ""; return (!de || v >= de) && (!ate || v <= ate); });
    };
    const distintosPer = (chave) => [...new Set(noPeriodo().map((p) => (p[chave] == null ? "" : String(p[chave]))))].sort(ordPt);
    const distintoPer = (chave) => distintosPer(chave).filter(Boolean);
    // filtros multivalorados cujas opções seguem o período; recompostos quando De/Até (ou "Data por") mudam.
    const dinamicos = [];
    const multiDin = (id, rotulo, paresFn, arr, aoAlterar) => { dinamicos.push({ id, paresFn, arr }); campoMulti(id, rotulo, paresFn(), arr, aoAlterar); };
    // Hierarquia Estado -> Cidade: as cidades seguem a(s) UF(s) selecionada(s) E o período.
    const cidadesDisponiveis = () => {
      const base0 = noPeriodo();
      const base = temFil(estado.uf) ? base0.filter((p) => casa(estado.uf, p.uf || "")) : base0;
      // inclui "" = cidade não preenchida (vai por último), para o filtro e o gráfico "Por cidade" poderem usá-la
      const lista = [...new Set(base.map((p) => (p.cidade == null ? "" : String(p.cidade))))].sort(ordPt);
      return lista[0] === "" ? lista.slice(1).concat("") : lista;
    };
    const paresCidade = () => [["*", "Todas"], ...cidadesDisponiveis().map((c) => [c, c === "" ? "(não preenchido)" : c])];
    const atualizarCidades = () => {
      const disp = new Set(cidadesDisponiveis());
      for (let i = estado.cidade.length - 1; i >= 0; i--) if (!disp.has(estado.cidade[i])) estado.cidade.splice(i, 1);
      if (estado._multi.cidade) estado._multi.cidade.recompor(paresCidade());
    };
    // Recompõe TODOS os filtros dinâmicos (inclui cidade) para o período atual, tirando da seleção
    // os valores que deixaram de existir no período. Chamado quando o período (De/Até/"Data por") muda.
    const atualizarDinamicos = () => {
      for (const d of dinamicos) {
        const pares = d.paresFn();
        const disp = new Set(pares.map(([v]) => v));
        if (Array.isArray(d.arr)) for (let i = d.arr.length - 1; i >= 0; i--) if (!disp.has(d.arr[i])) d.arr.splice(i, 1);
        if (estado._multi[d.id]) estado._multi[d.id].recompor(pares);
      }
      atualizarCidades();
    };
    const aoMudarComDin = () => { lerFiltros(estado, cfg); atualizarDinamicos(); aoMudar(); };
    estado._recomporCidades = atualizarDinamicos;   // sincFiltros e mudanças de UF/período recompõem tudo
    // Recompõe as opções de cada filtro pelo que sobra com os OUTROS filtros aplicados. Não tira nada da
    // seleção (o que já foi marcado continua marcado, mesmo sem processos). Chamado a cada atualização da tela.
    const semEste = (id) => aplicarFiltros(dados.processos, cfg, dados, Object.assign({}, estado, { [id]: [] }, id === "fsga" ? { _comExclusivos: true } : null));
    estado._recomporFacetas = () => {
      const recompor = (id, paresFn) => {
        if (!estado._multi[id]) return;
        baseFaceta = semEste(id);
        try { estado._multi[id].recompor(paresFn()); } finally { baseFaceta = null; }
      };
      for (const d of dinamicos) recompor(d.id, d.paresFn);
      recompor("cidade", paresCidade);
    };
    if (cfg.modelo === "geral") {
      const setorPresentes = () => new Set(noPeriodo().map((p) => p.setor));
      const paresSetor = () => { const pres = setorPresentes(); return [["", "Todos"], ...(dados.listas.setores || []).filter((s) => pres.has(s)).map((s) => [s, s])]; };
      multiDin("setor", "Setor", paresSetor, estado.setor);
      multiDin("fsiga", "Status SIGA", () => [["*", "Todos"], ...distintosPer("statusSiga").map((s) => [s, vazio(s)])], estado.fsiga);
      multiDin("fsga", "Status SGA", () => [["*", "Todos"], ...distintosPer("statusSga").map((s) => [s, vazio(s)])], estado.fsga);
      multiDin("cobertura", "Tipo de evento", () => [["", "Todas"], ...distintoPer("cobertura").map((s) => [s, s])], estado.cobertura);
      // Competência = coluna AJ da aba SGA (mês do comunicado), mais recente primeiro
      multiDin("competencia", "Competência", () => [["", "Todas"], ...distintoPer("competencia").reverse().map((c) => [c, rotuloCompetencia(c)])], estado.competencia);
      campoMulti("cidade", "Cidade", paresCidade(), estado.cidade);
    } else {
      const listaPessoas = dados.listas[cfg.pessoas] || [];
      const pessoasPresentes = () => new Set(noPeriodo().map((p) => norm(pessoaDe(p, cfg))));
      const paresPessoa = () => {
        // base do SGA: todas as pessoas que aparecem nos processos (inclui o "(sem ...)")
        if (dados.baseSga) return [["", "Todos"], ...[...new Set(noPeriodo().map((p) => pessoaDe(p, cfg)))].sort(ordPt).map((n) => [n, n])];
        const pres = pessoasPresentes(); return [["", "Todos"], ...listaPessoas.filter((nm) => pres.has(norm(nm))).map((p) => [p, p])];
      };
      multiDin("pessoa", cfg.rotuloPessoa || cfg.rotulo.replace(/e?s$/, ""), paresPessoa, estado.pessoa);
      if (cfg.modelo === "pendencia") {
        // Situação/Pendência saíram da barra: Situação não existe ao vivo e Pendência
        // já é filtrada pelos cartões (Atrasados/Em dia/Concluídos) no topo.
        multiDin("fsga", "Status SGA", () => [["*", "Todos"], ...distintosPer("statusSga").map((s) => [s, s === "" ? "(não preenchido)" : s])], estado.fsga);
        multiDin("evento", "Evento", () => [["", "Todos"], ...distintoPer("evento").map((s) => [s, s])], estado.evento);
        multiDin("cobertura", "Tipo de evento", () => [["", "Todas"], ...distintoPer("cobertura").map((s) => [s, s])], estado.cobertura);
        campoMulti("cidade", "Cidade", paresCidade(), estado.cidade);
      } else if (cfg.modelo === "regulacao") {
        const listaRegAna = dados.listas.reguladoresAnalistas || [];
        const regAnaPresentes = () => new Set(noPeriodo().map((p) => norm(p.reguladorAnalista)));
        const paresRegAna = () => {
          if (dados.baseSga) return [["", "Todos"], ...[...new Set(noPeriodo().map((p) => norm(p.reguladorAnalista)).filter(Boolean))].sort(ordPt).map((n) => [n, n])];
          const pres = regAnaPresentes(); return [["", "Todos"], ...listaRegAna.filter((nm) => pres.has(norm(nm))).map((p) => [p, p])];
        };
        multiDin("reguladorAnalista", "Reg. analista", paresRegAna, estado.reguladorAnalista);
        multiDin("fsiga", "Status SIGA", () => [["*", "Todos"], ...distintosPer("statusSiga").map((s) => [s, vazio(s)])], estado.fsiga);
        multiDin("fsga", "Status SGA", () => [["*", "Todos"], ...distintosPer("statusSga").map((s) => [s, s === "" ? "(não preenchido)" : s])], estado.fsga);
        campoMulti("cidade", "Cidade", paresCidade(), estado.cidade);
      }
    }
    // filtros comuns: Estado + Tarefa (também seguem o período)
    const ufsList = () => distintoPer("uf");
    if (ufsList().length) multiDin("uf", "Estado", () => [["", "Todos"], ...ufsList().map((u) => [u, u])], estado.uf, atualizarCidades);
    const tarefasList = () => cfg.etapa
      ? [...new Set(noPeriodo().flatMap((p) => [tarefaBI(p, cfg), casa(estado.tarefa, p.tarefa) ? p.tarefa : ""]).filter(Boolean))].sort(ordPt)
      : distintoPer("tarefa");
    if (tarefasList().length) multiDin("tarefa", "Tarefa", () => [["", "Todas"], ...tarefasList().map((t) => [t, t])], estado.tarefa);
    // data: analistas=comunicado, reguladores/consultores=autorização; gerencial escolhe entre as duas.
    // Mudar o período (ou "Data por") recompõe as opções dos filtros (aoMudarComDin -> atualizarDinamicos).
    const NOMES_DATA = { dataComunicado: "comunicado", dataAutorizado: "autorização", dataEvento: "evento", abertura: "abertura" };
    if (!cfg.dataCampo) campoSelect("dataCampo", "Data por", [["dataComunicado", "Data comunicado"], ["dataAutorizado", "Data autorização"], ["dataEvento", "Data evento"]], estado.dataCampo, aoMudarComDin);
    const rotD = cfg.dataCampo ? (NOMES_DATA[cfg.dataCampo] || "") : "";
    campoData("dataDe", "De" + (rotD ? " (" + rotD + ")" : ""), estado.dataDe, aoMudarComDin);
    campoData("dataAte", "Até", estado.dataAte, aoMudarComDin);
    const busca = el("input", { type: "search", placeholder: "protocolo, nome, terceiro ou placa" });
    busca.value = estado.busca || "";
    const labB = rotularCampo("busca", "Buscar", busca); labB.append(busca); w.append(labB);
    selects.busca = busca;
    let timer = 0;
    busca.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(aoMudar, 180); });
    // Consultores: filtro por Oficina. A lista é a UNIÃO das oficinas do SIGA (p.oficina) e do
    // SGA (p.oficinaSga); casar em qualquer um dos lados (ver aplicarFiltros) mostra todos os
    // processos vinculados à oficina, mesmo os divergentes (vinculados só em um dos sistemas).
    if (cfg.chave === "consultores") {
      const oficinasList = () => [...new Set(noPeriodo().map(fantasiaOficina).filter(Boolean))].sort(ordPt);
      if (oficinasList().length) multiDin("oficina", "Oficina", () => [["", "Todas"], ...oficinasList().map((o) => [o, o])], estado.oficina);
    }
    const limpar = el("button", { class: "botao claro", type: "button" }, "Limpar filtros");
    limpar.addEventListener("click", () => {
      for (const k of CAMPOS_MULTI) if (Array.isArray(estado[k])) estado[k].length = 0;
      Object.assign(estado, { situacao: null, pend: "", statusRegulacao: "", busca: "", dataDe: "", dataAte: "",
                              soDivergente: false, semParticipacao: false, negadoSemMotivo: false, semOrcamentista: false, semAnalista: false, semAutorizacao: false, oficinaDivergente: false, semDataEntradaOficina: false, semDataInicioReparo: false, semDataEntregaVeiculo: false, oficinaSemConsultor: false, soEtapa: false, soAtrasados: false, soVidros: false, analiseFiltro: null, fexcl: "", recorte: "", vistoriaFiltro: null, regularizacaoFiltro: null, analiseDiaFiltro: null, analiseOrcFiltro: null, _expandir: {}, modeloExpandido: null, _modeloVerTodos: false });
      for (const id in estado._multi) estado._multi[id].sincroniza();
      for (const k in selects) { const s = selects[k]; if (s.tagName === "INPUT") s.value = ""; }
      aoMudar();
    });
    w.append(limpar);
    sec.append(w);
    estado._selects = selects;
    const fecharFora = (ev) => { if (!sec.isConnected) { document.removeEventListener("mousedown", fecharFora); return; } if (!ev.target.closest(".campo-multi")) fecharPopovers(); };
    document.addEventListener("mousedown", fecharFora);
    return sec;
  }
  function lerFiltros(estado, cfg) {
    // Os campos multivalorados (setor, status, cidade, evento, pessoa, tarefa, etc.) já são
    // escritos no estado pelos próprios popovers de seleção. Aqui só lemos os campos nativos.
    const s = estado._selects; if (!s) return;
    if (s.dataCampo) estado.dataCampo = s.dataCampo.value;
    if (s.dataDe) estado.dataDe = s.dataDe.value;
    if (s.dataAte) estado.dataAte = s.dataAte.value;
    estado.busca = s.busca.value.trim();
  }
  // Etapa (ex.: vistoria inicial dos reguladores) — agrupa várias tarefas.
  // Devolve o rótulo curto da tarefa dentro da etapa, ou "" se o processo não está na etapa.
  function etapaChave(p, cfg) {
    if (!cfg || !cfg.etapa) return "";
    const t = GS.semAcento(p.tarefa || "");
    if (!t) return "";
    for (const [chave, rot] of cfg.etapa.chaves) if (t.includes(chave)) return rot;
    return "";
  }
  const naEtapa = (p, cfg) => !!etapaChave(p, cfg);
  // Tarefa "de BI": no setor com etapa (reguladores), as tarefas da etapa — vistoria inicial,
  // comunicar autorização e analisar necessidade de carro reserva — contam como uma só: "Vistoria inicial".
  function tarefaBI(p, cfg) {
    if (cfg && cfg.etapa && naEtapa(p, cfg)) return cfg.etapa.rotulo;
    return tarefaUnica(p.tarefa, cfg);
  }
  // Mesma tarefa com nomes diferentes no SIGA conta como uma só (ex.: "Verificar Pendencia" nos reguladores).
  function tarefaUnica(t, cfg) { return (cfg && cfg.tarefasIguais && cfg.tarefasIguais[statusNorm(t || "")]) || t || ""; }
  // Colunas da lista: as marcadas com soComTarefa só aparecem quando essa tarefa está no filtro.
  const colunasVisiveis = (cfg, estado) => cfg.colunas.filter((c) => !c.soComTarefa || [].concat(estado.tarefa || []).some((t) => tarefaUnica(t, cfg) === c.soComTarefa));

  // identificação da análise na aba SGA (chaveProcesso do servidor): protocolo SGA | tipo | nome
  const chaveSga = (p) => [p.protocoloSga, p.cobertura, p.nome].map((v) => norm(v).toUpperCase().replace(/\s+/g, " ")).join("|");

  /* Análises, vistorias e regularizações são registros ligados ao processo pelo protocolo (chave do SGA ou protocolo SIGA). A célula
     (ou o total) marcada nesses cards filtra o painel todo, e eles seguem os filtros e os cliques dos outros cards. */
  const SELECOES = {   // campo do estado com a célula marcada -> registros e nome no resumo de filtros (PDF)
    vistoriaFiltro: { lista: "vistorias", rotulo: "Vistorias iniciais" },
    regularizacaoFiltro: { lista: "regularizacoes", rotulo: "Regularizações" },
    analiseDiaFiltro: { lista: "analises", rotulo: "Análises por dia" },
    analiseOrcFiltro: { lista: "analisesOrc", rotulo: "Análises por orçamentista" },
    analiseFiltro: { lista: "analises", rotulo: "Análises por mês" },
  };
  const selecoesAtivas = (estado) => Object.keys(SELECOES).filter((k) => estado[k]);
  const pessoaRegistro = (r) => r.pessoa || "Não informado";
  // marcação: { data ou mes, pessoa }; nos totais falta o lado que foi somado
  const naCelula = (r, f) => (!f.mes || r.data.slice(0, 7) === f.mes) && (!f.data || r.data === f.data) && (!f.pessoa || pessoaRegistro(r) === f.pessoa);
  const rotuloCelula = (f) => [f.data ? dataBr(f.data) : f.mes ? f.mes.slice(5, 7) + "/" + f.mes.slice(0, 4) : "todos os meses", f.pessoa || "todos"].join(" · ");
  const registroNoPeriodo = (r, estado) => (!estado.dataDe || r.data >= estado.dataDe) && (!estado.dataAte || r.data <= estado.dataAte);

  // total de processos sem nenhum filtro (para saber se algum filtro está valendo)
  const totaisSemFiltro = new WeakMap();
  const totalSemFiltro = (dados, cfg) => {
    if (!totaisSemFiltro.has(dados)) totaisSemFiltro.set(dados, aplicarFiltros(dados.processos, cfg, dados, {}).length);
    return totaisSemFiltro.get(dados);
  };
  // Registros de um card com todos os filtros aplicados, menos a célula marcada nele mesmo (que só fica em destaque).
  // O período usa a data do registro, e não a do processo.
  const comRegistro = new WeakMap();
  function registrosDoCard(dados, cfg, estado, campo) {
    let base = comRegistro.get(dados);
    if (!base) {
      const chaves = new Set();
      for (const s of Object.values(SELECOES)) for (const r of dados[s.lista] || []) chaves.add(norm(r.protocolo));
      const processos = dados.processos.filter((p) => chaves.has(chaveSga(p)) || chaves.has(norm(p.protocoloSiga)));
      comRegistro.set(dados, base = { processos, total: aplicarFiltros(processos, cfg, dados, {}).length });
    }
    const todos = [...new Map((dados[SELECOES[campo].lista] || []).map((r) => [r.protocolo + "|" + r.data + "|" + r.pessoa, r])).values()];
    let registros = todos.filter((r) => registroNoPeriodo(r, estado));
    const passam = aplicarFiltros(base.processos, cfg, dados, Object.assign({}, estado, { [campo]: null, _semPeriodo: true }));
    if (passam.length !== base.total) {
      const ok = new Set();
      for (const p of passam) { ok.add(chaveSga(p)); if (norm(p.protocoloSiga)) ok.add(norm(p.protocoloSiga)); }
      registros = registros.filter((r) => ok.has(norm(r.protocolo)));
    }
    return { registros, todos, restrito: registros.length < todos.length };
  }

  function aplicarFiltros(processos, cfg, dados, estado) {
    // placa digitada com hífen ou espaço (ABC-1234, ABC 1D23) vale igual à digitada junta
    const termo = GS.semAcento(estado.busca || "").replace(/^([A-Z]{3})[- ](\d[A-Z0-9]{0,3})$/, "$1$2");
    const dcampo = cfg.dataCampo || estado.dataCampo || "abertura";   // qual data o De/Até usa
    // células marcadas nos cards de análises e vistorias: passam só os processos desses registros
    const selecoes = selecoesAtivas(estado).map((k) => new Set((dados[SELECOES[k].lista] || [])
      .filter((r) => registroNoPeriodo(r, estado) && naCelula(r, estado[k])).map((r) => norm(r.protocolo))));
    const semEncerrados = !!estado._semEncerrados && temFil(estado.tarefa) && [].concat(estado.tarefa).every((x) => estado._semEncerrados.includes(x));
    const usaPeriodo = !selecoes.length && !estado._semPeriodo;   // com célula marcada, o período já valeu na data do registro
    // Com a base do SGA (Sinistro e quem vê o Sinistro) nada fica de fora sem filtro.
    const excluiExclusivos = cfg.modelo !== "geral" && !(dados && dados.baseSga) && !estado._comExclusivos;
    return processos.filter((p) => {
      if (selecoes.length) { const k = chaveSga(p), s = norm(p.protocoloSiga); if (!selecoes.every((c) => c.has(k) || c.has(s))) return false; }
      // Status exclusivos do SGA (EXCLUIR/ONLINE/NOTIFICADO): sem a base do SGA ficam fora por padrão e entram
      // quando o card "Status exclusivos do SGA" é clicado (estado.fexcl) ou quando escolhidos no Status SGA.
      if (estado.fexcl) { if (statusExclusivoDe(p) !== estado.fexcl) return false; }
      else if (excluiExclusivos && ehStatusExclusivo(p) && !(temFil(estado.fsga) && casa(estado.fsga, p.statusSga))) return false;
      else if (!estado._comExclusivos && ehExcluir(p) && !(temFil(estado.fsga) && casa(estado.fsga, p.statusSga))) return false;
      if (estado.recorte === "comTarefa" && !norm(p.tarefa)) return false;
      if (estado.recorte === "emAberto" && (p._concluido || p._negado)) return false;
      if (cfg.modelo === "geral" && temFil(estado.setor) && !casa(estado.setor, p.setor)) return false;
      // filtros de atributo (multivalorados) — valem em qualquer dashboard (gráfico, matriz ou seleção)
      if (temFil(estado.fsiga) && !casa(estado.fsiga, p.statusSiga)) return false;
      if (temFil(estado.fsga) && !casa(estado.fsga, p.statusSga)) return false;
      if (temFil(estado.evento) && !casa(estado.evento, p.evento || "")) return false;
      if (temFil(estado.cobertura) && !casa(estado.cobertura, p.cobertura || "")) return false;
      if (temFil(estado.marca) && !casa(estado.marca, p.marca || "")) return false;
      if (temFil(estado.modelo) && !casa(estado.modelo, modeloTexto(p))) return false;
      if (estado.soVidros && p.evento !== "VIDROS" && p.setor !== "VIDROS") return false;
      // modelo principal escolhido no gráfico de modelo (drill): filtra o painel por aquele modelo
      if (estado.modeloExpandido != null && modeloPrincipal(p) !== estado.modeloExpandido) return false;
      if (temFil(estado.uf) && !casa(estado.uf, p.uf || "")) return false;
      if (temFil(estado.cidade) && !casa(estado.cidade, p.cidade || "")) return false;
      if (temFil(estado.cooperativa) && !casa(estado.cooperativa, p.cooperativa || "")) return false;
      if (temFil(estado.competencia) && !casa(estado.competencia, p.competencia || "")) return false;
      if (temFil(estado.motivoNeg)) { if (!negadoEmAlgumSistema(p) || !casa(estado.motivoNeg, motivoDe(p))) return false; }
      if (estado.negadoSemMotivo && !negadoSemMotivo(p)) return false;
      if (temFil(estado.tarefa)) {
        const tn = cfg.etapa ? tarefaBI(p, cfg) : (p.tarefa || "");
        if (!casa(estado.tarefa, tn) && !casa(estado.tarefa, p.tarefa || "")) return false;
        // tarefa escolhida num card que não conta finalizados/negados: a lista mostra os mesmos processos do card
        if (semEncerrados && (p._concluido || p._negado)) return false;
      }
      if (usaPeriodo && estado.dataDe && (p[dcampo] || "") < estado.dataDe) return false;
      if (usaPeriodo && estado.dataAte && (p[dcampo] || "") > estado.dataAte) return false;
      if (estado.soDivergente && !divergente(p)) return false;
      if (estado.semParticipacao && (p.participacao || 0) > 0) return false;
      if (estado.semOrcamentista && !(norm(p.responsavel) === "" && !(GS.semAcento(p.tarefa).includes("ANALISE") && GS.semAcento(p.tarefa).includes("PROCESSO")))) return false;
      if (estado.semAnalista && (cfg.chave === "analistas" ? !!norm(p.analista) : !!norm(p.reguladorAnalista))) return false;
      if (estado.semAutorizacao && !(cfg.chave === "reguladores" ? semAutorizacaoRegulador(p) : semAutorizacaoVidros(p))) return false;
      if (estado.oficinaDivergente && !oficinaDivergente(p)) return false;
      if (estado.semDataEntradaOficina && !semDataEntradaOficina(p)) return false;
      if (estado.semDataInicioReparo && !semDataInicioReparo(p)) return false;
      if (estado.semDataEntregaVeiculo && !semDataEntregaVeiculo(p)) return false;
      if (estado.oficinaSemConsultor && !oficinaSemConsultor(p)) return false;
      if (temFil(estado.pessoa) && !casa(estado.pessoa, pessoaDe(p, cfg))) return false;
      if (cfg.modelo === "pendencia") {
        if (estado.situacao !== null && estado.situacao !== undefined && norm(p.situacao) !== estado.situacao) return false;
        if (estado.pend === "acao" && !["ATRASADO", "PREENCHER"].includes(pendencia(p, dados))) return false;
        else if (estado.pend && estado.pend !== "acao" && pendencia(p, dados) !== estado.pend) return false;
      }
      if (cfg.modelo === "regulacao") {
        if (temFil(estado.reguladorAnalista) && !casa(estado.reguladorAnalista, norm(p.reguladorAnalista))) return false;
        if (estado.soEtapa && cfg.etapa && !naEtapa(p, cfg)) return false;   // foco só na etapa (vistoria inicial)
      }
      if (estado.soAtrasados && !estaAtrasado(p, dados)) return false;
      if (termo) {
        // placa do SIGA e do SGA (processo encerrado só tem a do SGA), como está na planilha e sem separador
        const placas = [p.placaSiga, p.placaSga].map((v) => v || "");
        const alvo = GS.semAcento([p.protocoloSiga, p.protocoloSga, p.nome, p.nomeTerceiro, ...placas, ...placas.map((v) => v.replace(/[^A-Za-z0-9]/g, ""))].join(" "));
        if (!alvo.includes(termo)) return false;
      }
      // Oficina (consultores): casa pelo nome fantasia resolvido (cadastro OFICINAS via CNPJ,
      // senão oficina SGA/SIGA). O CNPJ unifica os lados, então pega o processo mesmo quando o
      // nome da oficina diverge entre SIGA e SGA.
      if (temFil(estado.oficina) && !casa(estado.oficina, fantasiaOficina(p))) return false;
      return true;
    });
  }

  /* ===================================================== INÍCIO (hero) */
  async function renderInicio(mount) {
    trilha(["Sinistro", "Início"]);
    mount.replaceChildren(carregando());
    await GS.DB.garantir();
    const r = GS.DB.resumo();
    const hero = el("section", { class: "hero" });
    const hw = el("div", { class: "largura" });
    const etq = el("span", { class: "etiqueta-hero" }); etq.append(el("span", null, "Grupo Support"), el("span", null, "· Rotina do sinistro"));
    const h1 = el("h1", { html: 'Painel do <em>sinistro</em>, tudo em um só lugar.' });
    const p = el("p", { class: "lede" }, "Dashboards e preenchimento dos setores de analistas, reguladores e consultores — no mesmo padrão visual da conferência e do acompanhamento, integrados em uma única página.");
    const acoes = el("div", { class: "acoes" });
    const alvoDash = dashVisiveis()[0] || "sinistro";
    const b1 = el("a", { class: "btn-hero cheio", href: "#/dashboard/" + alvoDash }); b1.append(el("span", null, "Ver dashboards"), svgIcone(ICONES.seta, "#2d350a", 16));
    acoes.append(b1);
    if (podeVer("reguladores")) acoes.append(el("a", { class: "btn-hero vazado", href: "#/dashboard/reguladores" }, "Reguladores (vistoria inicial)"));
    const nums = el("div", { class: "hero-nums" });
    const cel = (v, t) => { const n = el("div", { class: "n" }); n.append(el("b", null, v), el("span", null, t)); return n; };
    nums.append(cel(nf.format(r.total), "processos em aberto"));
    if (podeVer("analistas")) nums.append(cel(nf.format(r.porSetor.analistas), "com os analistas"));
    if (podeVer("reguladores")) nums.append(cel(nf.format(r.porSetor.reguladores), "com os reguladores"));
    if (podeVer("consultores")) nums.append(cel(nf.format(r.porSetor.consultores), "com os consultores"));
    nums.append(cel(nf.format(r.aPreencher), "a preencher"));
    hw.append(etq, h1, p, acoes, nums);
    hero.append(hw);

    // cartões de navegação
    const sec = el("section", { class: "hero-cartoes" });
    const sw = el("div", { class: "largura" });
    sw.append(el("h2", null, "Funcionalidades"));
    const grade = el("div", { class: "cartoes-grade" });
    const cartoes = [];
    if (podeVer("sinistro")) cartoes.push({ rota: "dashboard/sinistro", icone: "sinistro", titulo: "Dashboard · Sinistro", desc: GS.SETORES.sinistro.ledeDash, tags: ["Visão geral", "Matriz SIGA×SGA", "Negativas"] });
    for (const chave of GS.ORDEM_SETORES) {
      if (!podeVer(chave)) continue;
      const cfg = GS.SETORES[chave];
      cartoes.push({ rota: "dashboard/" + chave, icone: cfg.icone, titulo: "Dashboard · " + cfg.rotulo, desc: cfg.ledeDash, tags: ["Indicadores", "Gráficos", "Lista"] });
      if (GS.ORDEM_PREENCHIMENTO.includes(chave))
        cartoes.push({ rota: "preenchimento/" + chave, icone: "preencher", titulo: "Preenchimento · " + cfg.rotulo, desc: cfg.ledeForm, tags: ["Vistoria inicial", "Salvar", GS.FONTE.live ? "Sheets ao vivo" : "Sheets (em breve)"] });
    }
    for (const chave of dashVisiveis().filter((c) => GS.SETORES[c].comissao)) {
      const cfg = GS.SETORES[chave];
      cartoes.push({ rota: "dashboard/" + chave, icone: cfg.icone, titulo: "Dashboard · " + cfg.rotulo, desc: cfg.ledeDash, tags: ["Por mês", "Comissão", "Exportar"] });
    }
    cartoes.push({ rota: "oficinas", icone: "oficina", titulo: "Oficinas", desc: "Cadastro das oficinas homologadas — contato, consultor responsável, endereço, segmento e situação.", tags: ["Rede", "Consultor", "Busca"] });
    for (const c of cartoes) {
      const a = el("a", { class: "cartao-nav", href: "#/" + c.rota });
      const ic = el("div", { class: "ic" }); ic.append(svgIcone(ICONES[c.icone], "var(--verde-700)", 22));
      const tags = el("div", { class: "tags" }); for (const t of c.tags) tags.append(el("span", null, t));
      a.append(ic, el("h3", null, c.titulo), el("p", null, c.desc), tags, el("span", { class: "seta" }, "Abrir →"));
      grade.append(a);
    }
    sw.append(grade);
    sec.append(sw);
    mount.replaceChildren(hero, sec);
  }

  /* faixa de destaque dos atrasados (gerencial: acusa o setor; BIs: conta do setor) */
  function faixaAtraso(dados, cfg, estado, atualizar) {
    const atrasados = dados.processos.filter((p) => !ehStatusExclusivo(p) && estaAtrasado(p, dados));
    if (!atrasados.length) return null;
    const faixa = el("section", { class: "faixa-atraso", role: "alert" });
    const w = el("div", { class: "largura fa" });
    const esq = el("div", { class: "fa-esq" });
    esq.append(svgIcone(ICONES.atraso, "#fff", 22));
    const txt = el("div", { class: "fa-txt" });
    const btn = el("button", { type: "button", class: "fa-btn" });
    const rotBtn = () => { btn.textContent = estado.soAtrasados ? "Tirar filtro" : "Ver só atrasados"; btn.setAttribute("aria-pressed", String(!!estado.soAtrasados)); };
    const n = atrasados.length, plr = n === 1 ? "processo atrasado" : "processos atrasados";
    if (cfg.modelo === "geral") {
      const porSetor = new Map();
      for (const p of atrasados) porSetor.set(p.setor, (porSetor.get(p.setor) || 0) + 1);
      const top = [...porSetor.entries()].sort((a, b) => b[1] - a[1]);
      txt.append(el("b", null, `${nf.format(n)} ${plr}`),
                 el("span", null, `Setor mais crítico: ${top[0][0]} (${nf.format(top[0][1])}). Bom cobrar os responsáveis.`));
      const chips = el("div", { class: "fa-chips" });
      for (const [s, q] of top) {
        const c = el("button", { type: "button", class: "fa-chip", "aria-label": `${s}: ${q} atrasados. Filtrar` });
        c.append(el("b", null, s), el("span", null, nf.format(q)));
        aoAtivar(c, () => { porArr(estado.setor, s); estado.soAtrasados = true; if (estado._multi && estado._multi.setor) estado._multi.setor.sincroniza(); rotBtn(); atualizar(); });
        chips.append(c);
      }
      txt.append(chips);
    } else {
      txt.append(el("b", null, `${nf.format(n)} ${plr}${dados.baseSga ? "" : " neste setor"}`),
                 el("span", null, "Precisam de ação imediata — destaque para cobrança."));
    }
    esq.append(txt);
    rotBtn();
    btn.addEventListener("click", () => { estado.soAtrasados = !estado.soAtrasados; rotBtn(); atualizar(); });
    w.append(esq, btn); faixa.append(w);
    return faixa;
  }

  // Clique numa matriz: a célula filtra pelos dois lados; o total da linha ou da coluna, só por aquele lado (o outro vem
  // undefined e fica como está). Clicar de novo no que está marcado devolve os filtros de antes do clique.
  // `limite(a)`: matriz que não conta todos os processos da tela; o recorte dela vai junto, para a lista bater com o número.
  function criadorCelula(estado, aoMudar) {
    const cliquesMatriz = [];
    return function celulaFiltra(fa, fb, { valsA = (v) => [v], valsB = (v) => [v], grupo = (v) => v, limite } = {}) {
      const so = (f, v) => v === undefined || (estado[f].length > 0 && estado[f].every((x) => grupo(x) === v));
      const ativa = (a, b) => so(fa, a) && so(fb, b) && (!limite || !limite(a) || estado.recorte === limite(a));
      const foto = () => ({ [fa]: estado[fa].slice(), [fb]: estado[fb].slice(), recorte: estado.recorte });
      const clicar = (a, b) => {
        const antes = foto(), vale = (f, v, vals) => (v === undefined ? antes[f] : vals(v));
        let novo = { [fa]: vale(fa, a, valsA), [fb]: vale(fb, b, valsB), recorte: limite ? limite(a) : antes.recorte };
        if (ativa(a, b)) {
          const i = cliquesMatriz.findLastIndex((c) => igual(c.depois, antes));
          novo = i >= 0 ? cliquesMatriz[i].antes : { [fa]: vale(fa, a, () => []), [fb]: vale(fb, b, () => []), recorte: limite ? "" : antes.recorte };
          if (i >= 0) cliquesMatriz.length = i;
        } else cliquesMatriz.push({ antes, depois: novo });
        porArr(estado[fa], ...novo[fa]); porArr(estado[fb], ...novo[fb]); estado.recorte = novo.recorte;
        if (limite) estado._recorteDe = foto();
        aoMudar();
      };
      return { ativa, clicar };
    };
  }

  /* ===================================================== DASHBOARD */
  let pararAtualizacaoDashboard = () => {};
  async function renderDashboard(chave, mount) {
    const cfg = GS.SETORES[chave];
    trilha(["Sinistro", "Dashboards", cfg.rotulo]);
    mount.replaceChildren(carregando());
    let dados = await GS.DB.carregar(chave);
    if (rotaAtual() !== "dashboard/" + chave) return;
    // BI do setor com soSetorProprio (reguladores): considera só os processos ainda no setor
    // próprio (pelo SETOR atual no SIGA). Os que já migraram pra outro setor saem das contas,
    // gráficos e do dropdown — continuam na planilha, mas fora do BI. Mantém vazio/TODOS (conservador).
    const limitarSetor = (d) => cfg.soSetorProprio && !d.baseSga
      ? Object.assign({}, d, { processos: d.processos.filter((p) => { const s = norm(p.setorAtual || ""); return acompanhamentoDiretoria(p) || p._vistoriaAnalistas || !s || s.includes("REGULAD") || s === "TODOS"; }) })
      : d;
    dados = limitarSetor(dados);
    // Campos de filtro multivalorados (Onda 3): arrays — [] = sem filtro.
    const estado = { pessoa: [], reguladorAnalista: [], regDim: "orcamentista", situacao: null, pend: "", statusRegulacao: "", busca: "", setor: [], fsiga: [], fsga: (cfg.fsgaPadrao || []).slice(),
                     evento: [], cobertura: [], marca: [], modelo: [], uf: [], cidade: [], cooperativa: [], oficina: [], tarefa: [], competencia: [], motivoNeg: [], dataCampo: "dataComunicado", dataDe: "", dataAte: "",
                     soDivergente: false, semParticipacao: false, negadoSemMotivo: false, semOrcamentista: false, semAnalista: false, semAutorizacao: false, oficinaDivergente: false, semDataEntradaOficina: false, semDataInicioReparo: false, semDataEntregaVeiculo: false, oficinaSemConsultor: false, soEtapa: false, soVidros: false, analiseFiltro: null, fexcl: "", recorte: "", vistoriaFiltro: null, regularizacaoFiltro: null, analiseDiaFiltro: null, analiseOrcFiltro: null, _expandir: {}, modeloExpandido: null, _modeloVerTodos: false };

    const botoesVidros = [];   // botões "Só vidros" (marca/modelo) — sincronizados com estado.soVidros

    // edição inline (ex.: Data da Vistoria Inicial no dashboard dos reguladores) -> grava no Sheets
    let salvando = 0;   // gravações em andamento
    async function aoEditarCelula(p, valores) {   // { campo: valor }
      const anteriores = Object.fromEntries(Object.keys(valores).map((c) => [c, p[c]]));
      Object.assign(p, valores);
      salvando++;
      try {
        const registros = Object.entries(valores).map(([campo, valor]) => ({ protocolo: p.protocoloSiga, campo, valor }));
        if (norm(p.responsavel)) registros.push({ protocolo: p.protocoloSiga, campo: "responsavelVistoria", valor: p.responsavel });   // a coluna do regulador na planilha acompanha o Reg. orçamentista
        const res = await GS.DB.salvarValores(registros);
        if (res && res.ok === false) Object.assign(p, anteriores);
        GS.DB.erroAoSalvar = (res && res.ok === false && res.erro) || "";
        return !(res && res.ok === false);
      } finally { salvando--; }
    }

    mount.replaceChildren();
    mount.append(abertura(cfg, cfg.tituloDash, cfg.ledeDash));
    let fil = construirFiltros(cfg, dados, estado, () => { lerFiltros(estado, cfg); atualizar(); });
    let faixa = faixaAtraso(dados, cfg, estado, () => atualizar());
    if (faixa) mount.append(faixa);
    mount.append(fil);
    const area = el("div", { class: "conteudo-sec" });
    const w = el("div", { class: "largura" });
    const resumo = el("div", { class: "indicadores" });
    const grade = el("div", { class: "grade" });
    w.append(resumo, grade);
    area.append(w);
    mount.append(area);

    // monta a grade conforme o setor
    const cards = {};
    const oculto = (k) => (cfg.graficosOcultos || []).includes(k);
    if (!oculto("especiais")) {
      // Card universal: todo dashboard pode conferir (e isolar) os status exclusivos do SGA.
      cards.especiais = cfg.modelo === "geral" || dados.baseSga
        ? cartao('cinco', 'Status exclusivos do SGA', 'EXCLUIR fica fora dos demais gráficos e indicadores; ONLINE e NOTIFICADO entram neles. Clique para ver só esses processos.')
        : cartao('cinco', 'Status exclusivos do SGA', 'EXCLUIR, ONLINE e NOTIFICADO ficam fora dos demais gráficos e indicadores. Clique para ver só esses processos.');
      grade.append(cards.especiais.c);
    }
    if (cfg.modelo === "pendencia") {
      cards.pessoas = cartao("sete", "Por " + cfg.rotulo.replace(/e?s$/, "").toLowerCase(), cfg.oficinasPorPessoa
        ? "Clique em um consultor para filtrar e ver as oficinas dele (▸ abre as oficinas sem filtrar). Clique numa oficina para filtrar por ela."
        : "Clique em uma linha para filtrar.");
      {
        if (!oculto("situacao")) {
          cards.situacao = GS.FONTE.live
            ? cartao("cinco", "Por status (SGA)", "Distribuição pelo status no SGA. Clique para ver os processos.")
            : cartao("cinco", "Por situação", "Situação informada pela equipe. Clique para filtrar.");
          grade.append(cards.situacao.c);
        }
        grade.append(cards.pessoas.c);
      }
      if (!oculto("evento")) cards.evento = cartao("cinco", "Por evento", "Tipo de evento do setor. Clique para filtrar.");
      if (!oculto("cobertura")) cards.cobertura = cartao("cinco", "Por tipo de evento", "Associado, terceiro ou patrimonial. Clique para filtrar.");
      if (cfg.porTarefa) cards.tarefaG = cartao("cinco", "Por tarefa", "Processos em cada tarefa. Clique para filtrar.");
      else cards.cidade = cartao("cinco", "Por cidade", "Principais cidades dos processos. Clique para filtrar.");
      if (!oculto("matriz")) cards.matriz = cartao(cfg.matrizLarga ? "" : "sete", "Status no SIGA × status no SGA", "Cruzamento dos status, com todos os cancelados e todos os arquivados agrupados. Em branco no SIGA indica ausência de status na fonte; clique numa célula ou num total para filtrar.");
      if (cfg.matrizTarefaPessoa) cards.tarefaPessoa = cartao("", "Tarefas × " + cfg.rotulo.toLowerCase(),
        "Processos com tarefa no SIGA: cada linha é uma tarefa e cada coluna um " + singular(cfg).toLowerCase() + ". Clique numa célula ou num total para filtrar.");
      grade.append(...[cards.evento, cards.cobertura, (cfg.porTarefa ? cards.tarefaG : cards.cidade), cards.tarefaPessoa, cards.matriz].filter(Boolean).map((c) => c.c));
      if (cfg.temOficinas) { cards.oficinas = cartao("", "Oficinas por consultor técnico", "Quantidade de oficinas cadastradas por consultor; com filtro, só as que aparecem nos processos filtrados. Clique para filtrar; em “(não preenchido)” abre a lista das oficinas sem consultor, para ver e exportar."); grade.append(cards.oficinas.c); }
    } else if (cfg.modelo === "regulacao") {
      if (!oculto("status")) cards.status = cartao("cinco", "Por status (SGA)", "Distribuição pelo status no SGA. Clique para filtrar.");
      cards.cidade = cartao("cinco", "Por cidade", "Principais cidades dos processos. Clique para filtrar.");
      cards.vistoriasMes = cartao("sete", "Vistorias iniciais por dia e regulador", "Data informada na base de vistoria inicial. Clique numa célula ou num total para filtrar o painel e ver as vistorias.");
      cards.regularizacoes = cartao("", "Regularizações por dia e regularizador", "Data da regularização e nome preenchidos em “Regularizado por” (base de vistoria inicial). Clique numa célula ou num total para filtrar o painel e ver as regularizações.");
      cards.analisesDia = cartao("cinco", "Análises por dia e regulador", "Data e responsável da base de reguladores analistas. Clique numa célula ou num total para filtrar o painel e ver as análises.");
      cards.analisesOrc = cartao("sete", "Análises por dia e regulador orçamentista", "Data da análise do regulador (SGA, coluna L) e vistoriador (SGA, coluna T). Clique numa célula ou num total para filtrar o painel e ver as análises.");
      cards.analisesMes = cartao("sete", "Análises por mês e regulador", "Clique numa célula ou num total para filtrar o painel e ver as análises.");
      function filtroMesDiario(card, campoSel, rotulo) {
        card.mes = GS.isoDia(new Date()).slice(0, 7);
        card.seletorMes = el("select", { "aria-label": rotulo });
        const campo = el("label", { class: "campo" }, rotulo);
        campo.append(card.seletorMes);
        card.c.insertBefore(campo, card.corpo);
        card.seletorMes.addEventListener("change", () => { card.mes = card.seletorMes.value; estado[campoSel] = null; atualizar(); });
      }
      filtroMesDiario(cards.analisesDia, "analiseDiaFiltro", "Mês das análises diárias");
      filtroMesDiario(cards.analisesOrc, "analiseOrcFiltro", "Mês das análises por orçamentista");
      filtroMesDiario(cards.vistoriasMes, "vistoriaFiltro", "Mês das vistorias diárias");
      filtroMesDiario(cards.regularizacoes, "regularizacaoFiltro", "Mês das regularizações");
      cards.detalheAnalises = el("div", { class: "detalhe-analises" });
      cards.analisesMes.c.append(cards.detalheAnalises);
      cards.detalheVistorias = el("div", { class: "detalhe-analises" });
      cards.vistoriasMes.c.append(cards.detalheVistorias);
      cards.detalheRegularizacoes = el("div", { class: "detalhe-analises" });
      cards.regularizacoes.c.append(cards.detalheRegularizacoes);
      cards.detalheAnalisesDia = el("div", { class: "detalhe-analises" });
      cards.analisesDia.c.append(cards.detalheAnalisesDia);
      cards.detalheAnalisesOrc = el("div", { class: "detalhe-analises" });
      cards.analisesOrc.c.append(cards.detalheAnalisesOrc);
      if (cfg.etapa) cards.etapa = cartao("cinco", "Etapa · " + cfg.etapa.rotulo.toLowerCase(), "Quantos processos aguardando em cada tarefa da etapa (sem finalizados/negados). Clique numa barra para filtrar.");
      if (cfg.temMatriz) cards.matriz = cartao("", "Status no SIGA × status no SGA", "Quantos eventos em cada combinação. Clique numa célula ou num total para filtrar.");
      grade.append(...[cards.analisesDia, cards.analisesOrc, cards.analisesMes, cards.cidade, cards.vistoriasMes, cards.etapa, cards.regularizacoes, cards.status, cards.matriz].filter(Boolean).map((c) => c.c));
      cards.tarefaOrc = cartao("", "Tarefa × Regulador orçamentista", "Processos em cada tarefa por orçamentista — sem finalizados/negados. Clique numa célula ou num total para filtrar.");
      grade.append(cards.tarefaOrc.c);
    } else { // geral (sinistro)
      // Um cartão só: o seletor troca a informação (mês, setor, evento, marca, modelo, UF, cidade, cooperativa).
      cards.dist = cartao("distribuicao", "Distribuição dos eventos", "Escolha o que aparece no gráfico. Clique numa barra ou coluna para filtrar.");
      const seletorDist = el("select", { class: "dist-seletor", "aria-label": "Informação do gráfico" });
      for (const [v, r] of DIMENSOES_DIST) seletorDist.append(el("option", { value: v }, r));
      seletorDist.value = estado.distDim || "mes";
      seletorDist.addEventListener("change", () => { estado.distDim = seletorDist.value; atualizar(); });
      const cabecaDist = el("div", { class: "dist-cabeca" });
      cabecaDist.append(el("label", { class: "dist-rotulo" }, "Mostrar"), seletorDist);
      cards.dist.c.insertBefore(cabecaDist, cards.dist.corpo);
      cards.matriz = cartao("", "Status no SIGA × status no SGA", "Quantos eventos em cada combinação (cancelados e arquivados agrupados). Clique em uma célula ou em um total para filtrar.");
      cards.motivos = cartao("sete", "Motivos de negativa", "Classificação dos eventos negados no SIGA ou no SGA.");
      // "Só vidros": filtra TODO o painel (lista + gráficos) para eventos de vidros.
      togglVidros(cards.dist.c);
      grade.append(cards.dist.c, cards.motivos.c, cards.matriz.c);
    }
    function togglVidros(card) {
      const t = el("div", { class: "alternar-dim", role: "group", "aria-label": "Filtrar por vidros" });
      const b = el("button", { type: "button", title: "Mostra só eventos de vidros em todo o painel", "aria-pressed": "false" }, "Só vidros");
      t.append(b);
      b.addEventListener("click", () => { estado.soVidros = !estado.soVidros; atualizar(); });
      botoesVidros.push(b);
      card.classList.add("com-alternar");
      card.insertBefore(t, card.firstChild);
    }
    const listaCard = { c: el("section", { class: "cartao" }), corpo: el("div") };
    const exp = botoesExportar(), exportar = exp.csv;
    const cabeca = el("div", { class: "cabeca" });
    const tituloWrap = el("div"); tituloWrap.append(el("h2", null, "Processos"), el("p", { class: "sub lista-sub" }));
    cabeca.append(tituloWrap, exp.grupo);
    listaCard.c.append(cabeca, listaCard.corpo);
    if (cfg.pulosProtocolo) {
      cards.pulos = cartao("", "Sequência de protocolos · ONLINE e NOTIFICADO",
        "Protocolos do SGA em ONLINE e NOTIFICADO, em ordem. Quando a numeração pula, a lista marca o protocolo; quebra = o número que falta não está no SGA.");
      grade.append(cards.pulos.c);
    }
    if (cfg.modelo === "regulacao") grade.prepend(listaCard.c);
    else grade.append(listaCard.c);
    const celulaFiltra = criadorCelula(estado, () => { sincFiltros(); atualizar(); });
    // Matriz SIGA × SGA com cancelados e arquivados agrupados; a célula filtra por todos os status do grupo.
    function matrizStatusAgrupada(caixa, linhas, rotA, rotB, comCores) {
      const doGrupo = (campo) => (rot) => { const s = new Set(); for (const p of linhas) if (grupoStatus(p[campo]) === rot) s.add(p[campo]); return s.size ? [...s] : [rot]; };
      const umSo = (v) => (v === "CANCELADOS" ? "CANCELADO" : v === "ARQUIVADOS" ? "ARQUIVADO" : v);
      const m = celulaFiltra("fsiga", "fsga", { valsA: doGrupo("statusSiga"), valsB: doGrupo("statusSga"), grupo: grupoStatus });
      G.matriz(caixa, linhas, (p) => grupoStatus(p.statusSiga), (p) => grupoStatus(p.statusSga), m.clicar, rotA, rotB, m.ativa, { classeCelula: comCores ? (a, b) => classeStatusMatriz(umSo(a), umSo(b)) : null });
    }
    let pulosDe = null;   // os pulos só mudam quando os dados mudam (não dependem dos filtros)

    // matriz larga rola dentro do próprio card, sem alargar a página
    const comRolagem = (card) => { const cx = el("div", { class: "rolagem" }); card.corpo.replaceChildren(cx); return cx; };

    function atualizar() {
      if (!estado.tarefa.length) estado._semEncerrados = null;
      // o recorte de uma matriz só vale enquanto os filtros dela são os do clique
      if (estado.recorte && Object.entries(estado._recorteDe).some(([c, v]) => !igual(v, estado[c]))) estado.recorte = "";
      if (estado._recomporFacetas) estado._recomporFacetas();   // filtros interligados
      const tarefasDiretoria = new Set(["LAUDO DO COMITE", "ANALISAR PARECER DO COMITE"]);
      const acompanharDiretoria = chave === "reguladores" && (Array.isArray(estado.tarefa) ? estado.tarefa : [estado.tarefa]).some((t) => tarefasDiretoria.has(statusNorm(t)));
      // Tarefas do comitê (acompanhamento da Diretoria) ficam fora dos setores; o Sinistro mostra tudo.
      const linhasTabela = aplicarFiltros(dados.processos, cfg, dados, estado).filter((p) => acompanharDiretoria || cfg.modelo === "geral" || dados.baseSga || !acompanhamentoDiretoria(p));
      const linhas = chave === "reguladores" && !dados.baseSga ? linhasTabela.filter((p) => !acompanhamentoDiretoria(p)) : linhasTabela;
      if (cfg.pulosProtocolo) {
        if (!estado._pulos || pulosDe !== dados) { estado._pulos = calcularPulos(dados.processos, !!dados.baseSga); pulosDe = dados; }
        // a sequência é calculada na base toda; o card mostra só os protocolos que passam nos filtros (menos o escolhido nele)
        const escolhido = !!estado.busca && estado.busca === estado._pulo;
        const visiveis = new Set((escolhido ? aplicarFiltros(dados.processos, cfg, dados, Object.assign({}, estado, { busca: "" })) : linhasTabela)
          .filter((p) => STATUS_FILA.includes(statusNorm(p.statusSga))).map((p) => String(p.protocoloSga).trim()));
        const info = Object.assign({}, estado._pulos, { pulos: new Map([...estado._pulos.pulos].filter(([prot]) => visiveis.has(prot))), fila: estado._pulos.protocolos.filter((prot) => visiveis.has(prot)).length });
        desenharPulos(cards.pulos.corpo, info, (prot) => {
          estado._pulo = estado.busca = escolhido && estado._pulo === prot ? "" : prot;
          if (estado._selects && estado._selects.busca) estado._selects.busca.value = estado.busca;
          atualizar();
        });
      }
      // Fechados (cancelado/arquivado) só para o gráfico "Por status (SGA)" e a matriz SIGA×SGA: ficam num
      // array à parte (dados.statusExtra) e são mesclados APENAS nestes dois — nunca nos indicadores, na
      // lista ou na tabela por pessoa (que seguem com `linhas`, sem os fechados).
      const linhasStatus = linhas.concat(aplicarFiltros(dados.statusExtra || [], cfg, dados, estado));
      for (const b of botoesVidros) { b.classList.toggle("ativo", estado.soVidros); b.setAttribute("aria-pressed", String(!!estado.soVidros)); }
      if (cards.especiais) {
        const vistos = new Set();
        // segue os filtros, menos a escolha feita nele mesmo (ONLINE, NOTIFICADO ou EXCLUIR)
        const soExclusivos = temFil(estado.fsga) && estado.fsga.every((s) => STATUS_EXCLUSIVO.includes(GS.semAcento(s).trim()));
        const base = aplicarFiltros(dados.processos, cfg, dados, Object.assign({}, estado, { fexcl: "", _comExclusivos: true }, soExclusivos ? { fsga: [] } : null));
        const especiais = base.filter((p) => {
          if (!ehStatusExclusivo(p)) return false;
          const k = [p.protocoloSga, p.cobertura, p.nome].map(norm).join('|');
          if (vistos.has(k)) return false; vistos.add(k); return true;
        });
        barrasPorCampo(cards.especiais.corpo, especiais, (p) => statusExclusivoDe(p), STATUS_EXCLUSIVO,
          (k) => {
            // o Status SGA que estava filtrado sai enquanto o card estiver marcado e volta quando desmarcar
            const tira = estado.fexcl === k;
            if (!estado.fexcl) { estado._fsgaAntes = estado.fsga.slice(); estado.fsga.length = 0; }
            if (tira && !estado.fsga.length) porArr(estado.fsga, ...(estado._fsgaAntes || []));
            estado.fexcl = tira ? "" : k; sincFiltros(); atualizar();
          }, estado, "fexcl");
      }
      // indicadores
      resumo.replaceChildren(...indicadores(linhas, cfg, dados, estado, atualizar));
      // gráficos
      if (cfg.modelo === "pendencia") {
        if (cards.situacao) {
          if (GS.FONTE.live)
            barrasPorCampo(cards.situacao.corpo, linhasStatus, (p) => p.statusSga || "", null, (k) => { alterna(estado.fsga, k); sincFiltros(); atualizar(); }, estado, "fsga", 12);
          else
            barrasPorCampo(cards.situacao.corpo, linhas, (p) => norm(p.situacao), [...dados.listas.situacoes, ""], (k) => { estado.situacao = estado.situacao === k ? null : k; sincFiltros(); atualizar(); }, estado, "situacao");
        }
        const individuais = chave === 'analistas' && !dados.baseSga ? linhas.filter((p) => !p._analistasSGA) : linhas;
        // Consultores: cada consultor abre as oficinas dele (mesmas colunas); clicar no nome filtra e já abre.
        const abertos = estado._oficinasAbertas || (estado._oficinasAbertas = new Set());
        const subOficinas = cfg.oficinasPorPessoa ? {
          abertos, de: fantasiaOficina, vazio: "(sem oficina)", chave: "oficina",
          alternar: (nome) => { if (abertos.has(nome)) abertos.delete(nome); else abertos.add(nome); atualizar(); },
          aoClicar: (of) => { alterna(estado.oficina, of); sincFiltros(); atualizar(); },
        } : null;
        tabelaPessoas(cards.pessoas.corpo, individuais, cfg, colsPessoaPend(dados, cfg, dados.baseSga ? individuais : null), estado, (nome) => {
          alterna(estado.pessoa, nome);
          if (subOficinas) { if (casa(estado.pessoa, nome)) abertos.add(nome); else abertos.delete(nome); }
          sincFiltros(); atualizar();
        }, null, null, subOficinas);
        const togFil = (chave) => (k) => { alterna(estado[chave], k); sincFiltros(); atualizar(); };
        if (cards.tarefaG) barrasPorCampo(cards.tarefaG.corpo, linhas, (p) => p.tarefa || "", null, togFil("tarefa"), estado, "tarefa", 12);
        if (cards.evento) barrasPorCampo(cards.evento.corpo, linhas, (p) => p.evento || "", null, togFil("evento"), estado, "evento", 12);
        if (cards.cobertura) barrasPorCampo(cards.cobertura.corpo, linhas, (p) => p.cobertura || "", null, togFil("cobertura"), estado, "cobertura", 12);
        if (cards.cidade) barrasPorCampo(cards.cidade.corpo, linhas, (p) => p.cidade || "", null, togFil("cidade"), estado, "cidade", 12);
        if (cards.matriz) {
          matrizStatusAgrupada(comRolagem(cards.matriz), linhasStatus, "Status SIGA", "Status SGA", true);
        }
        if (cards.tarefaPessoa) {
          const comTarefa = linhas.filter((p) => norm(p.tarefa));
          const m = celulaFiltra("tarefa", "pessoa", { limite: (a) => (a === undefined ? "comTarefa" : "") });
          G.matriz(comRolagem(cards.tarefaPessoa), comTarefa, (p) => p.tarefa, (p) => pessoaDe(p, cfg), m.clicar, "Tarefa", singular(cfg), m.ativa, { totalGeral: true });
        }
        if (cards.oficinas) {
          // Consultor e oficina valem direto no cadastro; com qualquer outro filtro, ficam as oficinas dos processos filtrados.
          const base = aplicarFiltros(dados.processos, cfg, dados, Object.assign({}, estado, { pessoa: [], oficina: [] }));
          const restrito = base.length !== totalSemFiltro(dados, cfg);
          const docs = new Set(base.map((p) => docDigitos(p.cnpj)).filter(Boolean));
          const doCadastro = (dados.listas.oficinas || []).filter((o) =>
            (!temFil(estado.pessoa) || casa(estado.pessoa, pessoaDe({ consultorTecnico: o.consultor }, cfg))) &&
            (!temFil(estado.oficina) || casa(estado.oficina, o.fantasia || o.nome || "")) &&
            (!restrito || docs.has(docDigitos(o.cnpj))));
          barrasPorCampo(cards.oficinas.corpo, doCadastro, (o) => norm(o.consultor || ''), null, (k) => {
            // "(não preenchido)": abre a janela com as oficinas sem consultor (em vez de filtrar)
            if (k === "") { janelaOficinasSemConsultor(dados, base, restrito, (of) => { porArr(estado.oficina, of); sincFiltros(); atualizar(); }); return; }
            alterna(estado.pessoa, k); sincFiltros(); atualizar();
          }, estado, "pessoa", 20);
        }
      } else if (cfg.modelo === "regulacao") {
        if (cards.status) barrasPorCampo(cards.status.corpo, linhasStatus, (p) => p.statusSga || "", null, (k) => { alterna(estado.fsga, k); sincFiltros(); atualizar(); }, estado, "fsga", 12);
        if (cards.cidade) barrasPorCampo(cards.cidade.corpo, linhas, (p) => p.cidade || "", null, (k) => { alterna(estado.cidade, k); sincFiltros(); atualizar(); }, estado, "cidade", 12);
        if (cards.etapa) {
          const aguardando = linhas.filter((p) => naEtapa(p, cfg) && !p._concluido && !p._negado);
          barrasPorCampo(cards.etapa.corpo, aguardando, (p) => p.tarefa || "", null, (k) => { estado._semEncerrados = (estado._semEncerrados || []).concat(k); alterna(estado.tarefa, k); sincFiltros(); atualizar(); }, estado, "tarefa", 8);
        }
        if (cards.vistoriasMes) {
          const marcar = (campo, f) => { estado[campo] = f; atualizar(); };
          // `selecao(a, b)` = o que a célula ou o total marca; clicar de novo desmarca
          function matrizRegistros(card, campo, registros, linhaDe, selecao, rotA, rotB) {
            const ativa = (a, b) => { const f = estado[campo], g = selecao(a, b); return !!f && f.data === g.data && f.mes === g.mes && f.pessoa === g.pessoa; };
            G.matriz(comRolagem(card), registros, linhaDe, pessoaRegistro, (a, b) => marcar(campo, ativa(a, b) ? null : selecao(a, b)), rotA, rotB, ativa, { totalGeral: true });
          }
          function detalhe(campo, caixa, registros, unidade, rotData, rotPessoa) {
            const f = estado[campo];
            if (!f) { caixa.replaceChildren(); return; }
            const regs = registros.filter((r) => naCelula(r, f));
            detalheRegistros(caixa, regs, `${nf.format(regs.length)} ${unidade} · ${rotuloCelula(f)}`, rotData, rotPessoa, () => marcar(campo, null));
          }
          function registrosPorDia(card, caixa, campo, rotPessoa, unidade, rotData) {
            const { registros, todos, restrito } = registrosDoCard(dados, cfg, estado, campo);
            // Sem filtro vale o mês escolhido no card. Com filtro, só os meses que sobraram: se o escolhido não estiver
            // entre eles, mostra o mais recente (o escolhido volta quando o filtro sai).
            const meses = new Set((restrito ? registros : todos).map((r) => r.data.slice(0, 7)));
            if (!restrito) meses.add(GS.isoDia(new Date()).slice(0, 7)).add(card.mes);
            const mes = estado[campo] ? estado[campo].mes || estado[campo].data.slice(0, 7) : meses.has(card.mes) || !meses.size ? card.mes : [...meses].sort().pop();
            meses.add(mes);
            card.seletorMes.replaceChildren(...[...meses].sort().reverse().map((m) => el("option", { value: m }, `${m.slice(5, 7)}/${m.slice(0, 4)}`)));
            card.seletorMes.value = mes;
            const doMes = registros.filter((r) => r.data.slice(0, 7) === mes);
            matrizRegistros(card, campo, doMes, (r) => r.data, (data, pessoa) => (data ? { data, pessoa } : { mes, pessoa }), 'Data', rotPessoa);
            detalhe(campo, caixa, doMes, unidade, rotData, rotPessoa);
          }
          registrosPorDia(cards.vistoriasMes, cards.detalheVistorias, "vistoriaFiltro", 'Regulador', 'vistoria(s)', 'Data da vistoria');
          registrosPorDia(cards.regularizacoes, cards.detalheRegularizacoes, "regularizacaoFiltro", 'Regularizado por', 'regularização(ões)', 'Data da regularização');
          registrosPorDia(cards.analisesDia, cards.detalheAnalisesDia, "analiseDiaFiltro", 'Regulador analista', 'análise(s)', 'Data da análise');
          registrosPorDia(cards.analisesOrc, cards.detalheAnalisesOrc, "analiseOrcFiltro", 'Reg. orçamentista', 'análise(s)', 'Data da análise');
          const porMes = registrosDoCard(dados, cfg, estado, "analiseFiltro").registros;
          matrizRegistros(cards.analisesMes, "analiseFiltro", porMes, (r) => r.data.slice(0, 7), (mes, pessoa) => ({ mes, pessoa }), 'Mês', 'Regulador analista');
          detalhe("analiseFiltro", cards.detalheAnalises, porMes, 'análise(s)', 'Data da análise', 'Regulador analista');
        }
        if (cards.matriz) { const m = celulaFiltra("fsiga", "fsga"); G.matriz(comRolagem(cards.matriz), linhasStatus, (p) => p.statusSiga, (p) => p.statusSga, m.clicar, null, null, m.ativa); }
        if (cards.tarefaOrc) {
          const base = linhas.filter((p) => !p._concluido && !p._negado);
          const m = celulaFiltra("tarefa", "pessoa", { limite: () => "emAberto" });
          G.matriz(comRolagem(cards.tarefaOrc), base, (p) => tarefaBI(p, cfg), (p) => pessoaDe(p, cfg), m.clicar, "Tarefa", "Orçamentista", m.ativa, { totalGeral: true });
        }
      } else { // geral (sinistro)
        // "Distribuição dos eventos": desenha só a informação escolhida no seletor (estado.distDim)
        const corpoDist = cards.dist.corpo;
        const dim = estado.distDim || "mes";
        if (dim === "mes") {
          const eixo = [...new Set(linhas.map((p) => p.competencia).filter(Boolean))].sort();
          const conta = new Map(); for (const p of linhas) conta.set(p.competencia, (conta.get(p.competencia) || 0) + 1);
          G.colunasMes(corpoDist, eixo, conta, (k) => [mesRotulo(k)], (k) => { alterna(estado.competencia, k); sincFiltros(); atualizar(); }, estado.competencia);
        } else if (dim === "modelo") {
          // "Só vidros" já filtra todo o painel (linhas), então usa linhas direto
          modeloVeiculo(corpoDist, linhas, estado, atualizar, sincFiltros);
        } else {
          const d = DIM_DIST[dim];
          barrasPorCampo(corpoDist, linhas, d.campo, d.ordem ? d.ordem(dados) : null, (k) => { alterna(estado[d.chave], k); sincFiltros(); atualizar(); }, estado, d.chave, d.limite);
        }
        matrizStatusAgrupada(comRolagem(cards.matriz), linhasStatus);
        motivosNegativa(cards.motivos.corpo, linhas, estado, (k) => { alterna(estado.motivoNeg, k); sincFiltros(); atualizar(); });
      }
      listaProcessos(listaCard.corpo, linhasTabela, cfg, estado, aoEditarCelula);
      for (const s of listaCard.c.querySelectorAll(".lista-sub")) {
        const totalBase = pedeExcluir(estado) ? dados.processos.length : dados.processos.filter((p) => !ehExcluir(p)).length;
        const totalTabela = `${nf.format(linhasTabela.length)} de ${nf.format(totalBase)} processos, conforme os filtros acima.`;
        s.textContent = acompanharDiretoria
          ? `${totalTabela} Acompanhamento da Diretoria; fora dos indicadores de produção dos reguladores.`
          : totalTabela;
      }
      exportar.onclick = () => {
        const cols = colunasVisiveis(cfg, estado), cab = cols.map((c) => c.rot);
        GS.exportarCsv(`dashboard-${chave}.csv`, cab, (estado.ordenadas || linhas).map((p) => cols.map((c) => valorColuna(p, c, cfg))));
      };
      exp.pdf.onclick = () => {
        const sub = listaCard.c.querySelector(".lista-sub"), cols = colunasVisiveis(cfg, estado);
        GS.exportarPdf(`dashboard-${chave}.pdf`, {
          titulo: cfg.tituloDash || cfg.rotulo, subtitulo: sub ? sub.textContent : "",
          filtros: resumoFiltros(estado), indicadores: GS.lerIndicadores(resumo),
          cabecalho: cols.map((c) => c.rot),
          linhas: (estado.ordenadas || linhas).map((p) => cols.map((c) => valorColuna(p, c, cfg))),
        });
      };
    }
    function sincFiltros() {
      // Reflete no popover de cada filtro multivalorado o que os gráficos/matrizes mudaram no estado.
      if (!estado._multi) return;
      if (estado._recomporCidades) estado._recomporCidades();   // mantém a hierarquia Estado -> Cidade
      for (const id in estado._multi) estado._multi[id].sincroniza();
    }
    atualizar();
    let ativo = true, consultando = false;
    const emEdicao = () => !!document.querySelector("dialog.janela[open]") || mount.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    async function consultarAtualizacoes() {
      if (!ativo || consultando || document.hidden || salvando || emEdicao()) return;
      consultando = true;
      try {
        const assinatura = (d) => JSON.stringify([d.processos.filter((p) => !p._historico), d.listas, d.analises, d.analisesOrc, d.vistorias, d.regularizacoes, d.processos.length, d.gerado && d.gerado.iso]);
        const anterior = assinatura(dados);
        await GS.DB.atualizar();
        if (!ativo || salvando || emEdicao()) return;
        const novos = limitarSetor(await GS.DB.carregar(chave));
        if (!ativo || anterior === assinatura(novos)) return;
        dados = novos;
        // Reconstrói a barra de filtros a partir do estado; os popovers multivalorados já
        // trazem seus valores atuais (inclusive os que saíram da lista após a atualização).
        const novoFil = construirFiltros(cfg, dados, estado, () => { lerFiltros(estado, cfg); atualizar(); });
        fil.replaceWith(novoFil); fil = novoFil;
        const novaFaixa = faixaAtraso(dados, cfg, estado, () => atualizar());
        if (faixa && novaFaixa) faixa.replaceWith(novaFaixa);
        else if (faixa) faixa.remove();
        else if (novaFaixa) fil.before(novaFaixa);
        faixa = novaFaixa;
        atualizar();
      } finally { consultando = false; }
    }
    const intervalo = setInterval(consultarAtualizacoes, 30_000);
    const aoVoltar = () => { if (!document.hidden) consultarAtualizacoes(); };
    document.addEventListener("visibilitychange", aoVoltar);
    document.addEventListener("painel:atualizar", consultarAtualizacoes);
    pararAtualizacaoDashboard = () => { ativo = false; clearInterval(intervalo); document.removeEventListener("visibilitychange", aoVoltar); document.removeEventListener("painel:atualizar", consultarAtualizacoes); };
  }

  function indicadorAlerta(chave, rotulo, linhas, estado, atualizar, icone, cor, notaBase) {
    const ativo = !!estado[chave], b = el("button", { type: "button", class: "indicador" + (ativo ? " ativo" : ""), "aria-pressed": String(ativo) });
    const r = el("div", { class: "rotulo" });
    r.append(svgIcone(ICONES[icone], cor, 15), el("span", null, rotulo));
    b.append(r, el("div", { class: "valor" }, nf.format(linhas.length)), el("div", { class: "nota" }, ativo ? "filtrando · clique para tirar" : `${pct(linhas.length, estado._totalIndicadores || linhas.length)} · ${notaBase || "clique para ver"}`));
    b.addEventListener("click", () => { estado[chave] = !ativo; atualizar(); });
    return b;
  }
  function indicadores(linhas, cfg, dados, estado, atualizar) {
    estado._totalIndicadores = linhas.length;
    if (cfg.pessoaCampo === 'analista') {
      // Sem os cards de status: a distribuição por status já está no gráfico "Por status (SGA)" e em "Status exclusivos do SGA".
      const proprios = dados.baseSga ? linhas : linhas.filter((p) => !p._analistasSGA);
      const alertas = [
        indicadorAlerta("semAnalista", "Sem analista", proprios.filter((p) => !norm(p.analista)), estado, atualizar, "info", "var(--serio)"),
        indicadorAlerta("soDivergente", "Status divergente", proprios.filter(divergente), estado, atualizar, "info", "var(--critico)"),
        indicadorAlerta("semParticipacao", "Sem participação", proprios.filter((p) => !(p.participacao > 0)), estado, atualizar, "dinheiro", "var(--critico)"),
        indicadorAlerta("semAutorizacao", "Vidros sem data de autorização", linhas.filter(semAutorizacaoVidros), estado, atualizar, "atraso", "var(--critico)"),
      ];
      return alertas;
    }
    if (cfg.modelo === "pendencia") {
      const n = { "PREENCHER": 0, "ATRASADO": 0, "EM DIA": 0, "CONCLUÍDO": 0, "SEM TAREFA": 0 };
      for (const p of linhas) n[pendencia(p, dados)]++;
      const total = linhas.length;
      const itens = [indicadorFixo("Processos", nf.format(total), cfg.aba, cfg.icone)];
      const ocultos = cfg.indicadoresOcultos || [];
      for (const k of (GS.FONTE.live ? ["ATRASADO", "EM DIA", "CONCLUÍDO", ...(n["SEM TAREFA"] ? ["SEM TAREFA"] : [])] : ["PREENCHER", "ATRASADO", "EM DIA", "CONCLUÍDO"]).filter((k) => !ocultos.includes(k))) {
        const ativo = estado.pend === k;
        const b = el("button", { type: "button", class: "indicador" + (ativo ? " ativo" : ""), "aria-pressed": String(ativo) });
        const r = el("div", { class: "rotulo" }); r.append(svgIcone(ICONES[PEND[k].icone], PEND[k].cor, 15), el("span", null, PEND[k].plural));
        b.append(r, el("div", { class: "valor" }, nf.format(n[k])), el("div", { class: "nota" }, ativo ? "filtrando · clique para tirar" : pct(n[k], total) + " dos processos"));
        b.addEventListener("click", () => { estado.pend = ativo ? "" : k; if (estado._selects && estado._selects.pend) estado._selects.pend.value = estado.pend; atualizar(); });
        itens.push(b);
      }
      // "acusar" (clicáveis): status divergente, sem participação
      const semCons = cfg.chave === "consultores" ? linhas.filter(oficinaSemConsultor) : [];
      const acusar = [
        { k: "soDivergente", rot: "Status divergente", icone: "info", cor: "var(--critico)", conta: linhas.filter(divergente).length },
        { k: "semParticipacao", rot: "Sem participação", icone: "dinheiro", cor: "var(--serio)", conta: linhas.filter((p) => (p.participacao || 0) <= 0).length },
        ...(cfg.chave === "consultores" ? [
          { k: "oficinaSemConsultor", rot: "Oficinas sem consultor", icone: "info", cor: "var(--serio)", conta: semCons.length,
            valor: nf.format(new Set(semCons.map(fantasiaOficina)).size), nota: `${nf.format(semCons.length)} processo(s) · clique para ver` },
          { k: "oficinaDivergente", rot: "Oficina divergente (SIGA × SGA)", icone: "info", cor: "var(--critico)", conta: linhas.filter(oficinaDivergente).length },
          { k: "semDataEntradaOficina", rot: "Sem data de entrada na oficina", icone: "atraso", cor: "var(--critico)", conta: linhas.filter(semDataEntradaOficina).length },
          { k: "semDataInicioReparo", rot: "Sem início dos reparos", icone: "atraso", cor: "var(--critico)", conta: linhas.filter(semDataInicioReparo).length },
          { k: "semDataEntregaVeiculo", rot: "Sem liberação/entrega do veículo", icone: "atraso", cor: "var(--critico)", conta: linhas.filter(semDataEntregaVeiculo).length },
        ] : []),
      ].filter((a) => !ocultos.includes(a.k));
      for (const a of acusar) {
        const on = estado[a.k];
        const b = el("button", { type: "button", class: "indicador" + (on ? " ativo" : ""), "aria-pressed": String(on) });
        const r = el("div", { class: "rotulo" }); r.append(svgIcone(ICONES[a.icone], a.cor, 15), el("span", null, a.rot));
        b.append(r, el("div", { class: "valor" }, a.valor || nf.format(a.conta)), el("div", { class: "nota" }, on ? "filtrando · clique para tirar" : (a.nota || pct(a.conta, total) + " — clique para ver")));
        b.addEventListener("click", () => { estado[a.k] = !estado[a.k]; atualizar(); });
        itens.push(b);
      }
      return itens;
    }
    if (cfg.modelo === "geral") {
      const total = linhas.length;
      const neg = linhas.filter((p) => p.statusSiga === "NEGADO" || p.statusSga === "NEGADO").length;
      const dif = linhas.filter(divergente).length;
      const sem = linhas.filter((p) => p.statusSga === "").length;
      const dur = linhas.map((p) => p.diasAberto).filter((d) => typeof d === "number");
      const media = dur.length ? Math.round(dur.reduce((a, b) => a + b, 0) / dur.length) : null;
      return [
        indicadorFixo("Eventos", nf.format(total), cfg.aba, cfg.icone),
        indicadorFixo("Negados", nf.format(neg), pct(neg, total) + " dos eventos", "atraso", "var(--critico)"),
        indicadorAlerta("negadoSemMotivo", "Negados sem motivo", linhas.filter(negadoSemMotivo), estado, atualizar, "atraso", "var(--serio)", "sem classificação · clique para ver"),
        indicadorFixo("Status diferente", nf.format(dif), pct(dif, total) + " · SIGA × SGA", "info", "var(--aviso)"),
        indicadorFixo("Sem correspondência SGA", nf.format(sem), pct(sem, total) + " dos eventos", "info", "var(--cinza)"),
        indicadorFixo("Dias em aberto", media === null ? "–" : nf.format(media), "média dos eventos", "relogio"),
      ];
    }
    // regulacao — status real de SIGA/SGA (_concluido/_negado derivados em _core)
    const total = linhas.length;
    const concl = linhas.filter((p) => p._concluido).length;
    const negAberto = linhas.filter((p) => p._negado).length;
    const andamento = total - concl - negAberto;
    const itens = [
      indicadorFixo("Processos", nf.format(total), cfg.aba, cfg.icone),
      indicadorFixo("Em andamento", nf.format(andamento), pct(andamento, total) + " do total", "reguladores"),
      indicadorFixo("Concluídos", nf.format(concl), pct(concl, total) + " do total", "concluido", "var(--bom)"),
      indicadorFixo("Negados", nf.format(negAberto), pct(negAberto, total) + " dos processos", "atraso", "var(--critico)"),
    ];
    // tile da ETAPA (ex.: vistoria inicial): quantos aguardando; clicar foca só a etapa
    if (cfg.etapa) {
      const aguard = linhas.filter((p) => naEtapa(p, cfg) && !p._concluido && !p._negado).length;
      const on = estado.soEtapa;
      const b = el("button", { type: "button", class: "indicador" + (on ? " ativo" : ""), "aria-pressed": String(on) });
      const r = el("div", { class: "rotulo" }); r.append(svgIcone(ICONES.relogio, "var(--aviso)", 15), el("span", null, "Aguardando · " + cfg.etapa.rotulo.toLowerCase()));
      b.append(r, el("div", { class: "valor" }, nf.format(aguard)), el("div", { class: "nota" }, on ? "filtrando a etapa · clique para tirar" : pct(aguard, total) + " — clique p/ focar a etapa"));
      b.addEventListener("click", () => { estado.soEtapa = !estado.soEtapa; atualizar(); });
      itens.push(b);
    }
    // "acusar" (clicáveis): sem orçamentista (exceto Análise do Processo), sem analista
    const sa = GS.semAcento;
    const acusar = [
      { k: "semOrcamentista", rot: "Sem orçamentista", icone: "info", cor: "var(--aviso)", conta: linhas.filter((p) => norm(p.responsavel) === "" && !(sa(p.tarefa).includes("ANALISE") && sa(p.tarefa).includes("PROCESSO"))).length },
      { k: "semAnalista", rot: "Sem reg. analista", icone: "info", cor: "var(--serio)", conta: linhas.filter((p) => norm(p.reguladorAnalista) === "").length },
      { k: "semAutorizacao", rot: "Sem data de autorização", icone: "atraso", cor: "var(--critico)", conta: linhas.filter(semAutorizacaoRegulador).length },
    ];
    for (const a of acusar) {
      const on = estado[a.k];
      const b = el("button", { type: "button", class: "indicador" + (on ? " ativo" : ""), "aria-pressed": String(on) });
      const r = el("div", { class: "rotulo" }); r.append(svgIcone(ICONES[a.icone], a.cor, 15), el("span", null, a.rot));
      b.append(r, el("div", { class: "valor" }, nf.format(a.conta)), el("div", { class: "nota" }, on ? "filtrando · clique para tirar" : pct(a.conta, total) + " — clique para ver"));
      b.addEventListener("click", () => { estado[a.k] = !estado[a.k]; atualizar(); });
      itens.push(b);
    }
    return itens;
  }
  function desenharPulos(corpo, info, aoEscolher) {
    const lista = [...info.pulos.values()];
    const quebras = lista.filter((u) => u.quebra);
    const partes = [el("p", { class: "sub" }, `${nf.format(info.fila)} protocolo(s) em ONLINE/NOTIFICADO · ${nf.format(lista.length)} pulo(s) na sequência` +
      (info.baseCompleta ? ` · ${nf.format(quebras.length)} quebra(s)` : ""))];
    if (quebras.length) {
      const alerta = el("div", { class: "pulos-alerta", role: "alert" });
      alerta.append(el("b", null, `⚠ ${quebras.length === 1 ? "1 quebra" : nf.format(quebras.length) + " quebras"} na sequência: protocolo que não está no SGA`));
      const chips = el("div", { class: "pulos-chips" });
      for (const u of quebras) {
        const c = el("button", { type: "button", class: "pulos-chip", title: textoPulo({ ...u, baseCompleta: true }) + ". Clique para ver na lista." }, `${u.foraEx.join(", ")}${u.faltam > u.foraEx.length ? "…" : ""} · entre ${u.anterior} e ${u.protocolo}`);
        aoAtivar(c, () => aoEscolher(u.protocolo));
        chips.append(c);
      }
      alerta.append(chips);
      partes.push(alerta);
    } else if (info.baseCompleta && lista.length) {
      partes.push(el("p", { class: "pulos-ok" }, "Nenhuma quebra: todo número que falta na sequência está no SGA em outro status (ou em parte)."));
    }
    if (lista.length) {
      const det = el("details", { class: "pulos-todos" });
      det.open = !!corpo.querySelector("details[open]");   // continua aberta quando o painel atualiza
      det.append(el("summary", null, `Ver todos os ${nf.format(lista.length)} pulos`));
      const t = el("table", { class: "dados" });
      const cab = el("tr");
      for (const h of ["Protocolo anterior", "Protocolo", "Números entre eles", ...(info.baseCompleta ? ["No SGA (outro status)", "Não estão no SGA"] : [])]) cab.append(el("th", { scope: "col" }, h));
      t.appendChild(el("thead")).append(cab);
      const tb = t.appendChild(el("tbody"));
      for (const u of lista.slice().reverse()) {   // mais recentes primeiro
        const tr = el("tr", { tabindex: "0", role: "button", class: u.quebra ? "linha-quebra" : "", "aria-label": textoPulo({ ...u, baseCompleta: info.baseCompleta }) + ". Ver na lista" });
        tr.append(el("td", null, u.anterior), el("td", null, u.protocolo), el("td", { class: "num" }, nf.format(u.faltam)));
        if (info.baseCompleta) tr.append(el("td", { class: "num" }, nf.format(u.faltam - u.fora)), el("td", { class: "num" }, nf.format(u.fora)));
        aoAtivar(tr, () => aoEscolher(u.protocolo));
        tb.append(tr);
      }
      const rol = el("div", { class: "rolagem" }); rol.append(t); det.append(rol);
      partes.push(det);
    }
    corpo.replaceChildren(...partes);
  }
  const singular = (cfg) => cfg.rotulo.replace(/e?s$/, "");
  function colsPessoaPend(dados, cfg, linhasBase) {
    if (cfg.pessoaCampo === 'analista') {
      const status = [...new Set((linhasBase || dados.processos.filter((p) => !p._analistasSGA)).map((p) => norm(p.statusSga)).filter(Boolean))].sort();
      return [{ rot: 'Analista', valor: () => 0 }, { rot: 'Processos', valor: (g) => g.length },
        ...status.map((s) => ({ rot: s, valor: (g) => g.filter((p) => norm(p.statusSga) === s).length }))];
    }
    const c = (k) => (g) => g.filter((p) => pendencia(p, dados) === k).length;
    return [
      { rot: singular(cfg), valor: () => 0 },
      { rot: "Processos", valor: (g) => g.length },
      ...(GS.FONTE.live ? [] : [{ rot: "A preencher", valor: c("PREENCHER") }]),
      { rot: "Atrasados", valor: c("ATRASADO") },
      { rot: "Em dia", valor: c("EM DIA") },
      { rot: "Concluídos", valor: c("CONCLUÍDO") },
      ...(dados.processos.some((p) => p._somenteSGA) ? [{ rot: "Sem tarefa SIGA", valor: c("SEM TAREFA") }] : []),
      ...(!GS.FONTE.live ? [{ rot: "Preenchido", prog: (g) => {
        const comTarefa = g.filter((p) => !p._somenteSGA);
        return [comTarefa.filter((p) => pendencia(p, dados) !== "PREENCHER").length, comTarefa.length];
      } }] : []),
    ].filter((c) => !(cfg.colsPessoaOcultas || []).includes(c.rot));
  }
  function colsPessoaReg(cfg, rotulo) {
    return [
      { rot: rotulo || singular(cfg), valor: () => 0 },
      { rot: "Processos", valor: (g) => g.length },
      { rot: "Em andamento", valor: (g) => g.filter((p) => !p._concluido && !p._negado).length },
      { rot: "Concluídos", valor: (g) => g.filter((p) => p._concluido).length },
      { rot: "Negados", valor: (g) => g.filter((p) => p._negado).length },
      { rot: "Concluído", prog: (g) => [g.filter((p) => p._concluido).length, g.length] },
    ];
  }
  /* Janela (pop-up) com as oficinas do cadastro OFICINAS sem consultor técnico que têm processo,
     sem contar processos negados e finalizados. Exporta CSV/PDF; clicar numa oficina filtra os processos dela. */
  function janelaOficinasSemConsultor(dados, processos, filtrado, aoVerOficina) {
    const porDoc = new Map();
    for (const p of processos) {
      if (p._negado || p._concluido || ehExcluir(p)) continue;   // negados, finalizados e EXCLUIR não contam
      const k = docDigitos(p.cnpj); if (!k) continue;
      (porDoc.get(k) || porDoc.set(k, []).get(k)).push(p);
    }
    const vistos = new Set(), itens = [];
    for (const o of (dados.listas.oficinas || [])) {
      if (norm(o.consultor || "")) continue;
      const k = docDigitos(o.cnpj); if (!k || vistos.has(k)) continue;
      const ps = porDoc.get(k); if (!ps) continue;
      vistos.add(k);
      const st = new Map(); for (const p of ps) { const s = norm(p.statusSga) || "(sem status)"; st.set(s, (st.get(s) || 0) + 1); }
      itens.push({ nome: o.fantasia || o.nome || o.oficina || "", razao: o.nome || "", cnpj: o.cnpj || "", cidade: o.cidade || "", uf: o.uf || "",
        segmento: o.segmento || "", situacao: o.situacao || "", processos: ps.length,
        atrasados: ps.filter((p) => pendencia(p, dados) === "ATRASADO").length,
        status: [...st.entries()].sort((a, b) => b[1] - a[1]).map(([s, q]) => `${s} (${q})`).join(", ") });
    }
    itens.sort((a, b) => b.processos - a.processos || a.nome.localeCompare(b.nome, "pt-BR"));
    const cab = ["Oficina", "Razão social", "CNPJ", "Cidade", "UF", "Segmento", "Situação", "Processos", "Atrasados", "Status no SGA"];
    const linhaDe = (i) => [i.nome, i.razao, i.cnpj, i.cidade, i.uf, i.segmento, i.situacao, i.processos, i.atrasados, i.status];
    const total = itens.reduce((s, i) => s + i.processos, 0);
    const subtitulo = `${nf.format(itens.length)} oficina(s) do cadastro OFICINAS sem consultor técnico, com ${nf.format(total)} processo(s) — sem contar processos negados e finalizados.${filtrado ? " Segue os filtros do painel." : ""}`;
    const dlg = el("dialog", { class: "janela", "aria-labelledby": "janela-titulo" });
    const fechar = () => { if (dlg.open) dlg.close(); dlg.remove(); };   // remove na hora (não depende do evento "close")
    const topo = el("div", { class: "janela-cab" });
    const tit = el("div");
    tit.append(el("h2", { id: "janela-titulo" }, "Oficinas sem consultor técnico"), el("p", { class: "sub" }, subtitulo + " Clique numa oficina para ver os processos dela."));
    const acoes = el("div", { class: "janela-acoes" });
    const bCsv = el("button", { type: "button", class: "botao" }, "Exportar CSV");
    const bPdf = el("button", { type: "button", class: "botao claro" }, "Exportar PDF");
    const bFechar = el("button", { type: "button", class: "botao claro" }, "Fechar");
    bCsv.addEventListener("click", () => GS.exportarCsv("oficinas-sem-consultor.csv", cab, itens.map(linhaDe)));
    bPdf.addEventListener("click", () => GS.exportarPdf("oficinas-sem-consultor.pdf", { titulo: "Oficinas sem consultor técnico", subtitulo, cabecalho: cab,
      linhas: itens.map((i) => linhaDe(i).map((v) => (typeof v === "number" ? nf.format(v) : v))) }));
    bFechar.addEventListener("click", fechar);
    acoes.append(bCsv, bPdf, bFechar);
    topo.append(tit, acoes);
    const corpo = el("div", { class: "janela-corpo" });
    if (!itens.length) corpo.append(el("div", { class: "vazio" }, "Nenhuma oficina sem consultor com processo (fora negados e finalizados)."));
    else {
      const t = el("table", { class: "dados" });
      const hr = el("tr"); for (const h of cab) hr.append(el("th", { scope: "col" }, h));
      t.appendChild(el("thead")).append(hr);
      const tb = t.appendChild(el("tbody"));
      for (const i of itens) {
        const tr = el("tr", { tabindex: "0", role: "button", "aria-label": `${i.nome}: ${i.processos} processos. Ver os processos da oficina` });
        linhaDe(i).forEach((v, c) => tr.append(el("td", c === 7 || c === 8 ? { class: "num" } : null, typeof v === "number" ? nf.format(v) : v)));
        aoAtivar(tr, () => { fechar(); aoVerOficina(i.nome); });
        tb.append(tr);
      }
      const rol = el("div", { class: "rolagem" }); rol.append(t); corpo.append(rol);
    }
    dlg.append(topo, corpo);
    dlg.addEventListener("close", () => dlg.remove());
    dlg.addEventListener("cancel", (ev) => { ev.preventDefault(); fechar(); });   // Esc
    dlg.addEventListener("click", (ev) => { if (ev.target === dlg) fechar(); });   // clique fora da janela fecha
    for (const velha of document.querySelectorAll("dialog.janela")) velha.remove();
    document.body.append(dlg);
    dlg.showModal();
    bFechar.focus();
  }
  /* Janela (pop-up) do "Regularizado por": quem regularizou o processo e a data (os dois são obrigatórios; em branco, limpa
     os dois). Em "Acessar a lista" muda os nomes disponíveis. aoSalvar({ campo: valor }) grava e devolve true/false. */
  function janelaRegularizado(p, aoSalvar) {
    if (document.querySelector("dialog.janela[open]")) return;
    const dlg = el("dialog", { class: "janela estreita", "aria-labelledby": "janela-titulo" });
    const fechar = () => { if (dlg.open) dlg.close(); dlg.remove(); };
    const titulo = el("h2", { id: "janela-titulo" }), sub = el("p", { class: "sub" }), corpo = el("div", { class: "janela-corpo" });
    const msg = el("p", { class: "janela-msg", role: "status" });
    const avisar = (texto, erro) => { msg.textContent = texto || ""; msg.classList.toggle("erro", !!erro); };
    const botao = (texto, classe, acao) => { const b = el("button", { type: "button", class: "botao" + classe }, texto); b.addEventListener("click", acao); return b; };
    const emMaiusculas = (v) => norm(v).toUpperCase().replace(/\s+/g, " ");
    const lista = () => GS.DB.listas.regularizadores || [];
    // trava a janela enquanto grava e devolve o que a gravação respondeu
    async function gravando(acao) {
      const campos = [...dlg.querySelectorAll("button, select, input")];
      for (const c of campos) c.disabled = true;
      avisar("Salvando…");
      try { return await acao(); } catch (_) { return null; } finally { for (const c of campos) c.disabled = false; }
    }
    const salvo = { nome: norm(p.regularizadoPor), data: p.dataRegularizacao || "" }, escolha = { ...salvo };   // escolha = o que está na tela
    function telaEscolher() {
      titulo.textContent = "Regularizado por";
      sub.textContent = `Protocolo SIGA ${p.protocoloSiga}${p.nome ? " · " + p.nome : ""}`;
      const nomes = lista().slice();
      if (!nomes.includes(escolha.nome)) escolha.nome = salvo.nome;   // o nome escolhido acabou de sair da lista
      if (salvo.nome && !nomes.includes(salvo.nome)) nomes.unshift(salvo.nome);   // nome já salvo que saiu da lista continua aparecendo
      const sel = el("select", { "aria-label": "Quem regularizou" });
      sel.append(el("option", { value: "" }, "(em branco)"));
      for (const n of nomes) sel.append(el("option", { value: n }, n));
      sel.value = escolha.nome;
      sel.addEventListener("change", () => { escolha.nome = sel.value; });
      const hoje = GS.isoDia(new Date());
      const dt = el("input", { type: "date", min: DATA_MIN, max: hoje, "aria-label": "Data da regularização", "aria-required": "true" });
      dt.value = escolha.data;
      dt.addEventListener("input", () => { escolha.data = dt.value; });
      const campo = el("label", { class: "campo" }, "Quem regularizou"), campoData = el("label", { class: "campo" }, "Data da regularização (obrigatória)");
      campo.append(sel); campoData.append(dt);
      const pedir = (texto, controle) => { avisar(texto, true); controle.focus(); };
      const salvar = botao("Salvar", " destaque", async () => {
        const { nome, data } = escolha, limpar = !nome && !!salvo.nome;   // sem nome, limpa o nome e a data
        if (!nome && !limpar) { pedir("Escolha quem regularizou.", sel); return; }
        if (nome && !data) { pedir(dt.validity.badInput ? "Data incompleta. Confira o dia, o mês e o ano." : "Informe a data da regularização.", dt); return; }
        if (nome && (data < DATA_MIN || data > hoje)) { pedir("Data inválida. Confira o ano: só vale data até hoje.", dt); return; }
        const valores = limpar ? { regularizadoPor: "", dataRegularizacao: "" }
          : nome !== salvo.nome ? { regularizadoPor: nome, dataRegularizacao: data } : data !== salvo.data ? { dataRegularizacao: data } : null;
        if (!valores || await gravando(() => aoSalvar(valores))) fechar();
        else avisar(GS.DB.erroAoSalvar || "Não foi possível salvar. Tente de novo.", true);
      });
      const pe = el("div", { class: "janela-acoes" }); pe.append(salvar, botao("Acessar a lista", " claro", telaLista), botao("Cancelar", " claro", fechar));
      avisar(""); corpo.replaceChildren(campo, campoData, msg, pe); sel.focus();
    }
    function telaLista() {
      const originais = lista().slice(), itens = originais.map((n) => ({ de: n, nome: n }));
      titulo.textContent = "Lista de nomes";
      sub.textContent = "Vale para todos os usuários. Mudar ou excluir um nome aqui não altera o que já foi salvo nos processos.";
      const caixa = el("div", { class: "lista-nomes" });
      const novo = el("input", { type: "text", maxlength: "80", "aria-label": "Novo nome", placeholder: "Novo nome" });
      function desenharNomes() {
        caixa.replaceChildren(...itens.map((it) => {
          const l = el("div", { class: "linha-nome" }), inp = el("input", { type: "text", maxlength: "80", "aria-label": "Nome", value: it.nome });
          inp.addEventListener("input", () => { it.nome = inp.value; });
          l.append(inp, botao("Excluir", " claro", () => { itens.splice(itens.indexOf(it), 1); desenharNomes(); novo.focus(); }));
          return l;
        }));
        if (!itens.length) caixa.append(el("div", { class: "vazio" }, "Nenhum nome na lista."));
      }
      function acrescentar() {
        const n = emMaiusculas(novo.value);
        if (!n) { novo.focus(); return true; }
        if (itens.some((it) => emMaiusculas(it.nome) === n)) { avisar(`${n} já está na lista.`, true); return false; }
        itens.push({ de: "", nome: n }); novo.value = ""; avisar(""); desenharNomes(); caixa.scrollTop = caixa.scrollHeight; novo.focus();
        return true;
      }
      novo.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); acrescentar(); } });
      const linhaNovo = el("div", { class: "linha-nome nova" }); linhaNovo.append(novo, botao("Acrescentar", " claro", acrescentar));
      const salvar = botao("Salvar lista", " destaque", async () => {
        if (!acrescentar()) return;   // nome digitado e ainda não acrescentado também entra
        const nomes = itens.map((it) => emMaiusculas(it.nome));
        if (nomes.some((n) => !n)) { avisar("Há um nome em branco. Preencha ou exclua.", true); return; }
        const repetido = nomes.find((n, i) => nomes.indexOf(n) !== i);
        if (repetido) { avisar(`${repetido} está repetido.`, true); return; }
        const adicionar = itens.filter((it) => !it.de).map((it) => emMaiusculas(it.nome));
        const mudancas = { adicionar, excluir: originais.filter((n) => !itens.some((it) => it.de === n)),
          renomear: itens.filter((it) => it.de && emMaiusculas(it.nome) !== it.de).map((it) => ({ de: it.de, para: emMaiusculas(it.nome) })) };
        if (!adicionar.length && !mudancas.excluir.length && !mudancas.renomear.length) { telaEscolher(); return; }
        const r = await gravando(() => GS.DB.salvarLista(mudancas));
        if (!r || !r.ok) { avisar((r && r.erro) || "Não foi possível salvar a lista. Tente de novo.", true); return; }
        if (adicionar.length === 1) escolha.nome = adicionar[0];   // acrescentou um nome: já vem escolhido
        telaEscolher();
        avisar("Lista salva.");
      });
      const pe = el("div", { class: "janela-acoes" }); pe.append(salvar, botao("Voltar", " claro", () => telaEscolher()));
      avisar(""); desenharNomes(); corpo.replaceChildren(caixa, linhaNovo, msg, pe); novo.focus();
    }
    const topo = el("div", { class: "janela-cab" }), tit = el("div"); tit.append(titulo, sub); topo.append(tit);
    dlg.append(topo, corpo);
    dlg.addEventListener("close", () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    telaEscolher();
  }
  function oficinasTabela(corpo) {
    const ofs = (GS.DB.listas.oficinas || []).slice(0, 200);
    const t = el("table", { class: "dados" });
    const cab = el("tr");
    for (const h of ["Oficina", "Cidade", "UF", "Segmento", "Consultor", "Situação"]) cab.append(el("th", { scope: "col" }, h));
    t.appendChild(el("thead")).append(cab);
    const tb = t.appendChild(el("tbody"));
    for (const o of ofs) {
      const tr = el("tr");
      tr.append(el("td", null, o.oficina || o.nome || ""), el("td", null, o.cidade || ""), el("td", null, o.uf || ""),
        el("td", null, o.segmento || ""), el("td", null, o.consultor || ""), el("td", null, o.situacao || ""));
      tb.append(tr);
    }
    const d = el("div", { class: "rolagem" }); d.append(t);
    corpo.replaceChildren(d);
  }
  const motivoDe = (p) => (motivoNegativaValido(p.classif) ? p.classif : "(sem classificação)");
  function motivosNegativa(corpo, linhas, estado, aoClicar) {
    const n = new Map(); let total = 0;
    for (const p of linhas) {
      if (negadoEmAlgumSistema(p)) { const k = motivoDe(p); n.set(k, (n.get(k) || 0) + 1); total++; }
    }
    const ordenado = [...n.entries()].sort((a, b) => b[1] - a[1]);
    const itens = ordenado.slice(0, 9).map(([nome, valor]) => ({ chave: nome, nome, valor, ativa: estado && casa(estado.motivoNeg, nome), unidade: "evento", unidadeP: "eventos" }));
    const resto = ordenado.slice(9).reduce((a, [, v]) => a + v, 0);
    if (resto) itens.push({ nome: `Outros (${ordenado.length - 9})`, valor: resto });
    G.barras(corpo, itens, total, aoClicar, true);
  }

  /* ===================================================== util de carregamento */
  function carregando() {
    const d = el("div", { class: "largura", style: "padding:40px 0;color:var(--mudo)" }, "Carregando…");
    return d;
  }

  /* ===================================================== OFICINAS (página à parte) */
  async function renderOficinas(mount) {
    trilha(["Sinistro", "Oficinas"]);
    mount.replaceChildren(carregando());
    await GS.DB.garantir();
    const todas = ((GS.DB.listas && GS.DB.listas.oficinas) || []).slice();
    // Filtros de valor são multivalorados (arrays, [] = sem filtro); "faltante" é um modo (string).
    const estado = { busca: "", cidade: [], uf: [], consultor: [], situacao: [], segmento: [], faltante: "", ordem: "oficina", desc: false, pagina: 0, porPagina: 10, _multi: {} };
    const COLS = [
      { rot: "Razão social", key: "nome" }, { rot: "Nome fantasia", key: "fantasia" },
      { rot: "CNPJ/CPF", key: "cnpj" }, { rot: "Telefone", key: "telefone" }, { rot: "E-mail", key: "email" },
      { rot: "CEP", key: "cep" }, { rot: "Logradouro", key: "logradouro" }, { rot: "Número", key: "numero" },
      { rot: "Complemento", key: "complemento" }, { rot: "Bairro", key: "bairro" }, { rot: "Cidade", key: "cidade" },
      { rot: "UF", key: "uf" }, { rot: "Segmento", key: "segmento" }, { rot: "Site", key: "site" },
      { rot: "Consultor técnico", key: "consultor" }, { rot: "Processos vinculados", key: "quantidade" }, { rot: "Situação", key: "situacao" },
    ];
    // PDF: colunas de contato e endereço. Sem nome fantasia, repete a razão social; o site vira o link "Acessar".
    const texto = (k) => (o) => (o[k] == null ? "" : String(o[k]));
    const linkSite = (v) => { v = String(v || "").trim(); return /^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(v) ? (/^https?:/i.test(v) ? v : "https://" + v) : ""; };
    const PDF_COLS = [
      ["Nome fantasia", (o) => String(o.fantasia || o.nome || "")], ["CNPJ/CPF", texto("cnpj")], ["Telefone", texto("telefone")],
      ["CEP", texto("cep")], ["Logradouro", texto("logradouro")], ["Nº", texto("numero")], ["Complemento", texto("complemento")],
      ["Bairro", texto("bairro")], ["Cidade", texto("cidade")], ["UF", texto("uf")],
      ["Site", (o) => { const u = linkSite(o.site); return u ? { texto: "Acessar", link: u } : texto("site")(o); }],
    ];
    // Nome fantasia pode faltar: a razão social já é usada como nome de exibição.
    const CAMPOS_FALTANTES = COLS.filter((c) => !["nome", "fantasia", "complemento", "quantidade"].includes(c.key));
    const falta = (o, chave) => !String(o[chave] || "").trim();
    // paginação no padrão SIGA: 10 por página por padrão (seletor 10/20/40/100 no rodapé)

    mount.replaceChildren();
    mount.append(abertura({ etiqueta: "Oficinas" }, "Rede de oficinas",
      "Cadastro das oficinas — contato, consultor responsável, endereço, segmento e situação. Fonte: aba OFICINAS do gerencial."));

    // --- barra de filtros ---
    const distintos = (campo, base = todas) => [...new Set(base.map((o) => (o[campo] || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const fil = el("section", { class: "filtros", "aria-label": "Filtros" });
    const fw = el("div", { class: "largura" });
    const aoMudar = () => { estado.pagina = 0; desenhar(); };
    const { campoMulti, fecharPopovers } = criadorMulti(fw, estado, aoMudar);
    // Hierarquia Estado -> Cidade: as cidades oferecidas seguem a(s) UF(s) selecionada(s).
    const cidadesDisponiveis = () => {
      const base = temFil(estado.uf) ? todas.filter((o) => casa(estado.uf, (o.uf || "").trim())) : todas;
      return [...new Set(base.map((o) => (o.cidade || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    };
    const paresCidade = () => [["", "Todas"], ...cidadesDisponiveis().map((c) => [c, c])];
    const atualizarCidades = () => {
      const disp = new Set(cidadesDisponiveis());
      for (let i = estado.cidade.length - 1; i >= 0; i--) if (!disp.has(estado.cidade[i])) estado.cidade.splice(i, 1);
      if (estado._multi.cidade) estado._multi.cidade.recompor(paresCidade());
    };
    campoMulti("cidade", "Cidade", paresCidade(), estado.cidade);
    campoMulti("uf", "Estado", [["", "Todos"], ...distintos("uf").map((c) => [c, c])], estado.uf, atualizarCidades);
    campoMulti("consultor", "Consultor", [["", "Todos"], ...distintos("consultor").map((c) => [c, c])], estado.consultor);
    campoMulti("situacao", "Situação", [["", "Todas"], ...distintos("situacao").map((c) => [c, c])], estado.situacao);
    campoMulti("segmento", "Segmento", [["", "Todos"], ...distintos("segmento").map((c) => [c, c])], estado.segmento, null, [
      { rotulo: "Funilaria e pintura", dica: "Marca Funilaria, pintura e mecânica, Funilaria e pintura e Prestador – vidros (os que existirem na lista)",
        chaves: ["FUNILARIA PINTURA E MECANICA", "FUNILARIA E PINTURA", "PRESTADOR VIDROS"] }]);
    // "Informação faltante" é um modo (campo único), não um atributo multivalorado.
    const campoSel = (rotulo, chave, pares) => {
      const lab = el("label", { class: "campo" }, rotulo);
      const s = el("select");
      s.replaceChildren(...pares.map(([v, t]) => { const o = el("option", { value: v }, t); if (v === estado[chave]) o.selected = true; return o; }));
      s.addEventListener("change", () => { estado[chave] = s.value; estado.pagina = 0; desenhar(); });
      lab.append(s); fw.append(lab);
      return s;
    };
    const filtroFaltante = campoSel("Informação faltante", "faltante", [["", "Todas"], ["qualquer", "Qualquer campo"],
      ...CAMPOS_FALTANTES.map((c) => [c.key, c.rot])]);
    const busca = el("input", { type: "search", placeholder: "nome, CNPJ, cidade ou consultor" });
    const labB = el("label", { class: "campo" }, "Buscar"); labB.append(busca); fw.append(labB);
    let timer = 0;
    busca.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { estado.busca = busca.value.trim(); estado.pagina = 0; desenhar(); }, 180); });
    const limpar = el("button", { class: "botao claro", type: "button" }, "Limpar filtros");
    limpar.addEventListener("click", () => { mount.replaceChildren(); renderOficinas(mount); });
    fw.append(limpar);
    fil.append(fw);
    mount.append(fil);
    // fecha popovers ao clicar fora (o listener se remove quando a seção sai do DOM)
    const fecharFora = (ev) => { if (!fil.isConnected) { document.removeEventListener("mousedown", fecharFora); return; } if (!ev.target.closest(".campo-multi")) fecharPopovers(); };
    document.addEventListener("mousedown", fecharFora);

    // --- conteúdo ---
    const area = el("div", { class: "conteudo-sec" });
    const w = el("div", { class: "largura" });
    const resumo = el("div", { class: "indicadores" });
    const listaCard = el("section", { class: "cartao" });
    const cabeca = el("div", { class: "cabeca" });
    const tituloWrap = el("div"); tituloWrap.append(el("h2", null, "Oficinas"), el("p", { class: "sub lista-sub" }));
    const exp = botoesExportar(), exportar = exp.csv;
    cabeca.append(tituloWrap, exp.grupo);
    const corpo = el("div");
    listaCard.append(cabeca, corpo);
    w.append(resumo, listaCard);
    area.append(w);
    mount.append(area);

    // `ignorar`: monta as opções de um filtro com todos os OUTROS aplicados (filtros interligados).
    function filtrar(ignorar) {
      const termo = GS.semAcento(estado.busca || "");
      const f = (k) => k !== ignorar && temFil(estado[k]);
      return todas.filter((o) => {
        if (f("cidade") && !casa(estado.cidade, (o.cidade || "").trim())) return false;
        if (f("uf") && !casa(estado.uf, (o.uf || "").trim())) return false;
        if (f("consultor") && !casa(estado.consultor, (o.consultor || "").trim())) return false;
        if (f("situacao") && !casa(estado.situacao, (o.situacao || "").trim())) return false;
        if (f("segmento") && !casa(estado.segmento, (o.segmento || "").trim())) return false;
        if (estado.faltante === "qualquer" && !CAMPOS_FALTANTES.some((c) => falta(o, c.key))) return false;
        if (estado.faltante && estado.faltante !== "qualquer" && !falta(o, estado.faltante)) return false;
        if (termo) { const alvo = GS.semAcento([o.oficina, o.nome, o.fantasia, o.cnpj, o.cidade, o.consultor].join(" ")); if (!alvo.includes(termo)) return false; }
        return true;
      });
    }
    const ROT_TODOS = { cidade: "Todas", uf: "Todos", consultor: "Todos", situacao: "Todas" };
    function recomporFacetas() {
      for (const id of Object.keys(ROT_TODOS)) if (estado._multi[id]) estado._multi[id].recompor([["", ROT_TODOS[id]], ...distintos(id, filtrar(id)).map((c) => [c, c])]);
    }
    function desenhar() {
      recomporFacetas();
      const linhas = filtrar();
      const ufs = new Set(linhas.map((o) => o.uf).filter(Boolean));
      const ativas = linhas.filter((o) => GS.norm(o.situacao).indexOf("ATIV") === 0).length;
      const semConsultor = linhas.filter((o) => falta(o, "consultor")).length;
      const avisoConsultor = indicadorFixo("Sem consultor técnico", nf.format(semConsultor), "clique para ver oficinas", "info", "var(--aviso)");
      const botaoConsultor = el("button", { class: "indicador" + (estado.faltante === "consultor" ? " ativo" : ""), type: "button",
                                             "aria-pressed": estado.faltante === "consultor" ? "true" : "false" });
      botaoConsultor.append(...avisoConsultor.childNodes);
      botaoConsultor.addEventListener("click", () => {
        estado.faltante = estado.faltante === "consultor" ? "" : "consultor";
        filtroFaltante.value = estado.faltante;
        estado.pagina = 0;
        desenhar();
      });
      resumo.replaceChildren(
        indicadorFixo("Oficinas", nf.format(linhas.length), "no cadastro", "oficina"),
        indicadorFixo("Ativas", nf.format(ativas), pct(ativas, linhas.length) + " do total", "concluido", "var(--bom)"),
        indicadorFixo("Estados", nf.format(ufs.size), "UFs atendidas", "info"),
        botaoConsultor,
      );
      const sinal = estado.desc ? -1 : 1;
      const ord = [...linhas].sort((a, b) => sinal * String(a[estado.ordem] ?? "").localeCompare(String(b[estado.ordem] ?? ""), "pt-BR", { numeric: true }));
      if (![10, 20, 40, 100].includes(Number(estado.porPagina))) estado.porPagina = 10;
      const paginas = Math.max(1, Math.ceil(ord.length / estado.porPagina));
      estado.pagina = Math.min(Math.max(0, estado.pagina), paginas - 1);
      const pag = ord.slice(estado.pagina * estado.porPagina, estado.pagina * estado.porPagina + estado.porPagina);
      const table = el("table", { class: "lista" });
      const thead = el("thead"), trCab = el("tr");
      for (const col of COLS) {
        const th = el("th", { scope: "col", tabindex: "0", "aria-sort": estado.ordem === col.key ? (estado.desc ? "descending" : "ascending") : "none" }, col.rot);
        if (estado.ordem === col.key) th.append(el("span", { class: "seta", "aria-hidden": "true" }, estado.desc ? " ▼" : " ▲"));
        aoAtivar(th, () => { if (estado.ordem === col.key) estado.desc = !estado.desc; else { estado.ordem = col.key; estado.desc = false; } estado.pagina = 0; desenhar(); });
        trCab.append(th);
      }
      thead.append(trCab);
      const tbody = el("tbody");
      for (const o of pag) {
        const tr = el("tr");
        for (const col of COLS) {
          const td = el("td");
          const v = o[col.key] == null ? "" : String(o[col.key]);
          if (col.key === "site" && v) { const a = el("a", { href: /^https?:/i.test(v) ? v : "https://" + v, target: "_blank", rel: "noopener" }, v); td.append(a); }
          else td.textContent = v;
          tr.append(td);
        }
        tbody.append(tr);
      }
      if (!pag.length) {
        const tr = el("tr");
        tr.append(el("td", { colspan: String(COLS.length) }, "Nenhuma oficina corresponde aos filtros."));
        tbody.append(tr);
      }
      table.append(thead, tbody);
      const rol = el("div", { class: "rolagem" }); rol.append(table);
      const info = el("span", null, `${nf.format(ord.length)} de ${nf.format(todas.length)} oficinas`);
      const seletorWrap = el("label", { class: "lista-tamanho" });
      seletorWrap.append(el("span", null, "Oficinas por página"));
      const seletor = el("select", { "aria-label": "Quantidade de oficinas por página" });
      for (const qtd of [10, 20, 40, 100]) seletor.append(el("option", { value: String(qtd) }, String(qtd)));
      seletor.value = String(estado.porPagina);
      seletor.addEventListener("change", () => { estado.porPagina = Number(seletor.value); estado.pagina = 0; desenhar(); });
      seletorWrap.append(seletor);
      const ant = el("button", { class: "botao claro", type: "button" }, "Anterior");
      const prox = el("button", { class: "botao claro", type: "button" }, "Próxima");
      ant.disabled = estado.pagina <= 0; prox.disabled = estado.pagina >= paginas - 1;
      ant.addEventListener("click", () => { estado.pagina--; desenhar(); });
      prox.addEventListener("click", () => { estado.pagina++; desenhar(); });
      const pagWrap = el("span", { class: "paginas" }); pagWrap.append(ant, el("span", null, ` ${estado.pagina + 1}/${paginas} `), prox);
      const rod = el("div", { class: "rodape-lista" }); rod.append(info, seletorWrap, pagWrap);
      corpo.replaceChildren(rol, rod);
      for (const s of listaCard.querySelectorAll(".lista-sub")) s.textContent = `${nf.format(ord.length)} de ${nf.format(todas.length)} oficinas, conforme os filtros.`;
      exportar.onclick = () => GS.exportarCsv("oficinas.csv", COLS.map((c) => c.rot), ord.map((o) => COLS.map((c) => o[c.key] == null ? "" : o[c.key])));
      exp.pdf.onclick = () => GS.exportarPdf("oficinas.pdf", {
        titulo: "Rede de oficinas", subtitulo: `${nf.format(ord.length)} oficina(s). Fonte: aba OFICINAS do gerencial.`,
        filtros: resumoFiltros(estado, estado.faltante ? ["Informação faltante: " + filtroFaltante.selectedOptions[0].textContent] : []),
        indicadores: [],   // PDF sem os cartões
        cabecalho: PDF_COLS.map((c) => c[0]), linhas: ord.map((o) => PDF_COLS.map((c) => c[1](o))),
      });
    }

    if (!todas.length) corpo.replaceChildren(el("div", { style: "padding:24px 0;color:var(--mudo)" }, "Nenhuma oficina no cadastro (aba OFICINAS)."));
    else desenhar();
  }

  /* ===================================================== PREENCHIMENTO */
  GS.renderFormulario = null; // definido em formulario.js
  function renderPreenchimento(chave, mount) {
    if (GS.renderFormulario) return GS.renderFormulario(chave, mount, GS._helpers);
    mount.replaceChildren(el("div", { class: "largura", style: "padding:40px 0" }, "Preenchimento indisponível."));
  }

  /* ===================================================== roteador */
  function rotaAtual() {
    const h = (location.hash || "").replace(/^#\/?/, "");
    return h || "inicio";
  }
  function navegar() {
    pararAtualizacaoDashboard();
    const rota = rotaAtual();
    marcarAtivo(rota.split("/").slice(0, 2).join("/"));
    document.body.classList.remove("menu-aberto", "com-barra");
    for (const n of document.querySelectorAll(".salvar")) n.remove();   // limpa barra de salvar de uma tela anterior
    window.scrollTo(0, 0);
    const mount = document.getElementById("conteudo");
    const [sec, chave] = rota.split("/");
    if (sec === "oficinas") { renderOficinas(mount); return; }   // página de oficinas (todos os setores)
    if (sec === "transcricoes") { GS.renderTranscricoes(mount); return; }
    // bloqueio por papel: setor fora do permitido cai no primeiro dashboard liberado
    if (sec === "dashboard" && GS.SETORES[chave] && !podeVer(chave)) {
      const alvo = dashVisiveis()[0];
      location.replace(alvo ? "#/dashboard/" + alvo : "#/inicio");
      return;
    }
    if (sec === "dashboard" && GS.SETORES[chave] && GS.SETORES[chave].comissao) GS.renderComissao(chave, mount);   // comissao.js
    else if (sec === "dashboard" && GS.SETORES[chave]) renderDashboard(chave, mount);
    else if (sec === "preenchimento" && GS.ORDEM_PREENCHIMENTO.includes(chave)) renderPreenchimento(chave, mount);
    else if (sec === "preenchimento" && GS.SETORES[chave]) { location.replace("#/dashboard/" + chave); }  // preenchimento desativado p/ este setor
    else renderInicio(mount);
  }

  // expõe para formulario.js e comissao.js reaproveitarem helpers
  GS._helpers = { resumoFiltros, PEND, ORDEM_PEND, selo, pendencia, pessoaDe, abertura, indicadorFixo, cartao, carregando, trilha, construirFiltros, lerFiltros, aplicarFiltros, barrasPorCampo, tabelaPessoas, colsPessoaPend, colsPessoaReg, valorColuna, listaProcessos, indicadores, renderOficinas, modeloVeiculo, modeloPrincipal,
                  criadorMulti, criadorCelula, botoesExportar, alterna, casa, porArr, rotaAtual };

  document.addEventListener("DOMContentLoaded", async () => {
    try { await GS.DB.garantir(); } catch (_) {}   // resolve o papel antes de montar o menu
    construirShell();
    window.addEventListener("hashchange", navegar);
    navegar();
  });
})();

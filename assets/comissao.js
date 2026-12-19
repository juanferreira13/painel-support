/* ------------------------------------------------------------------------- *
 * comissao.js — dashboards "Comissão Analistas" e "Comissão Reguladores".
 *
 * O cálculo vem pronto de /api/comissao (regras em api/_comissao.js); aqui ficam os filtros, os cards e o único campo
 * digitado, só pela coordenação: a data de admissão dos analistas.
 * ------------------------------------------------------------------------- */
(function () {
  "use strict";
  const GS = window.GS, { el, nf, moeda, mesRotulo, dataBr, aoAtivar, plural } = GS;
  const G = GS.graficos, SEM_ANALISTA = "(sem analista)";
  // os arquivados e cancelados que entram na comissão; aparecem sempre, mesmo zerados no mês
  const A_CONSIDERAR = [["ARQUIVADO CONSIDERAR", "Arquivados a considerar"], ["CANCELADO CONSIDERAR", "Cancelados a considerar"]];
  const soma = (lista, campo) => lista.reduce((s, l) => s + (l[campo] || 0), 0);
  const valorCsv = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const FAZ_PARTE = { sim: "Sim", nao: "Não", pendente: "Falta a data de admissão" };

  function seloDireito(direito, completa) {
    if (!direito) return el("span", null, "—");
    return el("span", { class: "selo-direito " + direito }, FAZ_PARTE[direito] + (direito === "nao" && completa ? " · 3 meses em " + dataBr(completa) : ""));
  }

  /* Janela da data de admissão: incluir, trocar ou apagar. aoSalvar(data) grava ("" apaga) e devolve o erro ou "". */
  function janelaAdmissao(nome, atual, aoSalvar) {
    if (document.querySelector("dialog.janela[open]")) return;
    const dlg = el("dialog", { class: "janela estreita", "aria-labelledby": "janela-titulo" }), origem = document.activeElement;
    const fechar = () => { if (dlg.open) dlg.close(); dlg.remove(); if (origem && origem.isConnected) origem.focus({ preventScroll: true }); };
    const msg = el("p", { class: "janela-msg", role: "status" }), avisar = (texto, erro) => { msg.textContent = texto; msg.classList.toggle("erro", !!erro); };
    const botao = (texto, classe, acao) => { const b = el("button", { type: "button", class: "botao" + classe }, texto); b.addEventListener("click", acao); return b; };
    const MIN = "1980-01-01", hoje = GS.isoDia(new Date()), inp = el("input", { type: "date", min: MIN, max: hoje, "aria-label": "Data de admissão de " + nome });
    inp.value = atual;
    async function gravar(data) {
      const campos = [...dlg.querySelectorAll("button, input")];
      for (const c of campos) c.disabled = true;
      avisar("Salvando…");
      const erro = await aoSalvar(data);
      if (!erro) { fechar(); return; }
      for (const c of campos) c.disabled = false;
      avisar(erro, true);
    }
    function salvar() {
      const v = inp.value, pedir = (texto) => { avisar(texto, true); inp.focus(); };
      if (inp.validity.badInput) return pedir("Data incompleta. Confira o dia, o mês e o ano.");
      if (!v) return pedir("Informe a data de admissão.");
      if (v < MIN || v > hoje) return pedir("Data inválida. Confira o ano: só vale data até hoje.");
      if (v === atual) return fechar();
      gravar(v);
    }
    inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); salvar(); } });
    const cab = el("div", { class: "janela-cab" }), tit = el("div"), corpo = el("div", { class: "janela-corpo" }), campo = el("label", { class: "campo" }, "Data de admissão"), pe = el("div", { class: "janela-acoes" });
    tit.append(el("h2", { id: "janela-titulo" }, "Data de admissão"), el("p", { class: "sub" }, nome)); cab.append(tit);
    campo.append(inp);
    pe.append(botao("Salvar", " destaque", salvar));
    if (atual) pe.append(botao("Apagar data", " claro", () => gravar("")));
    pe.append(botao("Cancelar", " claro", fechar));
    corpo.append(campo, msg, pe); dlg.append(cab, corpo);
    dlg.addEventListener("cancel", (ev) => { ev.preventDefault(); fechar(); });   // Esc
    for (const velha of document.querySelectorAll("dialog.janela")) velha.remove();
    document.body.append(dlg);
    dlg.showModal(); inp.focus();
  }

  GS.renderComissao = async function (chave, mount) {
    const H = GS._helpers, cfg = GS.SETORES[chave], tipo = cfg.comissao, ehAnalista = tipo === "analistas";
    const naTela = () => H.rotaAtual() === "dashboard/" + chave;
    H.trilha(["Sinistro", "Dashboards", cfg.rotulo]);
    mount.replaceChildren(H.carregando());

    const url = "/api/comissao?tipo=" + tipo;
    async function pedir(op) {
      const r = await fetch(url, Object.assign({ headers: { accept: "application/json" }, cache: "no-store" }, op));
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.comissao) throw new Error(j.erro || "Não foi possível falar com o servidor (" + r.status + ").");
      return j;
    }
    let dados;
    function receber(j) {
      const nomes = (j.eventos && j.eventos.campos) || [];
      const eventos = ((j.eventos && j.eventos.linhas) || []).map((l) => {
        const e = Object.fromEntries(nomes.map((c, i) => [c, l[i]]));
        return { analista: e.analista || SEM_ANALISTA, statusSga: e.status, dataComunicado: e.data, protocoloSga: e.protocolo, nome: e.nome, placa: e.placa, cobertura: e.tipo, evento: e.evento };
      });
      const deVistoria = (j.vistorias && j.vistorias.campos) || [];
      const vistorias = ((j.vistorias && j.vistorias.linhas) || []).map((l) => Object.fromEntries(deVistoria.map((c, i) => [c, l[i]])));
      dados = Object.assign(j, { eventos, vistorias });
    }
    try { receber(await pedir()); }
    catch (e) {
      if (!naTela()) return;
      const cx = el("div", { class: "largura", style: "padding:40px 0" }), de_novo = el("button", { class: "botao claro", type: "button" }, "Tentar de novo");
      de_novo.addEventListener("click", () => GS.renderComissao(chave, mount));
      cx.append(el("p", null, "Não foi possível carregar a comissão. " + e.message), de_novo);
      mount.replaceChildren(cx);
      return;
    }
    if (!naTela()) return;

    const edita = !!dados.podeEditar;
    const estado = { mes: dados.meses[0], pessoa: [], fsga: [], _multi: {} }, estadoVist = { _multi: {} };   // cada lista guarda a própria ordem e página
    const campoPessoa = ehAnalista ? "Analista" : "Regulador";
    const cfgVist = { ordemPadrao: "data", unidade: "Vistorias", colunas: [{ rot: "Data realizada", key: "data", classe: "fixo", tipo: "data" }, { rot: "Tipo", key: "tipo", classe: "fixo" }, { rot: "Nome", key: "nome" },
      { rot: "Placa", key: "placa", classe: "fixo" }, { rot: campoPessoa, key: "pessoa" }, { rot: "Observação", key: "obs" }] };

    /* ------------------------------------------------ gravação: uma de cada vez, para a resposta mais nova ser a última */
    let fila = Promise.resolve(), salvando = 0;
    function salvar(corpo) {   // devolve o erro ou ""
      salvando++;
      const vez = fila.then(async () => {
        try { receber(await pedir({ method: "POST", headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(corpo) })); }
        catch (e) { return e.message || "Não foi possível salvar. Tente de novo."; }
        if (naTela()) atualizar();
        return "";
      }).finally(() => { salvando--; });
      fila = vez;
      return vez;
    }

    /* ------------------------------------------------ filtros */
    const sec = el("section", { class: "filtros", "aria-label": "Filtros" }), barra = el("div", { class: "largura" });
    const mudou = () => { for (const e of [estado, estadoVist]) if (e.lista) e.lista.pagina = 0; atualizar(); };
    const { campoMulti, fecharPopovers, rotularCampo } = H.criadorMulti(barra, estado, mudou, (id) => GS.fonteFiltro(cfg, id));
    const selMes = el("select"), labMes = rotularCampo("mes", "Mês", selMes);
    const sincMes = () => {
      selMes.replaceChildren(...dados.meses.map((m) => el("option", { value: m }, mesRotulo(m) + (m === dados.mesAtual ? " (em andamento)" : ""))));
      selMes.value = estado.mes;
    };
    sincMes();
    selMes.addEventListener("change", () => { estado.mes = selMes.value; mudou(); });
    labMes.append(selMes); barra.append(labMes);
    campoMulti("pessoa", campoPessoa, [["", "Todos"]], estado.pessoa);
    if (ehAnalista) campoMulti("fsga", "Status SGA", [["", "Todos"]], estado.fsga);
    const limpar = el("button", { class: "botao claro", type: "button" }, "Limpar filtros");
    limpar.addEventListener("click", () => { estado.pessoa.length = 0; estado.fsga.length = 0; estado.mes = dados.meses[0]; sincMes(); mudou(); });
    barra.append(limpar); sec.append(barra);
    const fecharFora = (ev) => { if (!sec.isConnected) { document.removeEventListener("mousedown", fecharFora); return; } if (!ev.target.closest(".campo-multi")) fecharPopovers(); };
    document.addEventListener("mousedown", fecharFora);

    /* ------------------------------------------------ cards */
    const avisos = el("div", { class: "avisos-comissao" }), resumo = el("div", { class: "indicadores" }), grade = el("div", { class: "grade" });
    const area = el("div", { class: "conteudo-sec" }), w = el("div", { class: "largura" });
    w.append(avisos, resumo, grade); area.append(w);
    mount.replaceChildren(H.abertura(cfg, cfg.tituloDash, cfg.ledeDash), sec, area);

    // eventos e vistorias no mesmo quadro: as abas no canto de cima, à esquerda, escolhem a visão
    let mostrarVisao = null;
    function quadroComAbas(visoes) {
      const q = H.cartao("com-abas"), faixa = el("div", { class: "abas-quadro", role: "tablist", "aria-label": "Ver por evento ou por vistoria" }), itens = [];
      mostrarVisao = (id) => {
        for (const v of itens) {
          const on = v.id === id;
          v.aba.classList.toggle("ativo", on); v.aba.setAttribute("aria-selected", String(on)); v.aba.tabIndex = on ? 0 : -1; v.painel.hidden = !on;
        }
      };
      for (const [id, rotulo, cards] of visoes) {
        const aba = el("button", { type: "button", role: "tab", id: "aba-" + id, "aria-controls": "painel-" + id }, rotulo);
        const painel = el("div", { class: "grade", role: "tabpanel", id: "painel-" + id, "aria-labelledby": "aba-" + id });
        painel.append(...cards.map((c) => c.c));
        aba.addEventListener("click", () => mostrarVisao(id));
        aba.addEventListener("keydown", (ev) => {
          const passo = { ArrowRight: 1, ArrowLeft: -1 }[ev.key];
          if (!passo) return;
          ev.preventDefault();
          const v = itens[(itens.findIndex((x) => x.id === id) + passo + itens.length) % itens.length];
          mostrarVisao(v.id); v.aba.focus();
        });
        faixa.append(aba); q.corpo.append(painel); itens.push({ id, aba, painel });
      }
      q.c.prepend(faixa); mostrarVisao(visoes[0][0]);
      return q.c;
    }

    const R$ = (v) => moeda.format(v), v$ = dados.valores;
    const comExportar = (classe, titulo, sub) => {
      const c = H.cartao(classe), exp = H.botoesExportar(), cab = el("div", { class: "cabeca" }), t = el("div", { class: "titulo-comissao" }), p = el("p", { class: "sub" }, sub);
      t.append(el("h2", null, titulo), p); cab.append(t, exp.grupo); c.c.prepend(cab);
      return Object.assign(c, { exp, sub: p });
    };
    const cTabela = comExportar("", `Comissão por ${campoPessoa.toLowerCase()}`, ehAnalista
      ? `Cada evento e cada vistoria valem ${R$(v$.evento)}. Os eventos de quem ainda não completou 3 meses são divididos igualmente entre os analistas com direito que tiveram evento no mês. Clique em um analista para filtrar.`
      : `Cada vistoria vale ${R$(v$.vistoriaReguladores)}. As quantidades vêm da planilha de vistorias. Clique em um regulador para filtrar.`);
    const tabelaCx = el("div", { class: "rolagem" });
    cTabela.corpo.append(tabelaCx);
    const cBarras = H.cartao(ehAnalista ? "quatro par-comissao" : "", "Total da comissão", `Em reais, por ${campoPessoa.toLowerCase()}. Clique para filtrar.`);
    grade.append(cTabela.c, cBarras.c);
    const cVistMes = H.cartao("", `Vistorias por mês e ${campoPessoa.toLowerCase()}`, `Quantidades da planilha de vistorias, pela data realizada. Clique em um número ou em um total para ver aquele mês ou aquele ${campoPessoa.toLowerCase()}.`);
    const cListaVist = comExportar("", "Vistorias do mês", "");
    let cAdmissao, cMatriz, cLista;
    if (ehAnalista) {
      cAdmissao = H.cartao("oito par-comissao", "Data de admissão dos analistas", "Quem teve evento nos 3 meses que terminam no mês escolhido, ou vistoria no mês. " + (edita ? "Clique na data para informar, editar ou apagar. Ela fica guardada e não se perde quando a base é atualizada." : "A data é preenchida pela coordenação."));
      cMatriz = H.cartao("", "Eventos por analista e status SGA", "Eventos do mês pela data do comunicado. Arquivado, cancelado e excluir não entram; os marcados como CONSIDERAR entram. Clique em um número ou em um total para ver os eventos.");
      cLista = comExportar("", "Eventos do mês", "");
      grade.append(cAdmissao.c, quadroComAbas([["evento", "Por evento", [cMatriz, cLista]], ["vistoria", "Por vistoria", [cVistMes, cListaVist]]]));
    } else grade.append(cVistMes.c, cListaVist.c);

    const filtraPessoa = (nome) => { H.alterna(estado.pessoa, nome); mudou(); };
    const daPessoa = (nome) => !estado.pessoa.length || estado.pessoa.includes(nome);
    const ativa = (nome) => H.casa(estado.pessoa, nome);

    /* ------------------------------------------------ tabela da comissão */
    const COLUNAS = ehAnalista
      ? [["Analista"], ["Data de admissão", (l) => dataBr(l.admissao) || "—", "", false, "admissao"], ["Tem direito", (l) => FAZ_PARTE[l.direito] || "—", "", false, "direito"], ["Eventos", (l) => l.eventos, "eventos"], [`Eventos × ${R$(v$.evento)}`, (l) => l.valorEventos, "valorEventos", true],
         ["Divisão", (l) => l.divisao, "divisao", true], ["Vistorias", (l) => l.vistorias, "vistorias"], [`Vistorias × ${R$(v$.vistoriaAnalistas)}`, (l) => l.valorVistorias, "valorVistorias", true], ["Total da comissão", (l) => l.total, "total", true]]
      : [["Regulador"], ["Vistorias", (l) => l.vistorias, "vistorias"], [`Total da comissão (× ${R$(v$.vistoriaReguladores)})`, (l) => l.total, "total", true]];
    const semCalculo = (l) => ehAnalista && l.direito === "pendente";   // sem a data de admissão não há valor
    const textoCelula = (l, [, de, , dinheiro], fmt) => { const v = de(l); return dinheiro ? (semCalculo(l) ? "—" : fmt(v)) : v == null ? "—" : typeof v === "number" ? nf.format(v) : v; };
    // data de admissão: para a coordenação é um botão que abre a janela; para os demais, só o texto
    function celulaAdmissao(td, nome, admissao) {
      if (!edita) { td.textContent = dataBr(admissao) || "—"; return; }
      let b = td.querySelector("button");
      if (!b) {
        b = el("button", { type: "button", class: "cel-escolha editar-admissao" });
        b.append(el("span"), GS.svgIcone(GS.ICONES.preencher, "var(--verde-700)", 14));
        b.addEventListener("click", (ev) => { ev.stopPropagation(); janelaAdmissao(nome, b.dataset.data, (data) => salvar({ admissao: { nome, data } })); });   // sem o clique da linha, que filtra
        b.addEventListener("keydown", (ev) => ev.stopPropagation());
        td.append(b);
      }
      b.dataset.data = admissao || "";
      b.classList.toggle("vazia", !admissao);
      b.firstChild.textContent = dataBr(admissao) || "Informar data";
      b.title = admissao ? "Clique para editar a data de admissão" : "Clique para informar a data de admissão";
      b.setAttribute("aria-label", `Data de admissão de ${nome}: ${dataBr(admissao) || "em branco"}. Editar`);
    }
    const direitoEm = (p) => (!p.admissao ? "pendente" : p.completa.slice(0, 7) <= estado.mes ? "sim" : "nao");
    let linhasTela = [], desenhoTabela = "", celulas = new Map();

    const linhasComissao = (doStatus) => dados.comissao[estado.mes].linhas.filter((l) => daPessoa(l.nome) && (!doStatus || doStatus.has(l.nome)));
    function desenharTabela(linhas) {
      linhasTela = linhas;
      const desenho = estado.mes + "|" + linhas.map((l) => l.nome).join("|");
      if (desenho !== desenhoTabela) {   // só refaz quando muda quem aparece: assim o foco continua no botão da data
        desenhoTabela = desenho; celulas = new Map();
        const t = el("table", { class: "dados comissao" }), cab = el("tr"), corpo = el("tbody");
        for (const [rot] of COLUNAS) cab.append(el("th", { scope: "col" }, rot));
        t.appendChild(el("thead")).append(cab);
        for (const l of linhas) {
          const tr = el("tr", { tabindex: "0", role: "button" }), tds = COLUNAS.map(() => el("td"));
          tds[0].textContent = l.nome;
          tr.append(...tds); aoAtivar(tr, () => filtraPessoa(l.nome));
          corpo.append(tr); celulas.set(l.nome, { tr, tds });
        }
        if (!linhas.length) { const tr = el("tr"); tr.append(el("td", { colspan: COLUNAS.length, class: "vazio" }, ehAnalista ? "Nenhum analista com os filtros atuais." : "Nenhuma vistoria com os filtros atuais.")); corpo.append(tr); }
        const pe = el("tr"); celulas.set("", { tds: COLUNAS.map((c, i) => { const td = el(i ? "td" : "th", i ? null : { scope: "row" }, i ? "" : "Total"); pe.append(td); return td; }) });
        t.append(corpo); t.appendChild(el("tfoot")).append(pe);
        tabelaCx.replaceChildren(t);
      }
      for (const l of linhas) {
        const { tr, tds } = celulas.get(l.nome);
        tr.classList.toggle("ativa", ativa(l.nome));
        tr.setAttribute("aria-label", `${l.nome}: ${semCalculo(l) ? "comissão não calculada" : R$(l.total)}. Filtrar`);
        COLUNAS.forEach((c, i) => {
          if (!i) return;
          if (c[4] === "admissao") { celulaAdmissao(tds[i], l.nome, l.admissao); return; }
          if (c[4] === "direito") { tds[i].replaceChildren(seloDireito(l.direito, l.completa)); return; }
          tds[i].textContent = textoCelula(l, c, R$); tds[i].classList.toggle("zero", !c[1](l));
        });
      }
      COLUNAS.forEach((c, i) => { if (i && c[2]) celulas.get("").tds[i].textContent = c[3] ? R$(soma(linhas, c[2])) : nf.format(soma(linhas, c[2])); });
    }
    const tituloMes = () => mesRotulo(estado.mes) + (estado.mes === dados.mesAtual ? " (em andamento)" : "");
    const totais = (fmt) => COLUNAS.map((c, i) => (!i ? "Total" : !c[2] ? "" : c[3] ? fmt(soma(linhasTela, c[2])) : nf.format(soma(linhasTela, c[2]))));
    const linhasExportar = (fmt) => linhasTela.map((l) => COLUNAS.map((c, i) => (i ? textoCelula(l, c, fmt) : l.nome))).concat([totais(fmt)]);
    const arquivo = (ext) => `${chave}-${estado.mes}.${ext}`;
    cTabela.exp.csv.addEventListener("click", () => GS.exportarCsv(arquivo("csv"), COLUNAS.map((c) => c[0]), linhasExportar(valorCsv)));
    cTabela.exp.pdf.addEventListener("click", () => GS.exportarPdf(arquivo("pdf"), {
      titulo: `${cfg.tituloDash} · ${tituloMes()}`, subtitulo: "", filtros: H.resumoFiltros(estado, ["Mês: " + tituloMes()]), indicadores: GS.lerIndicadores(resumo),
      cabecalho: COLUNAS.map((c) => c[0]), linhas: linhasExportar(R$),
    }));

    /* ------------------------------------------------ datas de admissão */
    let desenhoAdmissao = "", linhasAdm = new Map();
    function desenharAdmissao(doStatus) {
      const equipe = dados.equipe[estado.mes].filter((p) => daPessoa(p.nome) && (!doStatus || doStatus.has(p.nome)));
      const desenho = estado.mes + "|" + equipe.map((p) => p.nome).join("|");
      if (desenho !== desenhoAdmissao) {
        desenhoAdmissao = desenho; linhasAdm = new Map();
        if (!equipe.length) { cAdmissao.corpo.replaceChildren(el("div", { class: "vazio" }, "Nenhum analista com os filtros atuais.")); return; }
        const t = el("table", { class: "dados admissao" }), cab = el("tr"), corpo = el("tbody"), i = dados.meses.indexOf(estado.mes);
        const mesesAntes = [2, 1, 0].map((n) => { const [a, m] = estado.mes.split("-").map(Number), k = a * 12 + m - 1 - n; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`; });
        for (const rot of ["Analista", "Data de admissão", "Direito em " + mesRotulo(estado.mes), ...mesesAntes.map((m) => "Eventos " + mesRotulo(m))]) cab.append(el("th", { scope: "col" }, rot));
        t.appendChild(el("thead")).append(cab);
        for (const p of equipe) {
          const tr = el("tr", { tabindex: "0", role: "button", "aria-label": `${p.nome}. Filtrar` }), tdData = el("td"), direito = el("td");
          tr.append(el("td", null, p.nome), tdData, direito, ...p.eventos.map((n) => el("td", n ? null : { class: "zero" }, nf.format(n))));
          aoAtivar(tr, () => filtraPessoa(p.nome));
          corpo.append(tr); linhasAdm.set(p.nome, { tr, tdData, direito });
        }
        t.append(corpo);
        const rol = el("div", { class: "rolagem" }); rol.append(t); cAdmissao.corpo.replaceChildren(rol);
      }
      for (const p of equipe) {
        const l = linhasAdm.get(p.nome);
        l.tr.classList.toggle("ativa", ativa(p.nome));
        celulaAdmissao(l.tdData, p.nome, p.admissao);
        l.direito.replaceChildren(seloDireito(direitoEm(p), p.completa));
      }
    }

    /* ------------------------------------------------ matriz de vistorias por mês: o clique escolhe o mês e a pessoa */
    let antesDoClique = null;
    const cliqueMatriz = {
      ativa: (mes, nome) => (mes === undefined || mes === estado.mes) && (nome === undefined || (estado.pessoa.length === 1 && estado.pessoa[0] === nome)),
      clicar(mes, nome) {
        const foto = { mes: estado.mes, pessoa: estado.pessoa.slice() };
        const novo = cliqueMatriz.ativa(mes, nome) ? antesDoClique || { mes: estado.mes, pessoa: [] } : { mes: mes || estado.mes, pessoa: nome === undefined ? foto.pessoa : [nome] };
        antesDoClique = cliqueMatriz.ativa(mes, nome) ? null : foto;
        estado.mes = novo.mes; H.porArr(estado.pessoa, ...novo.pessoa); sincMes(); mudou();
      },
    };
    const celula = ehAnalista ? H.criadorCelula(estado, () => mudou())("pessoa", "fsga") : null;

    const comRolagem = (card) => { let r = card.corpo.querySelector(".rolagem"); if (!r) { r = el("div", { class: "rolagem" }); card.corpo.replaceChildren(r); } return r; };
    const aviso = (classe, texto) => { const a = el("div", { class: "aviso " + classe }); a.append(GS.svgIcone(GS.ICONES[classe === "atencao" ? "atraso" : "info"], classe === "atencao" ? "var(--aviso)" : "var(--verde-600)", 18), el("p", null, texto)); return a; };

    // o que ficou de fora da contagem de vistorias do mês, com a placa para achar a linha na planilha
    function notasVistoria() {
      const aba = dados.abasVistoria[estado.mes], rot = mesRotulo(estado.mes), um = (l) => l.length === 1;
      if (dados.vistoriasErro) return [aviso("atencao", "Não foi possível ler a planilha de vistorias agora. Os valores abaixo estão sem as vistorias.")];
      if (!aba) return [aviso("info", `A planilha de vistorias não tem vistorias de ${rot}.`)];
      const nota = (lista, motivo) => (lista.length ? [aviso("info", `${plural(lista.length, "vistoria", "vistorias")} da aba “${aba.aba}” ${um(lista) ? "está" : "estão"} ${motivo} e não ${um(lista) ? "entra" : "entram"} em ${rot}: ${lista.join(", ")}.`)] : []);
      return [...nota(aba.semPessoa, `sem ${campoPessoa.toLowerCase()}`), ...nota(aba.semData, "sem data realizada"), ...nota(aba.foraDoMes, "com data de outro mês")];
    }

    // indicador de um status a considerar: o clique filtra esse status e mostra a visão por evento
    function indicadorStatus(rotulo, n, status) {
      const fixo = H.indicadorFixo(rotulo, nf.format(n), n ? "entram na comissão" : "nenhum no mês", "tabela"), on = estado.fsga.includes(status);
      if (!n && !on) return fixo;
      const b = el("button", { type: "button", class: "indicador" + (on ? " ativo" : ""), "aria-pressed": String(on), "data-status": status });
      b.append(...fixo.childNodes);
      b.addEventListener("click", () => { H.porArr(estado.fsga, ...(on ? [] : [status])); mostrarVisao("evento"); mudou(); });
      return b;
    }

    function atualizar() {
      const mesAberto = estado.mes === dados.mesAtual, notas = [], ind = [];
      const doMes = dados.eventos.filter((e) => e.dataComunicado.slice(0, 7) === estado.mes);
      const eventos = doMes.filter((e) => daPessoa(e.analista) && (!estado.fsga.length || estado.fsga.includes(e.statusSga)));
      const doStatus = estado.fsga.length ? new Set(eventos.map((e) => e.analista)) : null;
      const linhas = linhasComissao(doStatus), mes = dados.comissao[estado.mes];
      // opções de cada filtro: o que existe no mês com o outro filtro aplicado
      const opcoes = (nomes) => [["", "Todos"], ...[...new Set(nomes)].sort((a, b) => a.localeCompare(b, "pt-BR")).map((n) => [n, n])];
      estado._multi.pessoa.recompor(opcoes(ehAnalista
        ? doMes.filter((e) => !estado.fsga.length || estado.fsga.includes(e.statusSga)).map((e) => e.analista).concat(estado.fsga.length ? [] : mes.linhas.map((l) => l.nome), estado.fsga.length ? [] : dados.equipe[estado.mes].map((p) => p.nome))
        : dados.meses.flatMap((m) => dados.comissao[m].linhas.map((l) => l.nome))));
      if (ehAnalista) estado._multi.fsga.recompor(opcoes(doMes.filter((e) => daPessoa(e.analista)).map((e) => e.statusSga)));

      if (ehAnalista) {
        const semAnalista = doMes.filter((e) => e.analista === SEM_ANALISTA).length, comDireito = linhas.filter((l) => l.direito === "sim").length;
        const valorEventos = soma(linhas, "valorEventos") + soma(linhas, "divisao"), divididos = soma(linhas, "divisao"), vist = linhas.filter((l) => l.direito === "sim");
        if (mes.pendentes.length) notas.push(aviso("atencao", `Falta a data de admissão de ${mes.pendentes.join(", ")}. ${edita ? "Clique em “Informar data” na tabela abaixo. " : ""}Sem ela não dá para saber quem tem direito: ${mes.pendentes.length === 1 ? "essa pessoa fica" : "essas pessoas ficam"} sem cálculo e os valores dos outros ainda podem mudar.`));
        if (mes.aDividir && !mes.recebem) notas.push(aviso("atencao", `${plural(mes.aDividir, "evento é", "eventos são")} de quem ainda não tem direito, mas não há analista com direito para receber a divisão.`));
        if (semAnalista) notas.push(aviso("info", `${plural(semAnalista, "evento do mês está", "eventos do mês estão")} sem analista responsável no SGA e não ${semAnalista === 1 ? "entra" : "entram"} na comissão.`));
        if (estado.fsga.length) notas.push(aviso("info", "O filtro de status muda a matriz e a lista de eventos. O valor da comissão é sempre o do mês inteiro de cada analista."));
        const doStatusNoMes = (status) => doMes.filter((e) => e.statusSga === status && daPessoa(e.analista)).length, considerados = A_CONSIDERAR.reduce((s, [status]) => s + doStatusNoMes(status), 0);
        ind.push(["Eventos do mês", nf.format(eventos.length), eventos.length !== doMes.length ? `de ${nf.format(doMes.length)} no mês` : considerados ? `com ${nf.format(considerados)} a considerar` : "nenhum a considerar", "tabela"],
          ...A_CONSIDERAR.map(([status, rotulo]) => indicadorStatus(rotulo, doStatusNoMes(status), status)),
          ["Analistas com direito", `${comDireito} de ${linhas.length}`, "3 meses de casa até o fim do mês", "analistas"],
          ["Comissão de eventos", R$(valorEventos), divididos ? `${R$(divididos)} vieram da divisão` : `${R$(v$.evento)} por evento`, "dinheiro"],
          ["Vistorias do mês", nf.format(soma(linhas, "vistorias")), "da planilha de vistorias", "reguladores"],
          ["Comissão de vistorias", R$(soma(linhas, "valorVistorias")), plural(soma(vist, "vistorias"), "vistoria", "vistorias") + ` × ${R$(v$.vistoriaAnalistas)}`, "dinheiro"],
          ["Total da comissão", R$(soma(linhas, "total")), mesAberto ? "mês em andamento" : mesRotulo(estado.mes), "dinheiro"]);
      } else {
        const com = linhas.filter((l) => l.vistorias);
        ind.push(["Vistorias do mês", nf.format(soma(linhas, "vistorias")), "da planilha de vistorias", "tabela"], ["Reguladores com vistoria", nf.format(com.length), mesRotulo(estado.mes), "reguladores"],
          ["Total da comissão", R$(soma(linhas, "total")), `${R$(v$.vistoriaReguladores)} por vistoria`, "dinheiro"]);
      }
      notas.push(...notasVistoria());
      if (mesAberto) notas.push(aviso("info", "Mês em andamento: os valores mudam até o fim do mês."));
      avisos.replaceChildren(...notas);
      const focado = resumo.contains(document.activeElement) ? document.activeElement.dataset.status : "";
      resumo.replaceChildren(...ind.map((i) => (Array.isArray(i) ? H.indicadorFixo(...i) : i)));
      if (focado) { const b = resumo.querySelector(`[data-status="${focado}"]`); if (b) b.focus({ preventScroll: true }); }
      desenharTabela(linhas);
      G.barras(cBarras.corpo, linhas.filter((l) => l.total > 0).sort((a, b) => b.total - a.total).map((l) => ({ chave: l.nome, nome: l.nome, valor: l.total, texto: R$(l.total), ativa: ativa(l.nome) })), soma(linhas, "total"), filtraPessoa, true);
      if (ehAnalista) {
        desenharAdmissao(doStatus);
        G.matriz(comRolagem(cMatriz), eventos, (e) => e.analista, (e) => e.statusSga, celula.clicar, "Analista", "Status SGA", celula.ativa,
          { unidade: "eventos", colunasFixas: A_CONSIDERAR.map(([status]) => status).filter((s) => !estado.fsga.length || estado.fsga.includes(s)) });
        cLista.sub.textContent = `${plural(eventos.length, "evento", "eventos")} em ${tituloMes()}. Ordene clicando nos títulos das colunas.`;
        H.listaProcessos(cLista.corpo, eventos, cfg, estado);
      }
      const todas = dados.vistorias.filter((v) => daPessoa(v.pessoa)), vistorias = todas.filter((v) => v.data.slice(0, 7) === estado.mes && (!doStatus || doStatus.has(v.pessoa)));
      if (todas.length) G.matriz(comRolagem(cVistMes), todas, (v) => v.data.slice(0, 7), (v) => v.pessoa, cliqueMatriz.clicar, "Mês", campoPessoa, cliqueMatriz.ativa, { unidade: "vistorias" });
      else comRolagem(cVistMes).replaceChildren(el("div", { class: "vazio" }, "Nenhuma vistoria com os filtros atuais."));
      cListaVist.sub.textContent = `${plural(vistorias.length, "vistoria", "vistorias")} em ${tituloMes()}. Ordene clicando nos títulos das colunas.`;
      H.listaProcessos(cListaVist.corpo, vistorias, cfgVist, estadoVist);
      for (const id in estado._multi) estado._multi[id].sincroniza();
    }
    function exportarLista(card, cfgLista, est, nome, titulo) {
      const cab = cfgLista.colunas.map((c) => c.rot), linhas = () => (est.ordenadas || []).map((p) => cfgLista.colunas.map((c) => H.valorColuna(p, c, cfgLista)));
      card.exp.csv.addEventListener("click", () => GS.exportarCsv(`${nome}-${arquivo("csv")}`, cab, linhas()));
      card.exp.pdf.addEventListener("click", () => GS.exportarPdf(`${nome}-${arquivo("pdf")}`, { titulo: `${titulo} · ${tituloMes()}`, subtitulo: card.sub.textContent,
        filtros: H.resumoFiltros(estado, ["Mês: " + tituloMes()]), indicadores: [], cabecalho: cab, linhas: linhas() }));
    }
    if (ehAnalista) exportarLista(cLista, cfg, estado, "eventos", "Eventos da comissão");
    exportarLista(cListaVist, cfgVist, estadoVist, "vistorias", "Vistorias da comissão");
    atualizar();

    // Ao voltar para a aba do navegador, busca de novo (se ninguém estiver com a janela da data aberta nem salvando)
    const digitando = () => salvando > 0 || !!document.querySelector("dialog.janela[open]");
    async function aoVoltar() {
      if (!area.isConnected) { document.removeEventListener("visibilitychange", aoVoltar); return; }
      if (document.hidden || digitando()) return;
      let j; try { j = await pedir(); } catch (_) { return; }   // falha temporária: fica o que já está na tela
      if (!area.isConnected || digitando()) return;
      receber(j); desenhoTabela = desenhoAdmissao = "";
      if (!dados.meses.includes(estado.mes)) estado.mes = dados.meses[0];
      sincMes(); atualizar();
    }
    document.addEventListener("visibilitychange", aoVoltar);
  };
})();

/* ------------------------------------------------------------------------- *
 * comissao.js — dashboards "Comissão Analistas" e "Comissão Reguladores".
 *
 * O cálculo vem pronto de /api/comissao (regras em api/_comissao.js); aqui ficam os filtros, os cards e os dois
 * campos que só a coordenação digita: a data de admissão dos analistas e a quantidade de vistorias.
 * ------------------------------------------------------------------------- */
(function () {
  "use strict";
  const GS = window.GS, { el, nf, moeda, mesRotulo, dataBr, aoAtivar, plural } = GS;
  const G = GS.graficos, SEM_ANALISTA = "(sem analista)";
  const soma = (lista, campo) => lista.reduce((s, l) => s + (l[campo] || 0), 0);
  const valorCsv = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const FAZ_PARTE = { sim: "Sim", nao: "Não", pendente: "Falta a data de admissão" };

  function seloDireito(direito, completa) {
    if (!direito) return el("span", null, "—");
    return el("span", { class: "selo-direito " + direito }, FAZ_PARTE[direito] + (direito === "nao" && completa ? " · 3 meses em " + dataBr(completa) : ""));
  }

  // Quantidade digitada na tabela: grava ao sair do campo, com Enter ou depois de uma pausa. `gravar(v)` devolve o erro ou "".
  function campoQuantidade(valor, rotulo, gravar) {
    const inp = el("input", { type: "text", inputmode: "numeric", maxlength: "4", class: "edit-cel quantidade", "aria-label": rotulo, autocomplete: "off" });
    inp.value = valor == null ? "" : String(valor);
    let confirmado = inp.value, pedido = inp.value, espera = null;
    const marcar = (classe, aviso) => { inp.classList.remove("salvo", "erro"); if (classe) inp.classList.add(classe); inp.title = aviso || ""; };
    async function enviar() {
      clearTimeout(espera);
      const texto = inp.value.trim();
      if (!/^\d*$/.test(texto)) { marcar("erro", "Use só números. Não foi salvo."); return; }
      const v = texto && String(Number(texto));
      if (v === pedido) return;
      pedido = v;
      const erro = await gravar(v);
      if (!erro) confirmado = v; else if (pedido === v) pedido = confirmado;
      if (inp.value.trim() !== texto) return;   // a pessoa continuou digitando
      marcar(erro ? "erro" : "salvo", erro);
      if (!erro) setTimeout(() => inp.classList.remove("salvo"), 2200);
    }
    inp.addEventListener("input", () => { marcar(""); clearTimeout(espera); espera = setTimeout(enviar, 1500); });
    inp.addEventListener("blur", enviar);
    inp.addEventListener("click", (ev) => ev.stopPropagation());   // o clique na linha filtra o painel
    inp.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter") enviar(); });
    return inp;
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
      dados = Object.assign(j, { eventos });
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
    const estado = { mes: dados.meses[0], pessoa: [], fsga: [], _multi: {} };
    const extras = new Map();   // mês -> nomes incluídos agora, ainda sem quantidade
    const campoPessoa = ehAnalista ? "Analista" : "Regulador";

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
    const mudou = () => { if (estado.lista) estado.lista.pagina = 0; atualizar(); };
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

    const R$ = (v) => moeda.format(v), v$ = dados.valores;
    const comExportar = (classe, titulo, sub) => {
      const c = H.cartao(classe), exp = H.botoesExportar(), cab = el("div", { class: "cabeca" }), t = el("div", { class: "titulo-comissao" }), p = el("p", { class: "sub" }, sub);
      t.append(el("h2", null, titulo), p); cab.append(t, exp.grupo); c.c.prepend(cab);
      return Object.assign(c, { exp, sub: p });
    };
    const cTabela = comExportar("", `Comissão por ${campoPessoa.toLowerCase()}`, ehAnalista
      ? `Cada evento e cada vistoria valem ${R$(v$.evento)}. Os eventos de quem ainda não completou 3 meses são divididos igualmente entre os analistas com direito que tiveram evento no mês. Clique em um analista para filtrar.`
      : `Cada vistoria vale ${R$(v$.vistoriaReguladores)}. Clique em um regulador para filtrar.`);
    const tabelaCx = el("div", { class: "rolagem" }), abaixo = el("div");
    cTabela.corpo.append(tabelaCx, abaixo);
    const cBarras = H.cartao(ehAnalista ? "quatro par-comissao" : "cinco", "Total da comissão", `Em reais, por ${campoPessoa.toLowerCase()}. Clique para filtrar.`);
    grade.append(cTabela.c, cBarras.c);
    let cAdmissao, cMatriz, cLista;
    if (ehAnalista) {
      cAdmissao = H.cartao("oito par-comissao", "Data de admissão dos analistas", "Quem teve evento nos 3 meses que terminam no mês escolhido. " + (edita ? "Clique na data para informar, editar ou apagar. Ela fica guardada e não se perde quando a base é atualizada." : "A data é preenchida pela coordenação."));
      cMatriz = H.cartao("", "Eventos por analista e status SGA", "Eventos do mês pela data do comunicado. Arquivado, cancelado e excluir não entram; os marcados como CONSIDERAR entram. Clique em um número ou em um total para ver os eventos.");
      cLista = comExportar("", "Eventos do mês", "");
      grade.append(cAdmissao.c, cMatriz.c, cLista.c);
    } else {
      cMatriz = H.cartao("sete", "Vistorias por mês e regulador", "Quantidades digitadas pela coordenação. Clique em um número ou em um total para ver aquele mês ou aquele regulador.");
      grade.append(cMatriz.c);
    }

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

    function linhasComissao(doStatus) {
      const mes = dados.comissao[estado.mes].linhas, tem = new Set(mes.map((l) => l.nome)), fora = [];
      const nova = (nome) => { if (!tem.has(nome)) { const p = ehAnalista && (dados.admissoes || {})[nome] || { admissao: "", completa: "" };
        tem.add(nome); fora.push({ nome, ...p, direito: ehAnalista ? direitoEm(p) : "", incluido: true, eventos: 0, vistorias: null, valorEventos: 0, divisao: 0, valorVistorias: 0, total: 0 }); } };
      if (edita) {
        if (!ehAnalista) for (const p of dados.equipe[estado.mes]) nova(p.nome);
        for (const nome of extras.get(estado.mes) || []) nova(nome);
      }
      return mes.concat(fora).filter((l) => daPessoa(l.nome) && (!doStatus || doStatus.has(l.nome))).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    }
    function desenharTabela(linhas) {
      linhasTela = linhas;
      const desenho = estado.mes + "|" + linhas.map((l) => l.nome).join("|");
      if (desenho !== desenhoTabela) {   // só refaz quando muda quem aparece: assim quem está digitando não perde o campo
        desenhoTabela = desenho; celulas = new Map();
        const t = el("table", { class: "dados comissao" }), cab = el("tr"), corpo = el("tbody"), mes = estado.mes;
        for (const [rot] of COLUNAS) cab.append(el("th", { scope: "col" }, rot));
        t.appendChild(el("thead")).append(cab);
        for (const l of linhas) {
          const tr = el("tr", { tabindex: "0", role: "button" }), tds = COLUNAS.map(() => el("td"));
          tds[0].textContent = l.nome;
          const iV = COLUNAS.findIndex((c) => c[2] === "vistorias");
          let campo = null;
          if (edita) tds[iV].append(campo = campoQuantidade(l.vistorias, `Vistorias de ${l.nome} em ${mesRotulo(mes)}`, (v) => salvar({ vistorias: { mes, nome: l.nome, quantidade: v } })));
          tr.append(...tds); aoAtivar(tr, () => filtraPessoa(l.nome));
          corpo.append(tr); celulas.set(l.nome, { tr, tds, campo });
        }
        if (!linhas.length) { const tr = el("tr"); tr.append(el("td", { colspan: COLUNAS.length, class: "vazio" }, ehAnalista ? "Nenhum analista com os filtros atuais." : "Nenhuma vistoria digitada neste mês.")); corpo.append(tr); }
        const pe = el("tr"); celulas.set("", { tds: COLUNAS.map((c, i) => { const td = el(i ? "td" : "th", i ? null : { scope: "row" }, i ? "" : "Total"); pe.append(td); return td; }) });
        t.append(corpo); t.appendChild(el("tfoot")).append(pe);
        tabelaCx.replaceChildren(t);
      }
      for (const l of linhas) {
        const { tr, tds, campo } = celulas.get(l.nome);
        tr.classList.toggle("ativa", ativa(l.nome));
        tr.setAttribute("aria-label", `${l.nome}: ${semCalculo(l) ? "comissão não calculada" : R$(l.total)}. Filtrar`);
        COLUNAS.forEach((c, i) => {
          if (!i || (campo && c[2] === "vistorias")) return;
          if (c[4] === "admissao") { celulaAdmissao(tds[i], l.nome, l.admissao); return; }
          if (c[4] === "direito") { tds[i].replaceChildren(seloDireito(l.direito, l.completa)); return; }
          tds[i].textContent = textoCelula(l, c, R$); tds[i].classList.toggle("zero", !c[1](l));
        });
      }
      COLUNAS.forEach((c, i) => { if (i && c[2]) celulas.get("").tds[i].textContent = c[3] ? R$(soma(linhas, c[2])) : nf.format(soma(linhas, c[2])); });
    }
    // Incluir quem não aparece sozinho (ex.: regulador que não está como vistoriador na base)
    if (edita) {
      const f = el("form", { class: "incluir-nome" }), lista = el("datalist", { id: "nomes-comissao" });
      const inp = el("input", { type: "text", list: "nomes-comissao", class: "edit-cel", maxlength: "80", placeholder: `Nome do ${campoPessoa.toLowerCase()}`, "aria-label": `Nome do ${campoPessoa.toLowerCase()} para incluir`, autocomplete: "off" });
      const aviso = el("span", { class: "sub", role: "status" });
      const conhecidos = () => [...new Set(dados.meses.flatMap((m) => dados.equipe[m].map((p) => p.nome)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
      lista.append(...conhecidos().map((n) => el("option", { value: n })));
      f.append(el("span", null, `Falta algum ${campoPessoa.toLowerCase()} na tabela? Inclua o nome:`), inp, lista, el("button", { class: "botao claro", type: "submit" }, "Incluir"), aviso);
      f.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const nome = inp.value.trim().toUpperCase().replace(/\s+/g, " ");
        if (!/^\p{L}[\p{L}\p{M}\p{N} .'’()-]{1,79}$/u.test(nome)) { aviso.textContent = "Escreva o nome começando com uma letra."; return; }
        aviso.textContent = ""; inp.value = "";
        if (!extras.has(estado.mes)) extras.set(estado.mes, new Set());
        extras.get(estado.mes).add(nome);
        if (!daPessoa(nome)) estado.pessoa.length = 0;
        estado.fsga.length = 0;
        mudou();
        const c = celulas.get(nome); if (c && c.campo) c.campo.focus();
      });
      abaixo.append(f);
    }
    const tituloMes = () => mesRotulo(estado.mes) + (estado.mes === dados.mesAtual ? " (em andamento)" : "");
    const totais = (fmt) => COLUNAS.map((c, i) => (!i ? "Total" : !c[2] ? "" : c[3] ? fmt(soma(linhasTela, c[2])) : nf.format(soma(linhasTela, c[2]))));
    const linhasExportar = (fmt) => linhasTela.filter((l) => !l.incluido)
      .map((l) => COLUNAS.map((c, i) => (i ? textoCelula(l, c, fmt) : l.nome))).concat([totais(fmt)]);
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

    /* ------------------------------------------------ matriz de vistorias dos reguladores (cada vistoria = uma linha) */
    let antesDoClique = null;
    const cliqueMatriz = ehAnalista ? null : {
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
        : dados.meses.flatMap((m) => dados.comissao[m].linhas.map((l) => l.nome)).concat(edita ? dados.equipe[estado.mes].map((p) => p.nome) : [])));
      if (ehAnalista) estado._multi.fsga.recompor(opcoes(doMes.filter((e) => daPessoa(e.analista)).map((e) => e.statusSga)));

      if (ehAnalista) {
        const semAnalista = doMes.filter((e) => e.analista === SEM_ANALISTA).length, comDireito = linhas.filter((l) => l.direito === "sim").length;
        const valorEventos = soma(linhas, "valorEventos") + soma(linhas, "divisao"), divididos = soma(linhas, "divisao"), vist = linhas.filter((l) => l.direito === "sim");
        if (mes.pendentes.length) notas.push(aviso("atencao", `Falta a data de admissão de ${mes.pendentes.join(", ")}. ${edita ? "Clique em “Informar data” na tabela abaixo. " : ""}Sem ela não dá para saber quem tem direito: ${mes.pendentes.length === 1 ? "essa pessoa fica" : "essas pessoas ficam"} sem cálculo e os valores dos outros ainda podem mudar.`));
        if (mes.aDividir && !mes.recebem) notas.push(aviso("atencao", `${plural(mes.aDividir, "evento é", "eventos são")} de quem ainda não tem direito, mas não há analista com direito para receber a divisão.`));
        if (semAnalista) notas.push(aviso("info", `${plural(semAnalista, "evento do mês está", "eventos do mês estão")} sem analista responsável no SGA e não ${semAnalista === 1 ? "entra" : "entram"} na comissão.`));
        if (estado.fsga.length) notas.push(aviso("info", "O filtro de status muda a matriz e a lista de eventos. O valor da comissão é sempre o do mês inteiro de cada analista."));
        ind.push(["Eventos do mês", nf.format(eventos.length), eventos.length === doMes.length ? "arquivados e cancelados fora" : `de ${nf.format(doMes.length)} no mês`, "tabela"],
          ["Analistas com direito", `${comDireito} de ${linhas.length}`, "3 meses de casa até o fim do mês", "analistas"],
          ["Comissão de eventos", R$(valorEventos), divididos ? `${R$(divididos)} vieram da divisão` : `${R$(v$.evento)} por evento`, "dinheiro"],
          ["Comissão de vistorias", R$(soma(linhas, "valorVistorias")), plural(soma(vist, "vistorias"), "vistoria", "vistorias") + ` × ${R$(v$.vistoriaAnalistas)}`, "reguladores"],
          ["Total da comissão", R$(soma(linhas, "total")), mesAberto ? "mês em andamento" : mesRotulo(estado.mes), "dinheiro"]);
      } else {
        const com = linhas.filter((l) => l.vistorias);
        if (!mes.linhas.length && !edita) notas.push(aviso("info", `Nenhuma vistoria digitada em ${mesRotulo(estado.mes)}. As quantidades são preenchidas pela coordenação.`));   // para quem digita, a página não pode "subir" ao salvar a primeira
        ind.push(["Vistorias do mês", nf.format(soma(linhas, "vistorias")), "digitadas pela coordenação", "tabela"], ["Reguladores com vistoria", nf.format(com.length), mesRotulo(estado.mes), "reguladores"],
          ["Total da comissão", R$(soma(linhas, "total")), `${R$(v$.vistoriaReguladores)} por vistoria`, "dinheiro"]);
      }
      if (mesAberto) notas.push(aviso("info", "Mês em andamento: os valores mudam até o fim do mês."));
      avisos.replaceChildren(...notas);
      resumo.replaceChildren(...ind.map(([r, v, n, ic]) => H.indicadorFixo(r, v, n, ic)));
      desenharTabela(linhas);
      G.barras(cBarras.corpo, linhas.filter((l) => l.total > 0).sort((a, b) => b.total - a.total).map((l) => ({ chave: l.nome, nome: l.nome, valor: l.total, texto: R$(l.total), ativa: ativa(l.nome) })), soma(linhas, "total"), filtraPessoa, true);
      if (ehAnalista) {
        desenharAdmissao(doStatus);
        G.matriz(comRolagem(cMatriz), eventos, (e) => e.analista, (e) => e.statusSga, celula.clicar, "Analista", "Status SGA", celula.ativa, { unidade: "eventos" });
        cLista.sub.textContent = `${plural(eventos.length, "evento", "eventos")} em ${tituloMes()}. Ordene clicando nos títulos das colunas.`;
        H.listaProcessos(cLista.corpo, eventos, cfg, estado);
      } else {
        const todas = dados.meses.flatMap((m) => dados.comissao[m].linhas.filter((l) => daPessoa(l.nome)).flatMap((l) => Array.from({ length: l.vistorias }, () => ({ mes: m, nome: l.nome }))));
        if (todas.length) G.matriz(comRolagem(cMatriz), todas, (v) => v.mes, (v) => v.nome, cliqueMatriz.clicar, "Mês", "Regulador", cliqueMatriz.ativa, { unidade: "vistorias" });
        else comRolagem(cMatriz).replaceChildren(el("div", { class: "vazio" }, "Nenhuma vistoria digitada ainda."));
      }
      for (const id in estado._multi) estado._multi[id].sincroniza();
    }
    if (ehAnalista) {
      const cab = cfg.colunas.map((c) => c.rot), linhasLista = () => (estado.ordenadas || []).map((p) => cfg.colunas.map((c) => H.valorColuna(p, c, cfg)));
      cLista.exp.csv.addEventListener("click", () => GS.exportarCsv(`eventos-${arquivo("csv")}`, cab, linhasLista()));
      cLista.exp.pdf.addEventListener("click", () => GS.exportarPdf(`eventos-${arquivo("pdf")}`, { titulo: `Eventos da comissão · ${tituloMes()}`, subtitulo: cLista.sub.textContent,
        filtros: H.resumoFiltros(estado, ["Mês: " + tituloMes()]), indicadores: [], cabecalho: cab, linhas: linhasLista() }));
    }
    atualizar();

    // Ao voltar para a aba do navegador, busca de novo (se ninguém estiver digitando nem salvando)
    const digitando = () => salvando > 0 || (document.activeElement && area.contains(document.activeElement) && document.activeElement.tagName === "INPUT");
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

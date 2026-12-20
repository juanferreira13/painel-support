/* ------------------------------------------------------------------------- *
 * base.js — fundação compartilhada (namespace global GS)
 * Helpers de DOM, formatadores, ícones, tooltip e gráficos SVG.
 * Mesma linguagem dos painéis do sinistro, reaproveitada em todas as telas.
 * ------------------------------------------------------------------------- */
(function () {
  "use strict";
  const GS = (window.GS = window.GS || {});

  /* ----------------------------------------------------------- DOM */
  function el(tag, atributos, texto) {
    const e = document.createElement(tag);
    for (const k in atributos || {}) {
      if (k === "class") e.className = atributos[k];
      else if (k === "html") e.innerHTML = atributos[k];
      else e.setAttribute(k, atributos[k]);
    }
    // Tudo o que vem de dados entra como texto (nunca HTML): evita injeção.
    if (texto !== undefined && texto !== null) e.textContent = texto;
    return e;
  }
  const NS = "http://www.w3.org/2000/svg";
  function svg(tag, atributos, texto) {
    const e = document.createElementNS(NS, tag);
    for (const k in atributos || {}) e.setAttribute(k, atributos[k]);
    if (texto !== undefined) e.textContent = texto;
    return e;
  }
  function svgIcone(d, cor, tamanho) {
    const s = svg("svg", { viewBox: "0 0 24 24", width: tamanho || 15, height: tamanho || 15, "aria-hidden": "true" });
    s.appendChild(svg("path", { d, fill: cor || "currentColor" }));
    return s;
  }
  function aoAtivar(alvo, acao) {
    alvo.addEventListener("click", acao);
    alvo.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); acao(); } });
  }

  /* ----------------------------------------------------------- ícones (traçados 24x24) */
  const ICONES = {
    inicio: "M12 3 2 12h3v8h6v-6h2v6h6v-8h3L12 3Z",
    sinistro: "M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h12v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-8l-2.08-5.99ZM6.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3ZM5 11l1.5-4.5h11L19 11H5Z",
    analistas: "M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm-8 0a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-2.7 0-8 1.3-8 4v3h9v-3c0-1 .4-1.9 1-2.6A13 13 0 0 0 8 13Zm8 0c-.4 0-.9 0-1.4.1 1.3 1 2.4 2.3 2.4 3.9v3h7v-3c0-2.7-5.3-4-8-4Z",
    reguladores: "M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Zm-1 13-3.5-3.5 1.4-1.4L11 12.2l4.1-4.1 1.4 1.4L11 15Z",
    consultores: "M3 4h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-6l-3 3-3-3H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm3 5v2h12V9H6Zm0 4v2h8v-2H6Z",
    preencher: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25Zm17.71-10.21a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83Z",
    tabela: "M3 3h18v18H3V3Zm2 2v4h6V5H5Zm8 0v4h6V5h-6Zm-8 6v4h6v-4H5Zm8 0v4h6v-4h-6Zm-8 6v2h6v-2H5Zm8 0v2h6v-2h-6Z",
    relogio: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2.2a7.8 7.8 0 1 1 0 15.6 7.8 7.8 0 0 1 0-15.6ZM11 6.5v6.1l4.6 2.8 1.1-1.8-3.5-2.1V6.5H11Z",
    atraso: "M12 2 1.5 20.5h21L12 2Zm-1.1 6.6h2.2v6h-2.2v-6Zm1.1 7.4a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Z",
    concluido: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.4 14.2-4.2-4.2 1.5-1.5 2.7 2.7 5.9-5.9 1.5 1.5-7.4 7.4Z",
    info: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.1 8.4h2.2v7h-2.2v-7Zm1.1-4.1a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Z",
    seta: "M13.5 5.5 12.1 7l4 4H4v2h12.1l-4 4 1.4 1.5 6.5-6.5-6.5-6.5Z",
    oficina: "M22 9 12 3 2 9v2h2v8h6v-5h4v5h6v-8h2V9Zm-10 1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z",
    dinheiro: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm.9 15.5v1.3h-1.6v-1.3c-1.6-.2-2.8-1.1-2.9-2.7h1.7c.1.8.7 1.3 1.9 1.3 1.1 0 1.7-.5 1.7-1.2 0-.6-.4-1-1.9-1.4-2-.5-3.1-1.1-3.1-2.7 0-1.4 1.1-2.3 2.6-2.5V6.7h1.6v1.3c1.5.3 2.4 1.2 2.5 2.6h-1.7c-.1-.7-.6-1.2-1.6-1.2-1 0-1.6.5-1.6 1.1 0 .6.5.9 1.9 1.3 2.1.5 3.1 1.2 3.1 2.8 0 1.4-1 2.4-2.6 2.6Z",
    sair: "M16 17v-3H9v-4h7V7l5 5-5 5ZM14 2a2 2 0 0 1 2 2v2h-2V4H5v16h9v-2h2v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9Z",
  };
  GS.ICONES = ICONES;

  /* ----------------------------------------------------------- formatadores */
  const nf = new Intl.NumberFormat("pt-BR");
  const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "–");
  const pct1 = (a, b) => (b ? (100 * a / b).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : "–");
  const pad = (n) => String(n).padStart(2, "0");
  const isoDia = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const HOJE = isoDia(new Date());
  const dataBr = (iso) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "");
  const momentoBr = (iso) => (iso ? dataBr(iso) + (iso.length > 10 ? " " + iso.slice(11, 16) : "") : "");
  const diaUtc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const diasEntre = (a, b) => Math.round((diaUtc(b) - diaUtc(a)) / 864e5);
  const semAcento = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
  const norm = (s) => String(s ?? "").replace(/\r\n/g, "\n").trim();
  const vazio = (s) => (s === "" || s === null || s === undefined ? "(vazio)" : s);
  const plural = (n, um, varios) => nf.format(n) + " " + (n === 1 ? um : varios);
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const mesRotulo = (ym) => MESES[+ym.slice(5, 7) - 1] + "/" + ym.slice(2, 4);
  Object.assign(GS, { el, svg, svgIcone, aoAtivar, nf, moeda, pct, pct1, isoDia, HOJE, dataBr, momentoBr,
                      diasEntre, semAcento, norm, vazio, plural, MESES, mesRotulo });

  /* ----------------------------------------------------------- tooltip (hover e foco) */
  let dica;
  function garantirDica() {
    if (!dica) dica = document.getElementById("dica") || document.body.appendChild(el("div", { id: "dica", role: "status", "aria-live": "polite" }));
    return dica;
  }
  function mostrarDica(alvo, valor, linhas, evento) {
    const d = garantirDica();
    d.replaceChildren(el("b", null, valor), ...linhas.map((t) => el("span", null, t)));
    const r = alvo.getBoundingClientRect();
    const x = evento && evento.clientX ? evento.clientX : r.left + r.width / 2;
    const y = evento && evento.clientY ? evento.clientY : r.top;
    d.classList.add("visivel");
    const dd = d.getBoundingClientRect();
    d.style.left = Math.max(8, Math.min(window.innerWidth - dd.width - 8, x + 14)) + "px";
    d.style.top = Math.max(8, y - dd.height - 12) + "px";
  }
  const esconderDica = () => dica && dica.classList.remove("visivel");
  function comDica(alvo, conteudo) {
    alvo.addEventListener("pointermove", (e) => { const [v, l] = conteudo(); mostrarDica(alvo, v, l, e); });
    alvo.addEventListener("pointerleave", esconderDica);
    alvo.addEventListener("focus", () => { const [v, l] = conteudo(); mostrarDica(alvo, v, l); });
    alvo.addEventListener("blur", esconderDica);
  }
  Object.assign(GS, { comDica, esconderDica });

  /* ----------------------------------------------------------- gráfico: barras horizontais */
  function barras(caixa, itens, total, aoClicar, longas) {
    if (!itens.length || !itens.some((i) => i.valor > 0)) {
      caixa.replaceChildren(el("div", { class: "vazio" }, "Nada a mostrar com os filtros atuais."));
      return;
    }
    const max = Math.max(...itens.map((i) => i.valor), 1);
    const lista = el("div", { class: longas ? "barras longas" : "barras" });
    for (const item of itens) {
      const linha = el("div", { class: "linha" + (item.ativa ? " ativa" : ""), tabindex: "0" });
      const nome = el("div", { class: "nome", title: item.nome });
      if (item.icone) nome.append(svgIcone(ICONES[item.icone] || item.icone, item.cor || "var(--verde-600)", 14));
      nome.append(el("span", null, item.nome));
      const trilho = el("div", { class: "trilho" });
      const barra = el("div", { class: "barra" });
      barra.style.width = (100 * item.valor / max) + "%";
      if (!item.valor) barra.style.visibility = "hidden";
      trilho.append(barra);
      linha.append(nome, trilho, el("div", { class: "numero" }, item.texto || nf.format(item.valor)));   // texto = valor já formatado (ex.: em reais)
      comDica(linha, () => [item.texto || plural(item.valor, item.unidade || "processo", item.unidadeP || "processos"),
                            [item.nome, pct1(item.valor, total) + " do total filtrado"]]);
      if (aoClicar && item.chave !== undefined) {
        linha.setAttribute("role", "button");
        linha.setAttribute("aria-label", `${item.nome}: ${item.texto || item.valor}. Filtrar a lista`);
        aoAtivar(linha, () => aoClicar(item.chave));
      }
      lista.append(linha);
    }
    caixa.replaceChildren(lista);
  }

  /* ----------------------------------------------------------- gráfico: colunas por mês */
  function passoLimpo(max, alvo) {
    const bruto = max / alvo, p = Math.pow(10, Math.floor(Math.log10(bruto || 1)));
    return [1, 2, 5, 10].map((k) => k * p).find((s) => s >= bruto) || p;
  }
  function colunasMes(caixa, eixo, conta, rotuloDica, aoClicar, ativa) {
    if (!eixo.length) { caixa.replaceChildren(el("div", { class: "vazio" }, "Sem dados para o período.")); return; }
    const W = Math.max(320, caixa.clientWidth || 640), H = 250, m = { t: 18, r: 8, b: 30, l: 44 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const max = Math.max(...eixo.map((k) => conta.get(k) || 0), 1);
    const passo = passoLimpo(max, 4), teto = Math.ceil(max / passo) * passo;
    const y = (v) => m.t + ph - (v / teto) * ph;
    const faixa = pw / eixo.length, larg = Math.max(3, Math.min(24, faixa - 2));
    const g = svg("svg", { class: "grafico", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Eventos por mês" });
    for (let v = 0; v <= teto; v += passo) {
      g.append(svg("line", { class: v ? "grade-y" : "base", x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }));
      g.append(svg("text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end" }, nf.format(v)));
    }
    const cada = Math.ceil(eixo.length / Math.max(1, Math.floor(pw / 52)));
    const maior = eixo.reduce((a, k) => ((conta.get(k) || 0) > (conta.get(a) || 0) ? k : a), eixo[0]);
    eixo.forEach((k, i) => {
      const v = conta.get(k) || 0, cx = m.l + faixa * i + faixa / 2, topo = y(v), alt = m.t + ph - topo, r = Math.min(4, alt, larg / 2);
      const clicavel = aoClicar && v > 0;
      const selec = ativa && (Array.isArray(ativa) ? ativa.includes(k) : k === ativa);
      const grupo = svg("g", { class: "mes" + (selec ? " ativa" : ""), tabindex: "0", role: clicavel ? "button" : "img", "aria-label": `${mesRotulo(k)}: ${nf.format(v)}${clicavel ? ". Filtrar" : ""}` });
      if (v > 0) grupo.append(svg("path", { class: "coluna" + (k === maior ? " maximo" : ""), d: `M${cx - larg / 2},${m.t + ph} V${topo + r} Q${cx - larg / 2},${topo} ${cx - larg / 2 + r},${topo} H${cx + larg / 2 - r} Q${cx + larg / 2},${topo} ${cx + larg / 2},${topo + r} V${m.t + ph} Z` }));
      grupo.append(svg("rect", { class: "alvo", x: m.l + faixa * i, y: m.t, width: faixa, height: ph }));
      comDica(grupo, () => [nf.format(v) + " eventos", rotuloDica ? rotuloDica(k, v) : [mesRotulo(k)]]);
      if (clicavel) aoAtivar(grupo, () => aoClicar(k));
      g.append(grupo);
      if (i % cada === 0) g.append(svg("text", { x: cx, y: H - 10, "text-anchor": "middle" }, mesRotulo(k)));
      // balão escuro na barra de maior valor; o rótulo da última barra segue como antes
      if (v > 0 && k === maior) {
        const txt = nf.format(v), bw = txt.length * 7.5 + 18, by = topo - 28 >= 2 ? topo - 28 : topo + 8;
        g.append(svg("rect", { class: "balao", x: cx - bw / 2, y: by, width: bw, height: 20, rx: 10 }));
        g.append(svg("text", { class: "balao-txt", x: cx, y: by + 14, "text-anchor": "middle" }, txt));
      } else if (v > 0 && i === eixo.length - 1) g.append(svg("text", { class: "valor", x: cx, y: topo - 6, "text-anchor": "middle" }, nf.format(v)));
    });
    caixa.replaceChildren(g);
  }

  /* ----------------------------------------------------------- gráfico: matriz de calor (SIGA x SGA) */
  // aoClicar(a, b) e selecionada(a, b) recebem a célula; nos totais falta o lado que foi somado: (a) = total da linha,
  // (undefined, b) = total da coluna e () = total geral, que só é clicável com `totalGeral`.
  function matriz(caixa, linhas, getA, getB, aoClicar, rotA, rotB, selecionada, { classeCelula, totalGeral, unidade = "processos", colunasFixas = [] } = {}) {   // colunasFixas: aparecem mesmo sem nenhum
    rotA = rotA || "SIGA"; rotB = rotB || "SGA";
    if (!linhas.length) { caixa.replaceChildren(el("div", { class: "vazio" }, "Nenhum evento com os filtros atuais.")); return; }
    const n = new Map(), porA = new Map(), porB = new Map(), geral = new Map();
    for (const l of linhas) {
      const a = getA(l), b = getB(l);
      n.set(a + "\u0001" + b, (n.get(a + "\u0001" + b) || 0) + 1);
      porA.set(a, (porA.get(a) || 0) + 1); porB.set(b, (porB.get(b) || 0) + 1);
      geral.set(a, (geral.get(a) || 0) + 1); geral.set(b, (geral.get(b) || 0) + 1);
    }
    const ordem = [...geral.entries()].sort((x, y) => (x[0] === "") - (y[0] === "") || y[1] - x[1]).map(([s]) => s);
    const linhasM = ordem.filter((s) => porA.has(s)), colunas = ordem.filter((s) => porB.has(s)).concat(colunasFixas.filter((s) => !porB.has(s)));
    if (linhasM.every((s) => /^\d{4}-\d{2}(?:-\d{2})?$/.test(s))) linhasM.sort().reverse();
    const max = Math.max(...n.values());
    const nivel = (v) => (v ? Math.max(1, Math.ceil((5 * Math.log(1 + v)) / Math.log(1 + max))) : 0);
    const t = el("table", { class: "matriz" });
    const cab = el("tr"); cab.append(el("th", { class: "canto", scope: "col" }, `${rotA} ↓ / ${rotB} →`));
    for (const c of colunas) cab.append(el("th", { scope: "col" }, vazio(c)));
    cab.append(el("th", { class: "total", scope: "col" }, "Total"));
    t.appendChild(el("thead")).append(cab);
    const corpo = t.appendChild(el("tbody"));
    const rotuloA = (a) => /^\d{4}-\d{2}-\d{2}$/.test(a) ? dataBr(a) : /^\d{4}-\d{2}$/.test(a) ? a.slice(5, 7) + '/' + a.slice(0, 4) : vazio(a);
    // só um destaque por vez: com uma célula marcada, os totais dela (que têm o mesmo número) ficam sem destaque
    const marcada = (a, b) => !!selecionada && selecionada(a, b);
    const temCelula = linhasM.some((a) => colunas.some((b) => n.has(a + "\u0001" + b) && marcada(a, b)));
    const temTotal = temCelula || linhasM.some((a) => marcada(a)) || colunas.some((b) => marcada(undefined, b));
    function total(valor, nome, a, b) {
      const td = el("td", { class: "total" }, nf.format(valor)), geral = a === undefined && b === undefined;
      if (!aoClicar || !valor || (geral && !totalGeral)) return td;
      td.classList.add("clicavel"); td.setAttribute("tabindex", "0"); td.setAttribute("role", "button");
      td.setAttribute("aria-label", `Total, ${nome}: ${valor}. Filtrar`);
      if (selecionada) td.setAttribute("aria-pressed", String(!(geral ? temTotal : temCelula) && marcada(a, b)));
      comDica(td, () => [nf.format(valor) + " " + unidade, [nome, pct1(valor, linhas.length) + " do filtrado"]]);
      aoAtivar(td, () => aoClicar(a, b));
      return td;
    }
    for (const a of linhasM) {
      const tr = el("tr"); tr.append(el("th", { scope: "row" }, rotuloA(a)));
      for (const b of colunas) {
        const v = n.get(a + "\u0001" + b) || 0;
        const extra = v && classeCelula ? classeCelula(a, b) : "";
        const td = el("td", { class: "n" + nivel(v) + (v ? " celula" : "") + (v && a === b ? " igual" : "") + (extra ? " " + extra : "") }, v ? nf.format(v) : "·");
        if (v) {
          if (aoClicar) {
          td.setAttribute("tabindex", "0"); td.setAttribute("role", "button");
          td.setAttribute("aria-label", `${rotA} ${rotuloA(a)}, ${rotB} ${vazio(b)}: ${v}. Filtrar`);
          if (selecionada) td.setAttribute("aria-pressed", String(selecionada(a, b)));
          }
          comDica(td, () => [nf.format(v) + " " + unidade, [rotA + ": " + rotuloA(a), rotB + ": " + vazio(b), pct1(v, linhas.length) + " do filtrado"]]);
          if (aoClicar) aoAtivar(td, () => aoClicar(a, b));
        }
        tr.append(td);
      }
      tr.append(total(porA.get(a), rotA + " " + rotuloA(a), a));
      corpo.append(tr);
    }
    const pe = el("tr"); pe.append(el("th", { class: "total", scope: "row" }, "Total"));
    for (const b of colunas) pe.append(total(porB.get(b) || 0, rotB + " " + vazio(b), undefined, b));
    pe.append(total(linhas.length, "todas as linhas e colunas"));
    corpo.append(pe);
    caixa.replaceChildren(t);
  }

  GS.graficos = { barras, colunasMes, matriz };

  /* ----------------------------------------------------------- exportar CSV */
  GS.exportarCsv = function (nomeArquivo, cabecalho, linhas) {
    const aspas = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
    const txt = [cabecalho.map(aspas).join(";"), ...linhas.map((l) => l.map(aspas).join(";"))].join("\r\n");
    const a = el("a", { href: URL.createObjectURL(new Blob(["﻿" + txt], { type: "text/csv;charset=utf-8" })), download: nomeArquivo });
    document.body.append(a); a.click(); a.remove();
  };

  /* ----------------------------------------------------------- exportar PDF */
  // Identidade visual dos PDFs: logo oficial (assets/logo.png), faixa verde em degradê e Helvetica (a Poppins
  // não vai no PDF). A Helvetica do PDF usa o alfabeto latino (WinAnsi): o texto passa por GS.textoPdf.
  GS.CORES_PDF = { VERDE: [169, 201, 39], VERDE_ESC: [92, 112, 7], VERDE_LOGO: [27, 191, 7], TINTA: [55, 52, 53],
    MUDO: [140, 137, 138], LINHA: [231, 231, 228], BORDA: [224, 224, 217], PLANO: [246, 246, 243] };
  GS.textoPdf = (v) => String(v ?? "").replace(/[^\n -ÿ–—‘’“”•…]/g, "").replace(/[ \t]+/g, " ").trim();
  GS.RODAPE_PDF = "Grupo Support • Proteção Veicular | www.supportgrupo.com.br | Uso interno — contém dados pessoais (LGPD)";
  let logoCache = null;
  GS.logoPdf = function () {   // Promise de { data (PNG), r (largura/altura) } ou null se o logo não carregar
    if (!logoCache) {
      logoCache = fetch("/assets/logo.png").then((r) => (r.ok ? r.blob() : Promise.reject(new Error("logo " + r.status))))
        .then((b) => new Promise((ok, erro) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = erro; f.readAsDataURL(b); }))
        .then((data) => new Promise((ok) => { const i = new Image(); i.onload = () => ok({ data, r: i.naturalWidth / i.naturalHeight }); i.onerror = () => ok(null); i.src = data; }))
        .catch(() => null);
      logoCache.then((v) => { if (!v) logoCache = null; });
    }
    return logoCache;
  };
  // Faixa em degradê (verde-limão -> verde do logo), como no cabeçalho dos relatórios da empresa.
  GS.faixaPdf = function (doc, x, y, w, h) {
    const { VERDE, VERDE_LOGO } = GS.CORES_PDF, n = 60, passo = w / n;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      doc.setFillColor(...VERDE.map((c, k) => Math.round(c + (VERDE_LOGO[k] - c) * t)));
      doc.rect(x + i * passo, y, passo + 0.08, h, "F");
    }
  };
  // Logo oficial (ou o selo "GS", se a imagem não carregar). Devolve a largura ocupada.
  GS.logoNoPdf = function (doc, logo, x, y, h) {
    if (logo) { doc.addImage(logo.data, "PNG", x, y, h * logo.r, h, "logo-gs", "FAST"); return h * logo.r; }
    doc.setFillColor(...GS.CORES_PDF.VERDE); doc.roundedRect(x, y, h, h, 2, 2, "F");
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(h);
    doc.text("GS", x + h / 2, y + h * 0.68, { align: "center" });
    return h;
  };
  GS.lerIndicadores = function (container) {
    if (!container) return [];
    const t = (n, s) => { const x = n.querySelector(s); return x ? x.textContent.replace(/\s+/g, " ").trim() : ""; };
    return [...container.querySelectorAll(".indicador")].map((n) => [t(n, ".rotulo"), t(n, ".valor"), t(n, ".nota")]).filter((i) => i[0] || i[1]);
  };
  // Relatório em tabela. o = { titulo, subtitulo, filtros: ["Estado: DF", ...], indicadores: [[rótulo, valor, nota]],
  // cabecalho: [...], linhas: [[...]], larguras?: [pesos] }. Célula pode ser texto ou { texto, link }.
  // Tabela larga (mais de 12 colunas) sai em A3 deitado.
  GS.exportarPdf = async function (nomeArquivo, o) {
    const J = window.jspdf && window.jspdf.jsPDF;
    if (!J) { alert("Não foi possível gerar o PDF agora. Recarregue a página e tente de novo."); return; }
    try {
      const logo = await GS.logoPdf();
      const txt = GS.textoPdf;
      const celula = (v) => (v && typeof v === "object" ? { t: txt(v.texto), link: /^https?:\/\//i.test(v.link || "") ? v.link : "" } : { t: txt(v), link: "" });
      const cab = (o.cabecalho || []).map(txt), linhas = (o.linhas || []).map((l) => cab.map((_, c) => celula(l[c])));
      const doc = new J({ orientation: "landscape", unit: "mm", format: cab.length > 12 ? "a3" : "a4", compress: true });
      const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 12, AW = W - 2 * M;
      const { VERDE, VERDE_ESC, TINTA, MUDO, LINHA, PLANO } = GS.CORES_PDF;
      const agora = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
      const cor = (c, tipo) => (tipo === "f" ? doc.setFillColor(...c) : tipo === "d" ? doc.setDrawColor(...c) : doc.setTextColor(...c));
      const fonte = (tam, negrito) => { doc.setFont("helvetica", negrito ? "bold" : "normal"); doc.setFontSize(tam); };

      function topo() {   // logo, título e data — em todas as páginas
        GS.logoNoPdf(doc, logo, M, 6.5, 10);
        cor(TINTA); fonte(12, true); doc.text(txt(o.titulo).toUpperCase(), W - M, 11.5, { align: "right" });
        cor(VERDE_ESC); fonte(8); doc.text("Sinistro · Painel de acompanhamento · Gerado em " + agora, W - M, 16, { align: "right" });
        GS.faixaPdf(doc, M, 19.5, AW, 1.1);
        return 27;
      }
      let y = topo();
      // subtítulo e filtros (só na 1ª página)
      if (o.subtitulo) { cor(MUDO); fonte(9); for (const l of doc.splitTextToSize(txt(o.subtitulo), AW)) { doc.text(l, M, y); y += 4.5; } y += 1; }
      const filtros = (o.filtros || []).map(txt).filter(Boolean);
      fonte(8.5, true); cor(VERDE_ESC); doc.text("Filtros aplicados", M, y + 1.5); y += 5.5;
      fonte(8.5); cor(TINTA);
      for (const l of doc.splitTextToSize(filtros.length ? filtros.join("   ·   ") : "Nenhum (todos os registros)", AW)) { doc.text(l, M, y); y += 4.3; }
      y += 2;
      // indicadores: caixas lado a lado, como os cartões do painel (só quando vierem)
      const ind = (o.indicadores || []).map((i) => i.map(txt));
      if (ind.length) {
        const porLinha = Math.min(ind.length, cab.length > 12 ? 8 : 6), gap = 3, bw = (AW - gap * (porLinha - 1)) / porLinha, bh = 17;
        ind.forEach((i, k) => {
          const x = M + (k % porLinha) * (bw + gap), yy = y + Math.floor(k / porLinha) * (bh + gap);
          cor(PLANO, "f"); cor(LINHA, "d"); doc.roundedRect(x, yy, bw, bh, 1.5, 1.5, "FD");
          cor(VERDE, "f"); doc.rect(x, yy + 2, 1.2, bh - 4, "F");
          cor(MUDO); fonte(7); doc.text(doc.splitTextToSize(i[0] || "", bw - 6)[0] || "", x + 4, yy + 5);
          cor(TINTA); fonte(13, true); doc.text(i[1] || "", x + 4, yy + 11.2);
          if (i[2]) { cor(MUDO); fonte(6.5); doc.text(doc.splitTextToSize(i[2], bw - 6)[0] || "", x + 4, yy + 15); }
        });
        y += Math.ceil(ind.length / porLinha) * (bh + gap) + 2;
      }
      // tabela
      const TAM = cab.length > 20 ? 6.5 : cab.length > 12 ? 7.5 : 8, PAD = 1.6, LH = TAM * 0.42, MAXL = 3, BASE_Y = H - 13;
      const larg = (() => {
        if (o.larguras && o.larguras.length === cab.length) return o.larguras.slice();
        // Largura do cabeçalho: a maior palavra (o título pode quebrar em 2 linhas, palavra não).
        fonte(TAM, true);
        const FOLGA = 1.2;   // o jsPDF quebra a linha quando o texto encosta na borda: sobra um pouco
        const minCab = cab.map((h) => Math.max(0, ...h.split(/\s+/).map((p) => doc.getTextWidth(p))) + 2 * PAD + FOLGA);
        fonte(TAM);
        const amostra = linhas.slice(0, 600);
        const med = cab.map((_, c) => {
          const ws = amostra.map((l) => doc.getTextWidth(l[c].t)).sort((a, b) => a - b);
          // maior palavra (até 34 mm): a coluna não fica mais estreita que ela, para não partir palavra no meio
          const palavra = Math.min(34, Math.max(0, ...amostra.map((l) => Math.max(0, ...l[c].t.split(/\s+/).map((p) => doc.getTextWidth(p))))));
          return { max: ws[ws.length - 1] || 0, p90: ws[Math.floor((ws.length - 1) * 0.9)] || 0, palavra };
        });
        cab.forEach((_, c) => { minCab[c] = Math.max(minCab[c], med[c].palavra + 2 * PAD + FOLGA); });
        // Colunas curtas (CNPJ, telefone, CEP, UF, datas) ficam inteiras numa linha; o espaço que sobra vai
        // para as longas (nome, endereço...) na proporção do tamanho típico delas (90% dos valores cabem).
        const CURTA = 42, curta = med.map((m) => m.max + 2 * PAD <= CURTA);
        const fixa = med.map((m, c) => (curta[c] ? Math.max(m.max + 2 * PAD + FOLGA, minCab[c]) : 0));
        const longa = med.map((m, c) => (curta[c] ? 0 : Math.max(Math.min(m.p90, 90), 12) + 2 * PAD));
        const somaFixa = fixa.reduce((a, b) => a + b, 0);
        let livres = cab.map((_, c) => c).filter((c) => !curta[c]), sobra = AW - somaFixa;
        if (sobra >= livres.length * 18) {
          // reparte a sobra; coluna que ficaria menor que o título dela fica com a largura do título
          const w = fixa.slice();
          while (livres.length) {
            const soma = livres.reduce((a, c) => a + longa[c], 0);
            const presas = livres.filter((c) => (longa[c] * sobra) / soma < minCab[c]);
            if (!presas.length) { livres.forEach((c) => { w[c] = (longa[c] * sobra) / soma; }); break; }
            presas.forEach((c) => { w[c] = minCab[c]; sobra -= minCab[c]; });
            livres = livres.filter((c) => !presas.includes(c));
          }
          return w;
        }
        // Não cabe: todas encolhem até um teto comum (as mais curtas continuam inteiras).
        const natural = med.map((m, c) => Math.max(Math.min(m.max, 70) + 2 * PAD, minCab[c]));
        let lo = 0, hi = Math.max(...natural);
        for (let i = 0; i < 40; i++) { const t = (lo + hi) / 2; if (natural.reduce((a, w) => a + Math.min(w, t), 0) > AW) hi = t; else lo = t; }
        return natural.map((w) => Math.min(w, lo));
      })();
      const somaL = larg.reduce((a, b) => a + b, 0) || 1;
      for (let c = 0; c < larg.length; c++) larg[c] = (larg[c] * AW) / somaL;
      const quebrar = (t, w, max) => {
        const ls = doc.splitTextToSize(t || "", Math.max(w - 2 * PAD, 2));
        if (ls.length <= max) return ls;
        const r = ls.slice(0, max); r[max - 1] = r[max - 1].replace(/.{0,2}$/, "") + "...";
        return r;
      };
      function cabecalhoTabela() {
        fonte(TAM, true);
        const cels = cab.map((h, c) => quebrar(h, larg[c], 2));
        const hh = Math.max(...cels.map((l) => l.length), 1) * LH + 2 * PAD + 0.6;
        cor(VERDE_ESC, "f"); doc.rect(M, y, AW, hh, "F");
        cor([255, 255, 255]);
        let x = M;
        cels.forEach((ls, c) => { ls.forEach((l, k) => doc.text(l, x + PAD, y + PAD + LH * (k + 0.8))); x += larg[c]; });
        y += hh; fonte(TAM);
      }
      cor(MUDO); fonte(8); doc.text(`${linhas.length.toLocaleString("pt-BR")} registro(s)`, M, y + 1); y += 4;
      if (!cab.length) { /* sem tabela */ }
      else if (!linhas.length) { cabecalhoTabela(); cor(MUDO); fonte(9); doc.text("Nenhum registro com os filtros atuais.", M + PAD, y + 6); }
      else {
        if (y + 20 > BASE_Y) { doc.addPage(); y = topo(); }
        cabecalhoTabela();
        linhas.forEach((l, r) => {
          const cels = l.map((v, c) => quebrar(v.t, larg[c], MAXL));
          const rh = Math.max(...cels.map((x) => x.length), 1) * LH + 2 * PAD;
          if (y + rh > BASE_Y) { doc.addPage(); y = topo(); cabecalhoTabela(); }
          if (r % 2) { cor(PLANO, "f"); doc.rect(M, y, AW, rh, "F"); }
          let x = M;
          cels.forEach((ls, c) => {
            if (l[c].link) { cor(VERDE_ESC); fonte(TAM, true); doc.link(x, y, larg[c], rh, { url: l[c].link }); }
            else { cor(TINTA); fonte(TAM); }
            ls.forEach((t, k) => doc.text(t, x + PAD, y + PAD + LH * (k + 0.8)));
            x += larg[c];
          });
          fonte(TAM);
          cor(LINHA, "d"); doc.setLineWidth(0.15); doc.line(M, y + rh, M + AW, y + rh);
          y += rh;
        });
      }
      // rodapé com paginação
      const n = doc.getNumberOfPages();
      for (let p = 1; p <= n; p++) {
        doc.setPage(p); cor(MUDO); fonte(7);
        doc.text(GS.RODAPE_PDF, M, H - 6);
        cor(TINTA); fonte(7.5, true); doc.text(`Página ${p} de ${n}`, W - M, H - 6, { align: "right" });
      }
      doc.save(nomeArquivo);
    } catch (e) {
      console.error(e);
      alert("Não foi possível gerar o PDF agora. Tente de novo.");
    }
  };

  /* ------------- tabelas largas: barra de rolagem também em cima e títulos das colunas congelados */
  // Cada .rolagem ganha, logo acima, um bloco com uma barra de rolagem espelhada (só aparece quando a tabela é
  // mais larga que a tela). Nas listas (table.lista) o bloco leva também uma cópia da linha de títulos, com as
  // mesmas larguras, e fica congelado abaixo dos filtros: cobre os títulos originais e segue visível ao rolar.
  // Clicar num título da cópia vale como clicar no original (ordena a lista).
  function prepararRolagem(rol) {
    const bloco = el("div", { class: "rolagem-fixa" });
    const barra = el("div", { class: "rolagem-topo", "aria-hidden": "true" }); barra.append(el("div"));
    const cabeca = el("div", { class: "cabeca-clone", "aria-hidden": "true" });
    bloco.append(barra, cabeca); rol.before(bloco);
    rol._fixa = { bloco, barra, cabeca, html: null };
    observadorRolagem.observe(rol);
    const alinhar = (x) => { for (const e of [barra, cabeca, rol]) if (e.scrollLeft !== x) e.scrollLeft = x; };
    barra.addEventListener("scroll", () => alinhar(barra.scrollLeft), { passive: true });
    rol.addEventListener("scroll", () => alinhar(rol.scrollLeft), { passive: true });
    cabeca.addEventListener("click", (e) => {
      const th = e.target.closest("th"), linha = rol.querySelector(":scope > table.lista > thead > tr");
      if (th && linha && linha.cells[th.cellIndex]) linha.cells[th.cellIndex].click();
    });
  }
  function medirTela() {
    const topo = document.querySelector(".topo"), fil = document.querySelector(".filtros");
    const alturaTopo = topo ? topo.offsetHeight : 0;
    const alturaFiltros = fil && getComputedStyle(fil).position === "sticky" ? fil.offsetHeight : 0;
    document.documentElement.style.setProperty("--altura-topo", alturaTopo + "px");
    document.documentElement.style.setProperty("--altura-fixa", alturaTopo + alturaFiltros + "px");
    for (const rol of document.querySelectorAll(".rolagem")) {
      if (!rol._fixa || rol._fixa.bloco.nextElementSibling !== rol) { if (rol._fixa) rol._fixa.bloco.remove(); prepararRolagem(rol); }
      const f = rol._fixa, sobra = rol.scrollWidth - rol.clientWidth > 1;
      f.barra.hidden = !sobra;
      if (sobra) f.barra.firstChild.style.width = rol.scrollWidth + "px";
      const tabela = rol.querySelector(":scope > table.lista"), thead = tabela && tabela.tHead;
      if (!thead || !thead.rows.length) { f.cabeca.hidden = true; f.bloco.classList.remove("congelado"); f.bloco.style.marginBottom = ""; }
      else {
        if (f.html !== thead.innerHTML || !f.cabeca.firstChild) {   // títulos mudaram (ordenação): refaz a cópia
          f.html = thead.innerHTML;
          const copia = el("table", { class: tabela.className }), t = thead.cloneNode(true);
          for (const th of t.querySelectorAll("[tabindex]")) th.removeAttribute("tabindex");
          copia.append(t); f.cabeca.replaceChildren(copia);
        }
        const copia = f.cabeca.firstChild, reais = thead.rows[0].cells, copias = copia.tHead.rows[0].cells;
        copia.style.width = tabela.offsetWidth + "px";
        for (let i = 0; i < reais.length && i < copias.length; i++) {
          const w = reais[i].getBoundingClientRect().width + "px";
          copias[i].style.width = w; copias[i].style.minWidth = w; copias[i].style.maxWidth = w;
        }
        f.cabeca.hidden = false; f.bloco.classList.add("congelado");
        f.bloco.style.marginBottom = -thead.offsetHeight + "px";
      }
      f.barra.scrollLeft = rol.scrollLeft; f.cabeca.scrollLeft = rol.scrollLeft;
    }
  }
  let medida = 0;
  const observadorRolagem = new ResizeObserver(() => agendarMedida());
  const agendarMedida = () => { if (!medida) medida = requestAnimationFrame(() => { medida = 0; medirTela(); }); };
  new MutationObserver(agendarMedida).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("resize", agendarMedida);
})();

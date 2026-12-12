(function () {
  const GS = window.GS, { el } = GS;
  const TIPOS_ENVOLVIDO = ['Associado', 'Condutor', 'Terceiro'];
  // Dados do registro (mesmos campos no envio e na edição): [chave, rótulo, tipo do campo]
  const CAMPOS = [['data', 'Data', 'date'], ['analista', 'Analista responsável'], ['associado', 'Nome do associado'],
    ['envolvido', 'Tipo de envolvido', 'tipo'], ['nome', 'Nome do envolvido'], ['placa', 'Placa', 'text', 20],
    ['octa', 'ID Octa'], ['telefone', 'Telefone com DDD', 'tel', 30]];
  const dataBr = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s.split('-').reverse().join('/') : '');
  const quando = (iso) => {   // partes da data/hora no horário de Brasília
    const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(iso ? new Date(iso) : new Date()).map((x) => [x.type, x.value]));
    return { ...p, data: `${p.day}/${p.month}/${p.year}`, texto: `${p.day}/${p.month}/${p.year} às ${p.hour}:${p.minute}` };
  };
  const mmss = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  // duração do áudio medida pelo navegador (vai no relatório); vazio se o formato não informar
  const duracaoDe = (arquivo) => new Promise((ok) => {
    const url = URL.createObjectURL(arquivo), a = new Audio();
    let feito = false; const fim = (v) => { if (feito) return; feito = true; URL.revokeObjectURL(url); ok(v); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => fim(Number.isFinite(a.duration) && a.duration > 0 ? mmss(a.duration) : '');
    a.onerror = () => fim('');
    setTimeout(() => fim(''), 6000);
    a.src = url;
  });

  /* ------------------------------------------------ relatório PDF (modelo oficial da transcrição) */
  async function relatorioPdf(item) {
    const J = window.jspdf && window.jspdf.jsPDF;
    if (!J) { alert('Não foi possível gerar o PDF agora. Recarregue a página e tente de novo.'); return; }
    const logo = await GS.logoPdf();
    const { VERDE, VERDE_ESC, TINTA, MUDO, BORDA, PLANO } = GS.CORES_PDF, txt = GS.textoPdf;
    const m = item.metadados || {};
    const doc = new J({ unit: 'mm', format: 'a4', compress: true });
    const W = 210, H = 297, M = 16, R = W - M, AW = R - M, BASE = H - 22;
    const cor = (c, tipo) => (tipo === 'f' ? doc.setFillColor(...c) : tipo === 'd' ? doc.setDrawColor(...c) : doc.setTextColor(...c));
    const fonte = (tam, estilo) => { doc.setFont('helvetica', estilo || 'normal'); doc.setFontSize(tam); };
    const caber = (v, w) => { if (doc.getTextWidth(v) <= w) return v; let s = v; while (s && doc.getTextWidth(s + '…') > w) s = s.slice(0, -1); return s.trimEnd() + '…'; };
    const espacado = (t, x, y, esp) => { doc.setCharSpace(esp); doc.text(t, x, y); doc.setCharSpace(0); return doc.getTextWidth(t) + esp * t.length; };
    const rotulo = (t, x, y) => { cor(MUDO); fonte(6.5, 'bold'); espacado(t, x, y, 0.35); };

    const criado = quando(item.criado_em);
    const numero = `TA-${criado.year}${criado.month}${criado.day}-${criado.hour}${criado.minute}${criado.second}`;
    const analista = txt(m.analista) || txt(item.usuario) || '—';
    const referencia = txt(item.referencia) || (m.octa ? `ID Octa ${txt(m.octa)}` : '—');
    const ou = (v) => txt(v) || '—';

    function cabecalho() {
      GS.logoNoPdf(doc, logo, M - 0.5, 12.5, 14);
      cor(TINTA); fonte(14, 'bold'); doc.text('RELATÓRIO DE TRANSCRIÇÃO DE ÁUDIO', R, 21, { align: 'right' });
      cor(VERDE_ESC); fonte(9); doc.text('Atendimento de sinistro', R, 26, { align: 'right' });
      GS.faixaPdf(doc, M, 31, AW, 1.4);
    }
    function secao(n, titulo, y) {
      cor(VERDE, 'f'); doc.roundedRect(M, y, 5.9, 5.9, 1.1, 1.1, 'F');
      cor(TINTA); fonte(8, 'bold'); doc.text(String(n), M + 2.95, y + 4.1, { align: 'center' });
      fonte(10, 'bold'); const w = espacado(titulo, M + 9.2, y + 4.4, 0.45);
      cor(BORDA, 'd'); doc.setLineWidth(0.3); doc.line(M + 9.2 + w + 4, y + 3, R, y + 3);
    }

    cabecalho();
    // faixa de identificação do documento
    cor(PLANO, 'f'); doc.roundedRect(M, 37.5, AW, 15, 2, 2, 'F');
    const xs = [20.5, 66.6, 107.3, 148, R - 2];
    [['DOCUMENTO Nº', numero], ['EMISSÃO', criado.texto], ['REFERÊNCIA', referencia], ['ANALISTA', analista]].forEach(([r, v], i) => {
      rotulo(r, xs[i], 43.2); cor(TINTA); fonte(9.5, 'bold'); doc.text(caber(v, xs[i + 1] - xs[i] - 3), xs[i], 47.8);
    });

    // 1 · dados do registro
    secao(1, 'DADOS DO REGISTRO', 61);
    const nomeEnvolvido = txt(m.nome) || (m.envolvido === 'Associado' ? txt(m.associado) : '') || '—';
    const outroAssociado = txt(m.associado) && GS.semAcento(txt(m.associado)) !== GS.semAcento(nomeEnvolvido);
    const linhas = [
      [['ENVOLVIDO', nomeEnvolvido, txt(m.envolvido)]],
      [['PLACA DO VEÍCULO', ou(m.placa)], ['TELEFONE', ou(m.telefone)]],
      [['ID OCTA', ou(m.octa)], ['DATA DA TRANSCRIÇÃO', dataBr(m.data) || criado.data]],
      [['ANALISTA RESPONSÁVEL', analista], ['DURAÇÃO DO ÁUDIO', ou(m.duracao)]],
      outroAssociado ? [['ARQUIVO DE ÁUDIO', ou(item.nome_arquivo)], ['ASSOCIADO', txt(m.associado)]] : [['ARQUIVO DE ÁUDIO', ou(item.nome_arquivo)]],
    ];
    const topoCard = 70.5, alt = 16.1, xCol = [20.5, 109.6];
    cor(BORDA, 'd'); doc.setLineWidth(0.3); doc.roundedRect(M, topoCard, AW, alt * linhas.length, 2.5, 2.5, 'S');
    linhas.forEach((cels, i) => {
      const y = topoCard + i * alt;
      if (i) { cor(BORDA, 'd'); doc.setLineWidth(0.25); doc.line(M, y, R, y); }
      cels.forEach(([r, v, selo], k) => {
        const x = xCol[k], largura = (cels.length > 1 ? (k ? R - 4 : xCol[1] - 4) : R - 4) - x;
        rotulo(r, x, y + 4.6);
        cor(TINTA); fonte(r === 'ARQUIVO DE ÁUDIO' ? 10 : 11);
        const valor = caber(v, largura - (selo ? 30 : 0));
        doc.text(valor, x, y + 10.4);
        if (selo) {   // selo do tipo de envolvido (ASSOCIADO / CONDUTOR / TERCEIRO)
          const sx = x + doc.getTextWidth(valor) + 3.5; fonte(6, 'bold');
          const tw = doc.getTextWidth(selo.toUpperCase()) + 0.4 * selo.length;
          cor([236, 242, 210], 'f'); doc.roundedRect(sx, y + 7.2, tw + 5.4, 4.4, 2.2, 2.2, 'F');
          cor(VERDE_ESC); espacado(selo.toUpperCase(), sx + 2.7, y + 10.3, 0.4);
        }
      });
    });

    // 2 · áudio transcrito (caixa com barra verde; continua na página seguinte se for longo)
    let y = topoCard + alt * linhas.length + 9.5;
    secao(2, 'ÁUDIO TRANSCRITO', y);
    y += 8.4;
    fonte(11);
    const LARG = AW - 10, LH = 6, paragrafos = ('“' + txt(item.texto) + '”').split('\n');
    const todas = [];
    paragrafos.forEach((p) => { const ls = doc.splitTextToSize(p || ' ', LARG); ls.forEach((l, i) => todas.push({ l, ultima: i === ls.length - 1 })); });
    const justificar = (l, x, yy) => {
      const ps = l.trim().split(/\s+/), ws = ps.map((p) => doc.getTextWidth(p));
      const livre = ps.length > 1 ? (LARG - ws.reduce((a, b) => a + b, 0)) / (ps.length - 1) : 0;
      if (ps.length < 2 || livre > doc.getTextWidth(' ') * 4) { doc.text(l, x, yy); return; }
      let px = x; ps.forEach((p, i) => { doc.text(p, px, yy); px += ws[i] + livre; });
    };
    let i = 0;
    while (i < todas.length) {
      const cabe = Math.max(1, Math.floor((BASE - y - 8.2 - 6.8) / LH) + 1);
      const parte = todas.slice(i, i + cabe), alto = 8.2 + (parte.length - 1) * LH + 6.8;
      cor(PLANO, 'f'); doc.roundedRect(M, y, AW, alto, 2, 2, 'F');
      cor(VERDE, 'f'); doc.rect(M, y, 1.3, alto, 'F');
      cor(TINTA); fonte(11);
      parte.forEach((t, k) => { const yy = y + 8.2 + k * LH; if (t.ultima) doc.text(t.l, M + 5, yy); else justificar(t.l, M + 5, yy); });
      i += parte.length; y += alto;
      if (i < todas.length) { doc.addPage(); cabecalho(); y = 40; }
    }

    // nota de rodapé do documento
    const editado = m.editado_em ? quando(m.editado_em) : null;
    const nota = 'Transcrição literal do áudio enviado pelo envolvido, gerada com apoio de inteligência artificial (Google Gemini). ' +
      `Documento gerado eletronicamente pelo sistema de Transcrição de Áudio do Grupo Support em ${criado.texto}.` +
      (editado ? ` Texto revisado por ${txt(m.editado_por) || 'usuário do painel'} em ${editado.texto}.` : '');
    fonte(7); const notaLs = doc.splitTextToSize(nota, AW);
    if (y + 8.6 + 5 + notaLs.length * 3.6 > H - 14) { doc.addPage(); cabecalho(); y = 36; }
    cor(BORDA, 'd'); doc.setLineWidth(0.3); doc.line(M, y + 8.6, R, y + 8.6);
    cor(MUDO); fonte(7); notaLs.forEach((l, k) => doc.text(l, M, y + 13.6 + k * 3.6));

    const n = doc.getNumberOfPages();
    for (let p = 1; p <= n; p++) {
      doc.setPage(p);
      cor(MUDO); fonte(7); doc.text(GS.RODAPE_PDF, M, H - 13);
      cor(TINTA); fonte(7.5, 'bold'); doc.text(`Página ${p} de ${n}`, R, H - 13, { align: 'right' });
    }
    const nomeArq = ['Transcrição', txt(m.nome) || txt(item.referencia) || `registro ${item.id || ''}`.trim(), txt(m.placa)].filter(Boolean).join(' - ');
    doc.save(nomeArq.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + '.pdf');
  }

  window.GS.renderTranscricoes = async function (mount) {
    const wrap = el('div', { class: 'largura', style: 'padding: 32px 0' });
    const title = el('h1', null, 'Transcrições de áudio');
    const info = el('p', null, 'Envie um áudio para transcrever. Cada pessoa vê seus próprios registros; a coordenação autorizada pode consultar todos.');
    const form = el('form', { class: 'cartao formulario-transcricao' });
    const arq = el('input', { type: 'file', accept: 'audio/mpeg,audio/wav,audio/ogg,audio/webm,audio/mp4,video/mp4', required: true });
    const ref = el('input', { type: 'text', placeholder: 'Protocolo ou referência', maxlength: '200' });
    const enviar = el('button', { class: 'botao', type: 'submit' }, 'Transcrever e salvar');
    const estado = el('p', { role: 'status' });
    const lista = el('section', { class: 'cartao' });
    const campo = (rotulo, input, classe) => { const label = el('label', { class: 'campo' + (classe ? ' ' + classe : '') }, rotulo); label.append(input); return label; };
    // cria os campos de dados do registro (com os valores atuais, na edição)
    const camposDados = (valores = {}) => {
      const ins = {};
      for (const [k, rot, tipo = 'text', max = 200] of CAMPOS) {
        let i;
        if (tipo === 'tipo') { i = el('select'); for (const v of ['', ...TIPOS_ENVOLVIDO]) i.append(el('option', { value: v }, v || 'Selecione o envolvido')); }
        else i = el('input', { type: tipo, placeholder: rot, maxlength: String(max) });
        i.value = valores[k] || '';
        ins[k] = i;
      }
      return ins;
    };
    const novos = camposDados();
    form.append(campo('Arquivo de áudio (até 2,5 MB)', arq), campo('Protocolo ou referência', ref),
      ...CAMPOS.map(([k, rot]) => campo(rot, novos[k])), enviar, estado);
    wrap.append(title, info, form, lista); mount.replaceChildren(wrap);

    // um registro da lista: resumo, texto, PDF e edição
    function bloco(item, aberto) {
      const detalhe = el('details');
      if (aberto) detalhe.open = true;
      const mostrar = (aviso) => {
        const meta = item.metadados || {};
        const rotulo = [item.referencia || item.nome_arquivo, item.usuario, new Date(item.criado_em).toLocaleString('pt-BR')].join(' · ');
        const dados = [meta.data && `Data: ${dataBr(meta.data)}`, meta.analista && `Analista: ${meta.analista}`, meta.associado && `Associado: ${meta.associado}`,
          meta.envolvido && `${meta.envolvido}: ${meta.nome || ''}`, meta.placa && `Placa: ${meta.placa}`, meta.octa && `ID Octa: ${meta.octa}`,
          meta.telefone && `Telefone: ${meta.telefone}`, meta.duracao && `Duração do áudio: ${meta.duracao}`].filter(Boolean).join('\n');
        const pdf = el('button', { type: 'button', class: 'botao' }, 'Baixar relatório PDF');
        pdf.addEventListener('click', () => relatorioPdf(item));
        const editar = el('button', { type: 'button', class: 'botao claro' }, 'Editar');
        editar.addEventListener('click', () => editarBloco());
        const acoes = el('div', { class: 'acoes-transcricao' }); acoes.append(pdf, editar);
        if (aviso) acoes.append(el('span', { role: 'status', class: 'transcricao-editada' }, aviso));
        const partes = [el('summary', null, rotulo), el('p', { style: 'white-space: pre-wrap' }, dados), el('p', { style: 'white-space: pre-wrap' }, item.texto)];
        if (meta.editado_em) partes.push(el('p', { class: 'transcricao-editada' }, `Editado por ${meta.editado_por || '—'} em ${quando(meta.editado_em).texto}.`));
        detalhe.replaceChildren(...partes, acoes);
      };
      function editarBloco() {
        const meta = item.metadados || {};
        const f = el('form', { class: 'formulario-transcricao edicao' });
        const inRef = el('input', { type: 'text', maxlength: '200', placeholder: 'Protocolo ou referência' }); inRef.value = item.referencia || '';
        const ins = camposDados(meta);
        const area = el('textarea', { required: 'required', maxlength: '100000' }); area.value = item.texto || '';
        const salvar = el('button', { class: 'botao', type: 'submit' }, 'Salvar');
        const cancelar = el('button', { class: 'botao claro', type: 'button' }, 'Cancelar');
        const msg = el('span', { role: 'status', class: 'transcricao-editada' });
        cancelar.addEventListener('click', () => mostrar());
        const acoes = el('div', { class: 'acoes-transcricao largo' }); acoes.append(salvar, cancelar, msg);
        f.append(campo('Protocolo ou referência', inRef), ...CAMPOS.map(([k, rot]) => campo(rot, ins[k])), campo('Transcrição', area, 'largo'), acoes);
        f.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (!area.value.trim()) { msg.textContent = 'A transcrição não pode ficar vazia.'; return; }
          salvar.disabled = true; msg.textContent = 'Salvando...';
          try {
            const r = await fetch('/api/transcricoes', { method: 'PATCH', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ id: item.id, referencia: inRef.value, texto: area.value, metadados: Object.fromEntries(Object.entries(ins).map(([k, i]) => [k, i.value])) }) });
            const j = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(j.erro || 'Não foi possível salvar.');
            Object.assign(item, j.registro || {});
            mostrar('Alterações salvas.');
          } catch (err) { msg.textContent = err.message || 'Não foi possível salvar.'; salvar.disabled = false; }
        });
        detalhe.replaceChildren(el('summary', null, `Editando: ${item.referencia || item.nome_arquivo}`), f);
        detalhe.open = true; area.focus();
      }
      mostrar();
      return detalhe;
    }

    async function carregar(abrirId) {
      lista.replaceChildren(el('p', null, 'Carregando transcrições...'));
      try {
        const r = await fetch('/api/transcricoes', { cache: 'no-store' }); const j = await r.json().catch(() => ({ erro: 'Serviço de transcrições indisponível.' }));
        if (!r.ok) throw new Error(j.erro || 'Não foi possível carregar.');
        const cab = el('h2', null, j.administrador ? 'Transcrições da equipe' : 'Minhas transcrições');
        const blocos = j.registros.map((item) => bloco(item, item.id === abrirId));
        // Exportar a lista (CSV e PDF com a identidade do painel) — sem o texto transcrito, só os dados de cada registro.
        const COLS = ['Referência', 'Arquivo', 'Usuário', 'Criado em', 'Data', 'Analista', 'Associado', 'Envolvido', 'Nome do envolvido', 'Placa', 'ID Octa', 'Telefone'];
        const linhasExp = () => j.registros.map((item) => { const m = item.metadados || {}; return [item.referencia || '', item.nome_arquivo || '', item.usuario || '',
          item.criado_em ? new Date(item.criado_em).toLocaleString('pt-BR') : '', dataBr(m.data), m.analista || '', m.associado || '',
          m.envolvido || '', m.nome || '', m.placa || '', m.octa || '', m.telefone || '']; });
        const csv = el('button', { type: 'button', class: 'botao' }, 'Exportar CSV');
        const pdfLista = el('button', { type: 'button', class: 'botao claro' }, 'Exportar PDF');
        csv.addEventListener('click', () => GS.exportarCsv('transcricoes.csv', COLS, linhasExp()));
        pdfLista.addEventListener('click', () => GS.exportarPdf('transcricoes.pdf', { titulo: 'Transcrições de áudio',
          subtitulo: `${j.registros.length} transcrição(ões). ${j.administrador ? 'Transcrições da equipe.' : 'Minhas transcrições.'}`, filtros: [], indicadores: [],
          cabecalho: COLS, linhas: linhasExp() }));
        const acoes = el('div', { class: 'exportar-grupo', style: 'margin: 8px 0 12px' }); acoes.append(csv, pdfLista);
        lista.replaceChildren(cab, acoes, ...(blocos.length ? blocos : [el('p', null, 'Nenhuma transcrição encontrada.')]));
      } catch (e) { lista.replaceChildren(el('p', null, e.message)); }
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const f = arq.files[0]; if (!f) return;
      if (f.size > 2_500_000) { estado.textContent = 'O arquivo ultrapassa 2,5 MB.'; return; }
      enviar.disabled = true; estado.textContent = 'Transcrevendo e salvando...';
      try {
        const [b64, duracao] = await Promise.all([
          new Promise((resolve, reject) => { const leitor = new FileReader(); leitor.onload = () => resolve(String(leitor.result).split(',')[1]); leitor.onerror = reject; leitor.readAsDataURL(f); }),
          duracaoDe(f)]);
        const metadados = Object.fromEntries(Object.entries(novos).map(([k, i]) => [k, i.value]));
        metadados.duracao = duracao;
        const r = await fetch('/api/transcricoes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nome: f.name, mime: f.type, referencia: ref.value, audio: b64, metadados }) });
        const j = await r.json(); if (!r.ok) throw new Error(j.erro || 'Não foi possível transcrever.');
        estado.textContent = 'Transcrição salva. O relatório PDF está disponível abaixo.'; form.reset(); await carregar(j.registro && j.registro.id);
      } catch (err) { estado.textContent = err.message || 'Não foi possível transcrever.'; }
      finally { enviar.disabled = false; }
    });
    await carregar();
  };
})();

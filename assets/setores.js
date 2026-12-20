/* ------------------------------------------------------------------------- *
 * setores.js — configuração de cada setor (analistas, reguladores, consultores)
 *
 * Metadados, campos editáveis do preenchimento (espelhando as colunas manuais
 * das planilhas) e colunas da lista dos dashboards. Consumido pelos
 * renderizadores genéricos em app.js.
 * ------------------------------------------------------------------------- */
(function () {
  "use strict";
  const GS = (window.GS = window.GS || {});

  // Colunas comuns de lista (reaproveitadas)
  const COL_DIAS = { rot: "Dias", key: "diasAberto", classe: "num" };
  const COL_SIGA = { rot: "Status SIGA", key: "statusSiga", classe: "fixo" };
  const COL_SGA = { rot: "Status SGA", key: "statusSga", classe: "fixo", difere: true };

  GS.SETORES = {
    sinistro: {
      chave: "sinistro",
      rotulo: "Sinistro",
      etiqueta: "Sinistro",
      icone: "sinistro",
      tituloDash: "Dashboard do sinistro",
      aba: "GERENCIAL SINISTRO",
      ledeDash: "Visão geral de todos os eventos do sinistro, lado a lado com a situação no SIGA e no SGA. Os três setores — analistas, reguladores e consultores — saem daqui.",
      modelo: "geral",
      // 28 colunas na ordem/nomes exatos pedidos para o BI
      colunas: [
        { rot: "Origem", key: "origemProcesso", classe: "fixo" },
        { rot: "Competência", key: "competencia", classe: "fixo", tipo: "mes" },
        { rot: "PROTOCOLO SIGA", key: "protocoloSiga", classe: "fixo" },
        { rot: "Cobertura", key: "cobertura", classe: "fixo" },
        { rot: "Evento", key: "evento", classe: "fixo" },
        { rot: "Nome", key: "nome" },
        { rot: "Veículo", key: "veiculo", classe: "fixo" },
        { rot: "Tarefa", key: "tarefa", classe: "fixo" },
        { rot: "Oficina", key: "oficina" },
        { rot: "ANALISTA", key: "analista" },
        { rot: "DATA COMUNICADO EVENTO", key: "dataComunicado", classe: "fixo", tipo: "data" },
        { rot: "DIAS UTEIS COMUNICADO", key: "diasUteisComunicado", classe: "num" },
        { rot: "DATA AUTORIZADO", key: "dataAutorizado", classe: "fixo", tipo: "data" },
        { rot: "DIAS UTEIS AUTORIZADO", key: "diasUteisAutorizado", classe: "num" },
        { rot: "PLACA SGA", key: "placaSga", classe: "fixo" },
        { rot: "ESTADO", key: "uf", classe: "fixo" },
        { rot: "STATUS SGA", key: "statusSga", classe: "fixo", difere: true },
        { rot: "PROTOCOLO SGA", key: "protocoloSga", classe: "fixo" },
        { rot: "STATUS SIGA", key: "statusSiga", classe: "fixo" },
        { rot: "CLASSIFICAÇÃO NEGATIVA", key: "classif" },
        { rot: "MÊS REF SIGA", key: "mesRefSiga", classe: "fixo" },
        { rot: "OFICINA SGA", key: "oficinaSga" },
        { rot: "Regulador", key: "regulador" },
        { rot: "Consultor comercial", key: "voluntario" },
        { rot: "COOPERATIVA", key: "cooperativa", classe: "fixo" },
        { rot: "PARTICIPAÇÃO", key: "participacao", classe: "num", tipo: "moeda" },
        { rot: "REGULADOR ANALISTA", key: "reguladorAnalista" },
        { rot: "CIDADE", key: "cidade", classe: "fixo" },
        { rot: "DATA EVENTO", key: "dataEvento", classe: "fixo", tipo: "data" },
      ],
    },

    analistas: {
      chave: "analistas",
      rotulo: "Analistas",
      etiqueta: "Analistas",
      icone: "analistas",
      tituloDash: "Dashboard dos analistas",
      tituloForm: "Preenchimento — Analistas",
      aba: "ANALISTAS / VIDROS",
      ledeDash: "Abre com a fila de entrada do SGA (status ONLINE e NOTIFICADO) em ordem de protocolo, com destaque quando a numeração pula. Use “Limpar filtros” para ver todos os processos.",
      ledeForm: "Informe a situação, a próxima ação e o prazo de cada processo. O que você muda fica marcado como não salvo até enviar.",
      pessoas: "analistas",
      modelo: "pendencia",      // PREENCHER / ATRASADO / EM DIA / CONCLUÍDO
      pessoaCampo: "analista",  // analista = ANALISTA RESPONSAVEL do SGA (vazio = "(sem analista)")
      dataCampo: "dataComunicado",   // filtro de período dos analistas = DATA COMUNICADO EVENTO
      fsgaPadrao: ["ONLINE", "NOTIFICADO"],   // abre filtrado na fila de entrada do SGA
      ordemPadrao: "protocoloSga", ordemCrescente: true,   // lista em ordem de protocolo do SGA
      pulosProtocolo: true,   // cartão e selo dos pulos na sequência de protocolos (ONLINE/NOTIFICADO)
      semPorStatus: true,   // não mostra "Por status (SGA)" — a matriz SIGA×SGA já cobre
      matrizLarga: true,    // a matriz SIGA×SGA ocupa a largura toda
      porTarefa: true,      // troca o gráfico "Por cidade" por "Por tarefa"
      // campos editáveis (preenchimento) — refletem PARTICIPAÇÃO, OBSERVAÇÃO + acompanhamento
      campos: [
        { id: "analista", rot: "Analista", tipo: "select", fonte: "analistas", vazio: "Sem analista no SGA" },
        { id: "situacao", rot: "Situação", tipo: "select", fonte: "situacoes", vazio: "Escolha a situação" },
        { id: "proxima", rot: "Próxima ação", tipo: "text", ph: "O que falta fazer" },
        { id: "prazo", rot: "Prazo", tipo: "date" },
        { id: "participacao", rot: "Participação (R$)", tipo: "numero" },
        { id: "obs", rot: "Observação", tipo: "textarea", largo: true, ph: "Anotações do processo" },
      ],
      colunas: [
        { rot: "Origem", key: "origemProcesso", classe: "fixo" },
        { rot: "Protocolo SIGA", key: "protocoloSiga", classe: "fixo" },
        { rot: "Protocolo SGA", key: "protocoloSga", classe: "fixo" },
        { rot: "Nome", key: "nome" },
        { rot: "Placa", key: "placaSiga", classe: "fixo" },
        { rot: "Placa SGA", key: "placaSga", classe: "fixo" },
        { rot: "Tipo de evento", key: "cobertura", classe: "fixo" },
        { rot: "Evento", key: "evento", classe: "fixo" },
        { rot: "Tarefa", key: "tarefa" },
        { rot: "Analista", key: "analistaEff" },
        { rot: "Consultor comercial", key: "consultor" },
        { rot: "Cooperativa", key: "cooperativa", classe: "fixo" },
        { rot: "Participação", key: "participacao", classe: "num", tipo: "moeda" },
        { rot: "Data do comunicado", key: "dataComunicado", classe: "fixo", tipo: "data" },
        { rot: "Classif. negativa", key: "classif" },
        // "Dias" dos analistas = dias ÚTEIS desde o comunicado (bate com o NETWORKDAYS do relatório
        // de origem; desconta fim de semana e feriado nacional), não dias corridos em aberto.
        { rot: "Dias úteis do comunicado", key: "diasUteisComunicado", classe: "num" },
        { rot: "Dias em atraso", key: "diasAtrasoSiga", classe: "num" },   // col O do SIGA: atraso da tarefa vinculada
        COL_SIGA, COL_SGA,
      ],
    },

    reguladores: {
      chave: "reguladores",
      rotulo: "Reguladores",
      etiqueta: "Reguladores",
      icone: "reguladores",
      tituloDash: "Dashboard dos reguladores",
      tituloForm: "Preenchimento — Reguladores",
      aba: "REGULADORES / VISTORIA INICIAL",
      ledeDash: "Processos do setor REGULADORES: regulação de sinistros, vistoria inicial e negativas. Acompanhe por regulador orçamentista e regulador analista, o que está em andamento, o que foi concluído e os negados, pelo status no SIGA e no SGA.",
      ledeForm: "Informe a data da vistoria inicial de cada processo — o único campo que não existe no SGA. O que você muda fica marcado como não salvo até enviar.",
      pessoas: "reguladores",
      modelo: "regulacao",       // usa statusRegulacao
      pessoaCampo: "responsavel",            // regulador orçamentista (quem fez a vistoria/orçamento)
      rotuloPessoa: "Reg. orçamentista",
      dataCampo: "dataEvento",   // filtro de período dos reguladores = DATA EVENTO (coluna AA do SGA)
      analistaCampo: "reguladorAnalista",    // regulador analista (casado por ID EXTERNO no integrador)
      temMatriz: true,
      graficosOcultos: ["especiais", "status"],   // sem status exclusivos e sem por status (SGA)
      soSetorProprio: true,   // BI considera só processos ainda no setor reguladores (setor atual no SIGA); os que migraram ficam na planilha mas saem do BI

      // Etapa da vistoria inicial: engloba várias tarefas. Casamento tolerante
      // (sem acento/caixa) por trecho-chave -> rótulo curto. Ajuste as chaves se
      // os nomes das tarefas na planilha forem diferentes.
      etapa: {
        rotulo: "Vistoria inicial",
        chaves: [
          ["VISTORIA INICIAL", "Vistoria inicial"],
          ["COMUNICAR AUTORIZA", "Comunicar autorização"],
          ["NECESSIDADE DE CARRO RESERVA", "Analisar carro reserva"],
        ],
      },
      // tarefas que são a mesma com nomes diferentes no SIGA (sem acento, em maiúsculas -> nome no filtro e nos cards)
      tarefasIguais: { "VERIFICAR PENDENCIA": "Verificar Pendência na Regulação", "VERIFICAR PENDENCIA NA REGULACAO": "Verificar Pendência na Regulação" },
      ordemPadrao: "diasAtrasoSiga",   // lista ordena por dias em atraso SIGA (não pela data de abertura)
      // único setor que mantém preenchimento (os demais atualizam só o SGA).
      // Fase 2: só a Data da Vistoria Inicial — é o único campo sem lugar no SGA e
      // o único com destino real na planilha (aba BASE VISTORIA INICIAL, via /api/salvar).
      campos: [
        { id: "dataRegulagem", rot: "Data da vistoria inicial", tipo: "date" },
        { id: "responsavelVistoria", rot: "Regulador responsável pela vistoria", tipo: "text" },
      ],
      colunas: [
        { rot: "Protocolo SIGA", key: "protocoloSiga", classe: "fixo" },
        { rot: "Protocolo SGA", key: "protocoloSga", classe: "fixo" },
        { rot: "Nome", key: "nome" },
        { rot: "Tipo de evento", key: "cobertura" },
        { rot: "Placa", key: "placaSiga", classe: "fixo" },
        { rot: "Tarefa", key: "tarefa", classe: "fixo" },
        { rot: "Reg. orçamentista", key: "responsavel" },
        { rot: "Reg. analista", key: "reguladorAnalista" },
        { rot: "Cidade", key: "cidade", classe: "fixo" },
        { rot: "Oficina", key: "oficina" },
        { rot: "Vistoria inicial", key: "dataRegulagem", classe: "fixo", tipo: "data", editavel: true },
        // só aparecem com esta tarefa no filtro; dois cliques no nome abrem a janela para preencher os dois (aba BASE VISTORIA INICIAL, colunas D e E)
        { rot: "Regularizado por", key: "regularizadoPor", classe: "fixo", editavel: "lista", soComTarefa: "Verificar Pendência na Regulação" },
        { rot: "Data regularização", key: "dataRegularizacao", classe: "fixo", tipo: "data", soComTarefa: "Verificar Pendência na Regulação" },
        { rot: "DATA AUTORIZADO", key: "dataAutorizado", classe: "fixo", tipo: "data" },
        { rot: "Dias atraso SIGA", key: "diasAtrasoSiga", classe: "num" },
        { rot: "Dias úteis autoriz.", key: "diasUteisAutorizado", classe: "num" },
        { rot: "Classif. negativa", key: "classif" },
        { rot: "Mês ref.", key: "competencia", classe: "fixo", tipo: "mes" },
        COL_SIGA, COL_SGA,
      ],
    },

    consultores: {
      chave: "consultores",
      rotulo: "Consultores",
      etiqueta: "Consultores",
      icone: "consultores",
      tituloDash: "Dashboard dos consultores técnicos",
      tituloForm: "Preenchimento — Consultores técnicos",
      aba: "CONSULTORES TEC. / Oficinas",
      ledeDash: "Processos do setor CONSULTORES: vistorias técnicas, negociação com oficinas e liberação de peças. Acompanhe por consultor e a rede de oficinas homologadas.",
      ledeForm: "Informe o consultor técnico, a situação e a próxima ação de cada processo. O que você muda fica marcado como não salvo até enviar.",
      pessoas: "consultores",
      rotuloPessoa: "Consultor técnico",
      modelo: "pendencia",
      pessoaCampo: "consultorTecnico",
      dataCampo: "dataEvento",   // filtro de período dos consultores = DATA EVENTO (coluna AA do SGA)
      temOficinas: true,
      graficosOcultos: ["especiais", "situacao", "evento", "cobertura", "matriz"],   // sem status exclusivos, por status, por evento, por tipo de evento e status SIGA × SGA
      matrizLarga: true,
      indicadoresOcultos: ["SEM TAREFA", "soDivergente"],   // sem os cards "Sem tarefa SIGA" e "Status divergente"
      colsPessoaOcultas: ["Concluídos", "Sem tarefa SIGA"],   // tabela por consultor
      oficinasPorPessoa: true,   // tabela por consultor abre as oficinas de cada um
      matrizTarefaPessoa: true,   // matriz Tarefas (linhas) × Consultores (colunas)
      campos: [
        { id: "consultorTecnico", rot: "Consultor técnico", tipo: "select", fonte: "consultores", vazio: "Não encontrado" },
        { id: "situacao", rot: "Situação", tipo: "select", fonte: "situacoes", vazio: "Escolha a situação" },
        { id: "proxima", rot: "Próxima ação", tipo: "text", ph: "O que falta fazer" },
        { id: "prazo", rot: "Prazo", tipo: "date" },
        { id: "obs", rot: "Observação", tipo: "textarea", largo: true, ph: "Anotações do processo" },
      ],
      colunas: [
        { rot: "Protocolo SIGA", key: "protocoloSiga", classe: "fixo" },
        { rot: "Protocolo SGA", key: "protocoloSga", classe: "fixo" },
        { rot: "Nome", key: "nome" },
        { rot: "Tipo de evento", key: "cobertura" },
        { rot: "Placa", key: "placaSiga", classe: "fixo" },
        { rot: "Tarefa", key: "tarefa" },
        { rot: "Oficina SIGA", key: "oficina" },
        { rot: "Oficina SGA", key: "oficinaSga" },
        { rot: "Consultor técnico", key: "consultorTecnico" },
        { rot: "Consultor comercial", key: "consultor" },
        { rot: "Participação", key: "participacao", classe: "num", tipo: "moeda" },
        { rot: "Campo adicional", key: "campoAdicional" },
        { rot: "Regulador analista", key: "reguladorAnalista" },
        { rot: "Cidade", key: "cidade" },
        { rot: "Data do evento", key: "dataEvento", tipo: "data", classe: "fixo" },
        { rot: "Entrada na oficina", key: "dataEntradaOficina", tipo: "data", classe: "fixo" },
        { rot: "Início do reparo", key: "dataInicioReparo", tipo: "data", classe: "fixo" },
        { rot: "Liberação/entrega do veículo", key: "dataEntregaVeiculo", tipo: "data", classe: "fixo" },
        { rot: "Data da autorização", key: "dataAutorizado", tipo: "data", classe: "fixo" },
        { rot: "Dias úteis autorizados", key: "diasUteisAut", classe: "num" },   // =DIATRABALHOTOTAL(data da autorização; HOJE())
        { rot: "Dias em atraso", key: "diasAtrasoSiga", classe: "num" },        // INTEGRAÇÃO: Dias em atraso
        COL_SIGA, COL_SGA,
      ],
    },
  };

  // Dashboards de comissão (desenhados por comissao.js; cálculo em api/_comissao.js)
  Object.assign(GS.SETORES, {
    "comissao-analistas": {
      chave: "comissao-analistas", comissao: "analistas", rotulo: "Comissão Analistas", etiqueta: "Comissão", icone: "dinheiro",
      tituloDash: "Comissão dos analistas",
      ledeDash: "Comissão de cada analista por mês: eventos pela data do comunicado, divisão dos eventos de quem ainda não tem direito e vistorias.",
      ordemPadrao: "dataComunicado",
      colunas: [
        { rot: "Protocolo SGA", key: "protocoloSga", classe: "fixo" },
        { rot: "Nome", key: "nome" },
        { rot: "Placa", key: "placa", classe: "fixo" },
        { rot: "Tipo de evento", key: "cobertura", classe: "fixo" },
        { rot: "Evento", key: "evento", classe: "fixo" },
        { rot: "Analista", key: "analista" },
        { rot: "Status SGA", key: "statusSga", classe: "fixo" },
        { rot: "Data do comunicado", key: "dataComunicado", classe: "fixo", tipo: "data" },
      ],
    },
    "comissao-reguladores": {
      chave: "comissao-reguladores", comissao: "reguladores", rotulo: "Comissão Reguladores", etiqueta: "Comissão", icone: "dinheiro",
      tituloDash: "Comissão dos reguladores",
      ledeDash: "Comissão de cada regulador por mês, pela quantidade de vistorias presenciais realizadas.",
      colunas: [],
    },
  });

  /* De onde vem cada filtro dos dashboards: texto do "?" ao lado do nome do filtro. Cada fonte = planilha, aba,
     campo (título da coluna) e letra da coluna; "quando" separa as fontes do mesmo filtro. Se uma coluna mudar de
     lugar na planilha o painel continua achando pelo título, mas a letra precisa ser corrigida aqui. */
  const GERENCIAL = "GERENCIAL SINISTRO v2";
  const fonteDe = (aba, planilha = GERENCIAL) => (campo, coluna, quando) => ({ planilha, aba, campo, coluna, quando });
  const SGA = fonteDe("SGA"), INTEGRACAO = fonteDe("INTEGRAÇÃO");
  const ABERTOS = "Processos abertos no SIGA", DEMAIS = "Demais processos";
  const DATAS = {
    dataComunicado: SGA("DATA COMUNICADO EVENTO", "K", "Data comunicado"),
    dataAutorizado: SGA("DATA DA AUTORIZACAO", "M", "Data autorização"),
    dataEvento: SGA("DATA EVENTO", "AA", "Data evento"),
  };
  const FONTES = {
    setor: { de: [fonteDe("TAREFAS")("SETOR", "B")], obs: "O setor é achado pela tarefa do processo (aba INTEGRAÇÃO, coluna X). Sem processo aberto no SIGA, aparece SEM SETOR SIGA; os negados entram em ANALISTAS ou VIDROS." },
    fsiga: { de: [INTEGRACAO("STATUS SIGA", "F", "Abertos no SIGA, negados e fila de entrada"), SGA("STATUS SIGA", "AK", "Processos encerrados")] },
    fsga: { de: [SGA("STATUS SGA", "S")], obs: "Os processos em EXCLUIR só aparecem quando essa opção é marcada." },
    cobertura: { de: [INTEGRACAO("Cobertura", "J", ABERTOS), SGA("TIPO EVENTO", "B", DEMAIS)] },
    evento: { de: [INTEGRACAO("EVENTO SIGA", "AC", ABERTOS), SGA("MOTIVO EVENTO", "C", DEMAIS)] },
    competencia: { de: [SGA("COMPETENCIA", "AJ")] },
    cidade: { de: [SGA("ASSOCIADO CIDADE", "F")] },
    uf: { de: [SGA("ASSOCIADO ESTADO", "G")] },
    tarefa: { de: [INTEGRACAO("TAREFA SIGA", "X")], obs: "Só os processos abertos no SIGA têm tarefa." },
    oficina: { de: [fonteDe("OFICINAS")("Nome fantasia", "B", "Oficina com cadastro"), SGA("NOME FANTASIA OFICINA", "U", "Sem cadastro"), INTEGRACAO("Oficina", "S", "Sem cadastro e em branco no SGA")],
      obs: "O cadastro é achado pelo CNPJ da oficina (aba SGA, coluna W)." },
    reguladorAnalista: { de: [fonteDe("REGULADORES", "REGULADORES v2")("REGULADOR ANALISTA ou ID EXTERNO", "AP, AX ou AU", "Processos do setor Reguladores"),
      fonteDe("BASE REGULADOR ANALISTA")("REGULADOR ANALISTA", "B", "Se estiver em branco"), SGA("ID EXTERNO", "AD", "Demais processos")] },
    busca: { de: [INTEGRACAO("Numero", "A", "Protocolo SIGA"), SGA("PROTOCOLO", "A", "Protocolo SGA"), SGA("NOME ASSOCIADO ou NOME TERCEIRO", "D ou H", "Nome e terceiro"), INTEGRACAO("Placa", "K", "Placa no SIGA"), SGA("PLACA ou PLACA TERCEIRO", "E ou I", "Placa no SGA")] },
  };
  const FONTES_PESSOA = {
    analistas: { de: [SGA("ANALISTA RESPONSAVEL", "J")] },
    reguladores: { de: [SGA("VISTORIADOR", "T")] },
    consultores: { de: [fonteDe("OFICINAS")("Consultor Tecnico", "P", "Oficina com cadastro"), SGA("consultor tecnico", "V", "Oficina sem cadastro")], obs: "O cadastro é achado pelo CNPJ da oficina (aba SGA, coluna W)." },
  };
  const VISTORIAS = fonteDe("VISTORIA PRESENCIAL (uma por mês)", "ANALISTAS"), CONTA = "Só conta a vistoria com data realizada no mês da aba.";
  const FONTES_COMISSAO = {
    analistas: {
      mes: { de: [SGA("DATA COMUNICADO EVENTO", "K", "Eventos"), VISTORIAS("DATA REALIZADA", "G", "Vistorias")], obs: CONTA },
      pessoa: { de: [SGA("ANALISTA RESPONSAVEL", "J", "Eventos"), VISTORIAS("ANALISTA", "D", "Vistorias")], obs: "A data de admissão fica na aba COMISSÃO ADMISSÃO da planilha GERENCIAL SINISTRO v2." },
      fsga: { de: [SGA("STATUS SGA", "S")], obs: "Vale o que está nesta coluna: arquivado, cancelado e excluir não entram na comissão; ARQUIVADO CONSIDERAR e CANCELADO CONSIDERAR entram." },
    },
    reguladores: {
      mes: { de: [VISTORIAS("DATA REALIZADA", "G")], obs: CONTA },
      pessoa: { de: [VISTORIAS("REGULADOR", "E"), SGA("VISTORIADOR", "T", "Nome completo")] },
    },
  };
  GS.fonteFiltro = (cfg, id) => {
    if (cfg.comissao) return FONTES_COMISSAO[cfg.comissao][id];
    if (id === "pessoa") return FONTES_PESSOA[cfg.chave];
    if (id === "dataCampo") return { de: Object.values(DATAS) };
    if (id === "dataDe" || id === "dataAte") {
      if (!cfg.dataCampo) return { de: Object.values(DATAS), obs: "Usa a data escolhida em “Data por”." };
      const fonte = { de: [{ ...DATAS[cfg.dataCampo], quando: "" }] };
      if (cfg.chave === "reguladores") fonte.obs = "Nos cards de análises o período usa a data da análise (aba SGA, coluna L); no de vistorias, a data da vistoria (aba BASE VISTORIA INICIAL, coluna C); e, no de regularizações, a data da regularização (mesma aba, coluna E). Com uma célula deles marcada, a lista mostra os processos dela.";
      return fonte;
    }
    if (id === "tarefa" && cfg.etapa) return { ...FONTES.tarefa, obs: FONTES.tarefa.obs + " “" + cfg.etapa.rotulo + "” reúne vistoria inicial, comunicar autorização e analisar carro reserva. “Verificar Pendência na Regulação” inclui também “Verificar Pendencia”." };
    return FONTES[id];
  };

  GS.ORDEM_SETORES = ["analistas", "reguladores", "consultores"];        // setores com dashboard de equipe
  GS.ORDEM_PREENCHIMENTO = [];                                           // sem aba de preenchimento: a Data da Vistoria Inicial é editada no próprio dashboard dos reguladores
  GS.DASH_ORDEM = ["sinistro", "analistas", "reguladores", "consultores", "comissao-analistas", "comissao-reguladores"];   // ordem dos dashboards
})();

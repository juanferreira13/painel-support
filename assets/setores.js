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
        { rot: "Responsável pela vistoria", key: "responsavelVistoria" },
        { rot: "DATA AUTORIZADO", key: "dataAutorizado", classe: "fixo", tipo: "data" },
        { rot: "Dias atraso SIGA", key: "diasAtrasoSiga", classe: "num" },
        { rot: "Dias úteis autoriz.", key: "diasUteisAutorizado", classe: "num" },
        { rot: "Classif. negativa", key: "classif" },
        { rot: "Mês ref.", key: "mesReferencia", classe: "fixo" },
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

  GS.ORDEM_SETORES = ["analistas", "reguladores", "consultores"];        // setores com dashboard de equipe
  GS.ORDEM_PREENCHIMENTO = [];                                           // sem aba de preenchimento: a Data da Vistoria Inicial é editada no próprio dashboard dos reguladores
  GS.DASH_ORDEM = ["sinistro", "analistas", "reguladores", "consultores"];   // ordem dos dashboards
})();

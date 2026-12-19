# Painel do Sinistro · Grupo Support

## Base dos processos: aba INTEGRAÇÃO

Os processos do painel vêm da aba **INTEGRAÇÃO** da GERENCIAL, e não mais da aba SIGA. Entra quem tem processo
aberto no SIGA: coluna **TAREFA SIGA** preenchida. As relações são as mesmas das fórmulas da aba SIGA:
- PROTOCOLO SGA e STATUS SIGA saem da própria linha (colunas T e F).
- Os dados do SGA são buscados por PROTOCOLO | Cobertura | Proprietário.
- SETOR e POR TAREFA vêm da aba TAREFAS (ver `linhasSigaDaIntegracao` em `api/_core.js`).

Os processos "Somente SGA" se ligam à INTEGRAÇÃO pela mesma chave do Integrador: protocolo + cobertura + nome.

As colunas **EVENTO SIGA** (AC) e **VEÍCULO SIGA** (AD) da INTEGRAÇÃO trazem da aba SIGA o evento detalhado e o
veículo. São ARRAYFORMULA na linha 2, então não digite nada abaixo delas. Sem essas colunas, o evento é a Origem
e o veículo é o modelo do SGA (só associado). O Responsável do SIGA não é usado: o analista (filtro **Analista**,
cartões e CSV) é o **ANALISTA RESPONSAVEL** do SGA. Se a INTEGRAÇÃO não tiver a coluna TAREFA SIGA, o painel volta
a ler a aba SIGA.

## Atualização de dados e transcrições

O "Atualizado em" do topo é a **última mudança nos dados das abas SGA (A:AF) e INTEGRAÇÃO (A:S)**, as colunas
que o integrador grava. Edições em outras abas não contam. O Drive só informa a modificação do arquivo inteiro,
então o painel guarda uma impressão digital dessas duas abas na linha **"SGA + INTEGRAÇÃO"** da aba
`_ATUALIZACAO_INTEGRADOR`: coluna B = hora, coluna C = impressão. Quando a impressão muda, o painel grava como
hora a modificação da planilha no Drive naquele momento (`modifiedTime`, escopo `drive.metadata.readonly`), que é
quando o integrador gravou. Para marcar uma hora à mão, preencha a coluna B e apague a C. Sem essa linha, o topo
usa a modificação da planilha no Drive. Os dashboards consultam de novo a cada 30 segundos (cache de 30 segundos).

Se uma leitura do Google ficar parada, o servidor pede de novo depois de alguns segundos e usa a resposta que chegar
primeiro; sem resposta no limite, devolve erro e a tela mantém os últimos dados (`lerJson` em `api/_core.js`). Gravações
nunca são repetidas.

Ao lado, o "Último registro em" mostra a data do registro mais recente que entrou nas abas **SGA** (coluna
DATA COMUNICADO EVENTO) e **INTEGRAÇÃO** (coluna Cadastro), e só delas (ver `ultimoRegistro` em `api/_core.js`).
Datas depois de hoje são erro de digitação e ficam de fora. Ao passar o mouse, aparece a data de cada aba.

### Comissão dos analistas e dos reguladores

Dois dashboards à parte (`api/comissao.js`, regras em `api/_comissao.js`, tela em `assets/comissao.js`). A coordenação vê
os dois; os analistas veem só **Comissão Analistas** e os reguladores só **Comissão Reguladores**, sem poder alterar.

- **Analistas** — cada linha da aba SGA é um evento, contado no mês da DATA COMUNICADO EVENTO para o ANALISTA RESPONSAVEL.
  Vale a coluna STATUS SGA dessa aba: arquivado, cancelado e EXCLUIR ficam fora; `ARQUIVADO CONSIDERAR` e `CANCELADO
  CONSIDERAR` entram e aparecem sempre (colunas do quadro por evento), mesmo zerados no mês. Cada evento e cada
  vistoria valem R$ 5,00. Tem direito quem completa 3 meses de casa até o último dia do mês; os eventos de quem ainda não
  tem são divididos igualmente entre quem tem direito e teve evento no mês. Sem data de admissão, a pessoa fica sem cálculo.
- Eventos e vistorias dos analistas dividem o mesmo quadro, nas abas **Por evento** e **Por vistoria**.
- Evento sem ANALISTA RESPONSAVEL não entra na comissão e aparece num aviso, com a lista em "Ver eventos". O de status
  `ONLINE` (entrada de novo processo) não vira aviso.
- **Reguladores** — vistorias x R$ 30,00. A regra dos 3 meses não se aplica.
- **Vistorias (dos dois)** — planilha ANALISTAS (`SHEET_VISTORIAS`, só leitura; `api/_vistorias.js`), uma aba "VISTORIA
  PRESENCIAL" por mês; a do mês corrente não traz o mês no nome. Conta a linha com DATA REALIZADA no mês da aba, como nos
  quadros da própria planilha; sem analista (ou regulador) ela não entra e aparece num aviso. Vistoria sem DATA REALIZADA
  também não entra; o aviso dela só aparece na tela dos reguladores. O primeiro nome vira o nome
  completo quando só uma pessoa da base tem aquele nome.

A coordenação informa, edita ou apaga a data de admissão clicando nela, na tabela da comissão.
O que ela digita fica na aba **COMISSÃO ADMISSÃO** da planilha gerencial, criada na primeira gravação. O integrador não
mexe nela, então a atualização da base não apaga nada. O cálculo é refeito a cada abertura: se um status mudar no SGA, o mês antigo muda junto.

### Status fechados nos gráficos (cancelado/arquivado)

O painel mostra só o trabalho **em aberto** (tarefa aberta no SIGA + negados/exclusivos). Para conferência com o
relatório do SGA, os processos **CANCELADO/ARQUIVADO** sem tarefa aberta entram num conjunto à parte (`statusExtra`,
montado em `carregarTudo` da INTEGRAÇÃO + SGA) que o cliente mescla **apenas** no gráfico "Por status (SGA)" e na
matriz SIGA×SGA — nunca nos indicadores, na lista ou na tabela por pessoa (a contagem operacional não muda). No
gráfico de status os status do SGA aparecem individualmente (ex.: `CANCELADO CONSIDERAR`, `CANCELADO DESCONSIDERAR`,
`ARQUIVADO CONSIDERAR`). Na **comparação** SIGA×SGA (matriz e indicador de divergência), `CANCELADO CONSIDERAR` e
`CANCELADO DESCONSIDERAR` equivalem a `CANCELADO`, e `ARQUIVADO CONSIDERAR`/`DESCONSIDERAR` a `ARQUIVADO`, para não
acusar divergência de status indevida. Finalizados/em andamento não entram (seriam ~17 mil linhas, inviável no payload).

Na lista dos **analistas**, a coluna "Dias" passou a ser **"Dias úteis do comunicado"** (dias úteis desde a data do
comunicado, descontando fim de semana e feriado nacional — bate com o NETWORKDAYS do relatório), não mais dias
corridos em aberto. "Dias em atraso" (coluna O do SIGA) continua à parte.

A área Transcrições usa o login individual já existente do painel. Cada usuário consulta apenas seus registros; os logins listados em `TRANSCRICOES_ADMIN_USERS` consultam todos. `larissa` e `support` foram indicados como administradores; inclua outros somente quando identificados.

As transcrições são guardadas na aba oculta `TRANSCRICOES` da planilha do painel (`SHEET_SINISTRO`), gravadas pela conta de serviço (`GOOGLE_SERVICE_ACCOUNT_JSON`) usada pelos dados. Para habilitar, configure na Vercel `GEMINI_API_KEY`, `GEMINI_MODEL` (opcional) e `TRANSCRICOES_ADMIN_USERS`. Colunas: `id, criado_em, usuario, nome_arquivo, referencia, metadados` (JSON), `texto`. A gravação usa valor bruto (RAW), então um texto que comece com `=` nunca vira fórmula. Edição (`PATCH`): só o dono do registro ou a coordenação altera; a duração medida no envio é preservada. A autorização por usuário é aplicada na API do painel. O áudio é enviado ao Gemini; na planilha são salvos somente a transcrição e os metadados informados. Antes, as transcrições ficavam no Supabase (`supabase/transcricoes.sql`, sem uso); o export de 99 registros foi carregado na aba. O envio web nesta versão aceita áudio de até 2,5 MB; o transcritor Windows continua disponível para arquivos maiores e PDF/TXT.

É necessário validar o funcionamento com o Supabase, a chave Gemini e as contas individuais antes de publicar para a equipe.

Site **novo e independente** que reúne, numa **única página**, os dashboards e o
preenchimento dos três setores do sinistro — **analistas, reguladores e
consultores** — no mesmo padrão visual dos painéis de conferência e
acompanhamento (verde `#a9c927`, Poppins, etiquetas em pílula, gráficos SVG).

```
Início (hero)  ─┐
Dashboards     ─┤ Analistas · Reguladores · Consultores   (indicadores, gráficos, lista)
Preenchimento  ─┘ Analistas · Reguladores · Consultores   (cartões editáveis, salvar)
                 └── menu lateral navega entre tudo, em uma página só
```

> ⚠️ **Uso interno.** As planilhas reais têm nomes e placas de associados. Enquanto
> o site mostra **dados de demonstração** ele pode ser publicado livremente; ao
> ligar nas planilhas reais (etapa 2), ele passa a exigir login e nunca deve ser
> aberto sem senha.

---

## Duas etapas (como combinado)

1. **Visual (agora).** Tudo funciona estático, sem build e sem servidor, com
   **dados de demonstração** que têm as **mesmas colunas das planilhas reais**
   (abas `ANALISTAS`/`VIDROS`, `REGULADORES`, `CONSULTORES TEC.`). É o que o grupo
   support valida. O preenchimento salva no próprio navegador e os dashboards já
   refletem a alteração — demonstrando o ciclo *preenchimento → dados → painel*.
2. **Conexão com o Sheets (após validação).** Troca-se a camada de dados por
   funções serverless que leem/gravam as planilhas do Google com a conta de
   serviço. O resto do site **não muda**. Ver *Próximo passo* abaixo.

---

## Estrutura

```
painel-sinistro/
  index.html              casca: menu lateral, topo, rodapé
  assets/
    estilo.css            design system do Grupo Support + layout (menu, hero)
    base.js               helpers, formatadores, tooltip e gráficos (barras, colunas, matriz)
    dados.js              CAMADA DE DADOS — demo hoje; ponto único de troca para o Sheets
    setores.js            config de cada setor (campos editáveis, colunas da lista)
    app.js                shell + roteador + telas de Início e Dashboards
    formulario.js         telas de Preenchimento (cartões editáveis + salvar)
    comissao.js           dashboards de comissão (analistas e reguladores)
  vercel.json             cabeçalhos (noindex) — site estático, sem build
  .env.example            variáveis da etapa 2 (conexão com o Sheets)
```

A navegação é por hash (`#/dashboard/analistas`, `#/preenchimento/reguladores`…),
então é uma página só; não há rotas de servidor a configurar.

---

## Ver na sua máquina

Qualquer servidor estático serve. Com o Python que acompanha o Integrador:

```bash
cd painel-sinistro
"../sistema/python/python.exe" -m http.server 8099
```

Abra <http://127.0.0.1:8099>. (Abrir o `index.html` com dois cliques não funciona:
o navegador bloqueia carregar os `assets/*.js` por `file://`.)

---

## Publicar na Vercel

Site **estático, sem build** — *Framework Preset* = **Other**.

**A) Pelo site (sem instalar nada):** suba a pasta `painel-sinistro` para um
repositório no GitHub, em <https://vercel.com/new> clique *Import* e selecione-o.
Em *Root Directory* aponte para `painel-sinistro` se o repositório tiver mais coisa.

**B) Pela linha de comando** (dentro de `painel-sinistro`):

```bash
npm i -g vercel
vercel
```

Na etapa 1 não há variáveis de ambiente a definir. É um projeto Vercel **separado**
do `painel-web` (que publica os painéis gerados pela ferramenta local).

---

## Próximo passo — conectar ao Google Sheets (etapa 2)

Quando o grupo support validar o visual:

1. **Camada de dados.** Em `assets/dados.js`, `GS.DB.carregar(chave)` e
   `GS.DB.salvarValores(...)` são o **único ponto de troca**: passam a ser
   `fetch('/api/dados?setor=…')` e `fetch('/api/salvar', { method:'POST', … })`.
2. **Funções serverless** em `api/` (Node, como no `painel-web`) leem/gravam as
   planilhas **do lado do servidor** com a conta de serviço — a chave nunca vai ao
   navegador. Reaproveitam os IDs das planilhas dos links `GOOGLE_*` de
   `sistema\configuracao.env` e a mesma conta de serviço.
3. **Variáveis** em *Settings → Environment Variables* da Vercel (ver
   `.env.example`): `VIEW_USER`/`VIEW_PASSWORD` (login), `GOOGLE_SERVICE_ACCOUNT_JSON`
   e `SHEET_ANALISTAS` / `SHEET_REGULADORES` / `SHEET_CONSULTORES`.
4. **Login** (HTTP Basic Auth) passa a proteger o site, porque ele exibirá dados
   de associados.

Como as telas só consomem o que a camada de dados devolve, nenhuma tela precisa
ser reescrita nessa troca.

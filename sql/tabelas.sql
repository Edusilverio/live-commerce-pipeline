-- Tabelas do Coletor Live no BigQuery. ${DATASET} é trocado pelo valor do config.json.
-- Toda coleta é acrescentada (append). As views vw_* mostram só a coleta mais recente de cada live.
-- Particionadas por data da live e agrupadas por cliente e room_id.

CREATE TABLE IF NOT EXISTS `${DATASET}.lives` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  conta STRING, nome STRING, inicio_ts TIMESTAMP, inicio_local STRING, fim_local STRING, horas FLOAT64, gmv_max BOOL,
  gmv NUMERIC, itens INT64, ticket NUMERIC, gmv_hora NUMERIC, impressoes INT64, visualizacoes INT64, espectadores INT64,
  custo_ads NUMERIC, roi_gmvmax FLOAT64, novos_seguidores INT64,
  kpis JSON, kpis_aprox JSON, comparacao JSON, notas JSON, cobertura JSON, conferencia JSON, avisos ARRAY<STRING>
) PARTITION BY data CLUSTER BY cliente, room_id;

CREATE TABLE IF NOT EXISTS `${DATASET}.live_produtos` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  produto_id STRING, posicao INT64, nome STRING, fixado_no_fim BOOL, gmv NUMERIC, itens INT64, impressoes INT64,
  ctr FLOAT64, carrinho INT64, estoque INT64, vezes_fixado INT64, min_fixado FLOAT64, cliques INT64,
  conversao FLOAT64, ticket NUMERIC, gpm NUMERIC, parte_gmv FLOAT64
) PARTITION BY data CLUSTER BY cliente, room_id, produto_id;

CREATE TABLE IF NOT EXISTS `${DATASET}.live_fixacoes` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  produto_id STRING, produto STRING, inicio_ts TIMESTAMP, fim_ts TIMESTAMP
) PARTITION BY data CLUSTER BY cliente, room_id, produto_id;

CREATE TABLE IF NOT EXISTS `${DATASET}.live_trafego` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  canal STRING, canal_pai STRING, gmv NUMERIC, impressoes INT64, visualizacoes INT64, tap_through FLOAT64,
  ctr FLOAT64, ctor FLOAT64, gpm NUMERIC, parte_gmv FLOAT64, parte_impressoes FLOAT64, parte_visualizacoes FLOAT64
) PARTITION BY data CLUSTER BY cliente, room_id;

CREATE TABLE IF NOT EXISTS `${DATASET}.live_publico` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  perfil STRING, dimensao STRING, categoria STRING, qtd INT64, pct FLOAT64
) PARTITION BY data CLUSTER BY cliente, room_id;

CREATE TABLE IF NOT EXISTS `${DATASET}.live_seguidores` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  grupo STRING, gmv NUMERIC, pedidos INT64, compradores INT64, espectadores INT64, aov NUMERIC
) PARTITION BY data CLUSTER BY cliente, room_id;

CREATE TABLE IF NOT EXISTS `${DATASET}.live_curva` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  ts TIMESTAMP, hora_local STRING, gmv NUMERIC, impressoes INT64, produtos_fixados ARRAY<STRING>
) PARTITION BY data CLUSTER BY cliente, room_id;

CREATE TABLE IF NOT EXISTS `${DATASET}.live_acoes` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  tipo STRING, inicio_local STRING, fim_local STRING, vistos INT64, cliques INT64, participantes INT64, produto STRING
) PARTITION BY data CLUSTER BY cliente, room_id;

CREATE TABLE IF NOT EXISTS `${DATASET}.live_videos` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  video_id STRING, nome STRING, impressoes INT64, visualizacoes INT64, gmv NUMERIC
) PARTITION BY data CLUSTER BY cliente, room_id;

CREATE TABLE IF NOT EXISTS `${DATASET}.live_diagnostico` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  pilar STRING, criterio STRING, ok BOOL, prioridade BOOL, comparacao STRING, dicas ARRAY<STRING>, roteiro ARRAY<STRING>
) PARTITION BY data CLUSTER BY cliente, room_id;

-- Comentários do replay: um por linha, sem usuário (e-mail, @menções e telefone mascarados na captura).
-- t_s = segundos desde o início da live. Cobertura da leitura em lives.trechos_lidos / trechos_total.
CREATE TABLE IF NOT EXISTS `${DATASET}.live_comentarios` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  comentario_id STRING, t_s FLOAT64, texto STRING, repetido BOOL, temas ARRAY<STRING>
) PARTITION BY data CLUSTER BY cliente, room_id;

-- Colunas acrescentadas depois da criação de `lives` (comentários).
ALTER TABLE `${DATASET}.lives` ADD COLUMN IF NOT EXISTS comentarios_lidos INT64;
ALTER TABLE `${DATASET}.lives` ADD COLUMN IF NOT EXISTS trechos_lidos INT64;
ALTER TABLE `${DATASET}.lives` ADD COLUMN IF NOT EXISTS trechos_total INT64;
ALTER TABLE `${DATASET}.lives` ADD COLUMN IF NOT EXISTS comentarios_erro STRING;

CREATE TABLE IF NOT EXISTS `${DATASET}.raw_respostas` (
  coleta_id STRING, room_id STRING, cliente STRING, data DATE, coletado_em TIMESTAMP,
  endpoint STRING, stats_types ARRAY<INT64>, payload JSON
) PARTITION BY data CLUSTER BY cliente, room_id, endpoint;

-- macro_lives do Partner Center (Análise de LIVE › Exportar dados de LIVE): base acumulada, UMA linha por live.
-- Nunca apaga: live nova entra; live dos últimos N dias é atualizada pelo export mais novo; live antiga fica como está.
-- Cada export é carregado em macro_lives_entrada (substituída a cada vez) e entra na base por MERGE (bigquery.js).
-- `bruto` guarda o texto original de cada coluna do CSV. Os CSVs originais ficam em exportacoes/.
-- Liga com as tabelas do LIVE Dashboard por room_id ("ID da transmissão ao vivo").
CREATE TABLE IF NOT EXISTS `${DATASET}.macro_lives` (
  room_id STRING, creator_usuario STRING, creator_nome STRING, titulo STRING,
  data DATE, inicio_local STRING, fim_local STRING, inicio_ts TIMESTAMP, fim_ts TIMESTAMP, duracao_s INT64,
  gmv_atribuido NUMERIC, gmv_direto NUMERIC, itens_atribuidos INT64, itens_criador INT64, espectadores INT64,
  gpm_exibicao NUMERIC, taxa_visitantes FLOAT64, pedidos_pagos INT64, clientes INT64, visualizacoes INT64,
  comentarios INT64, compartilhamentos INT64, curtidas INT64, preco_medio NUMERIC, ctor FLOAT64,
  duracao_media_s INT64, novos_seguidores INT64, produtos INT64, impressoes_produto INT64, cliques_produto INT64, ctr FLOAT64,
  extras JSON, bruto JSON,
  arquivo STRING, atualizado_em TIMESTAMP, primeira_captura_em TIMESTAMP
) PARTITION BY data CLUSTER BY creator_usuario, room_id;

CREATE TABLE IF NOT EXISTS `${DATASET}.macro_lives_entrada` LIKE `${DATASET}.macro_lives`;

-- Análise da loja › Seus vendedores › Exportar: uma linha por loja e por período exportado, todo export acrescentado.
-- Export de um dia (periodo_inicio = periodo_fim) alimenta vw_shop_diario; export de vários dias serve para conferência.
-- Taxas em fração. loja_id vem da tela (o export só traz o nome). `bruto` guarda o texto original de cada coluna.
CREATE TABLE IF NOT EXISTS `${DATASET}.shop_lojas` (
  data DATE, periodo_inicio DATE, periodo_fim DATE, loja_id STRING, loja_nome STRING,
  gmv NUMERIC, itens_vendidos INT64, gmv_live NUMERIC, gmv_video NUMERIC, gmv_cartao NUMERIC, gmv_afiliados NUMERIC,
  media_clientes INT64, reembolsos NUMERIC, impressoes INT64, media_visitantes INT64, taxa_conversao FLOAT64,
  extras JSON, bruto JSON, arquivo STRING, exportado_em TIMESTAMP
) PARTITION BY data CLUSTER BY loja_nome;

-- Uma linha por loja e dia, do export mais recente daquele dia. GMV Real = GMV − GMV de afiliados (regra do comercial).
CREATE OR REPLACE VIEW `${DATASET}.vw_shop_diario` AS
SELECT * EXCEPT (rn), gmv - IFNULL(gmv_afiliados, 0) AS gmv_real
FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY data, loja_nome ORDER BY exportado_em DESC) AS rn
  FROM `${DATASET}.shop_lojas` WHERE periodo_inicio = periodo_fim
) WHERE rn = 1;

-- Conferência: soma dos dias × export do período (o mais recente de cada período e loja). Diferença ≠ 0 = investigar.
CREATE OR REPLACE VIEW `${DATASET}.vw_shop_conferencia` AS
WITH periodo AS (
  SELECT * FROM (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY periodo_inicio, periodo_fim, loja_nome ORDER BY exportado_em DESC) AS rn
    FROM `${DATASET}.shop_lojas` WHERE periodo_fim > periodo_inicio
  ) WHERE rn = 1
)
SELECT p.periodo_inicio, p.periodo_fim, p.loja_nome, p.exportado_em AS periodo_exportado_em,
  COUNT(d.data) AS dias_carregados, DATE_DIFF(p.periodo_fim, p.periodo_inicio, DAY) + 1 AS dias_periodo,
  p.gmv AS gmv_periodo, SUM(d.gmv) AS gmv_soma_dias, SUM(d.gmv) - p.gmv AS dif_gmv,
  p.gmv_afiliados AS afiliados_periodo, SUM(d.gmv_afiliados) AS afiliados_soma_dias, SUM(d.gmv_afiliados) - p.gmv_afiliados AS dif_afiliados,
  p.itens_vendidos AS itens_periodo, SUM(d.itens_vendidos) AS itens_soma_dias, SUM(d.itens_vendidos) - p.itens_vendidos AS dif_itens
FROM periodo p
LEFT JOIN `${DATASET}.vw_shop_diario` d ON d.loja_nome = p.loja_nome AND d.data BETWEEN p.periodo_inicio AND p.periodo_fim
GROUP BY 1, 2, 3, 4, 6, 7, 10, 13;

-- Coleta mais recente de cada live.
CREATE OR REPLACE VIEW `${DATASET}.vw_ultima_coleta` AS
SELECT room_id, ARRAY_AGG(coleta_id ORDER BY coletado_em DESC LIMIT 1)[OFFSET(0)] AS coleta_id
FROM `${DATASET}.lives` GROUP BY room_id;

-- As views abaixo são geradas para cada tabela pelo comando criar-tabelas:
-- vw_lives, vw_live_produtos, vw_live_fixacoes, vw_live_trafego, ... (mesmas colunas, só a última coleta)

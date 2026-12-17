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

-- Exports da Análise da loja com a chave da loja: loja_id; sem ele (exports de antes de 10/12/2026, quando o coletor ainda não
-- capturava o ID), o ID que aquele nome tem nos outros exports; sem nenhum, o nome.
CREATE OR REPLACE VIEW `${DATASET}.vw_shop_lojas` AS
WITH ids AS (
  SELECT loja_nome, ARRAY_AGG(loja_id ORDER BY exportado_em DESC LIMIT 1)[OFFSET(0)] AS id
  FROM `${DATASET}.shop_lojas` WHERE loja_id IS NOT NULL GROUP BY 1
)
SELECT s.*, COALESCE(s.loja_id, ids.id, s.loja_nome) AS loja_chave
FROM `${DATASET}.shop_lojas` s LEFT JOIN ids USING (loja_nome);

-- Uma linha por loja e dia, do export mais recente daquele dia. GMV Real = GMV − GMV de afiliados (regra do comercial).
-- A loja é identificada pela loja_chave, não pelo nome: o nome muda ("Passo Firme Centro" virou "Passo Firme Centro RJ"
-- em 09/12/2026 e, separando por nome, o dia aparecia duas vezes). loja_nome = nome mais recente daquela loja.
CREATE OR REPLACE VIEW `${DATASET}.vw_shop_diario` AS
SELECT * EXCEPT (rn, loja_nome, nome_atual), nome_atual AS loja_nome, gmv - IFNULL(gmv_afiliados, 0) AS gmv_real
FROM (
  SELECT *,
    ROW_NUMBER() OVER (PARTITION BY data, loja_chave ORDER BY exportado_em DESC) AS rn,
    FIRST_VALUE(loja_nome) OVER (PARTITION BY loja_chave ORDER BY data DESC, exportado_em DESC) AS nome_atual
  FROM `${DATASET}.vw_shop_lojas` WHERE periodo_inicio = periodo_fim
) WHERE rn = 1;

-- Conferência: soma dos dias × export do período (o mais recente de cada período e loja). Diferença ≠ 0 = investigar.
CREATE OR REPLACE VIEW `${DATASET}.vw_shop_conferencia` AS
WITH periodo AS (
  SELECT * FROM (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY periodo_inicio, periodo_fim, loja_chave ORDER BY exportado_em DESC) AS rn
    FROM `${DATASET}.vw_shop_lojas` WHERE periodo_fim > periodo_inicio
  ) WHERE rn = 1
)
SELECT p.periodo_inicio, p.periodo_fim, p.loja_nome, p.exportado_em AS periodo_exportado_em,
  COUNT(d.data) AS dias_carregados, DATE_DIFF(p.periodo_fim, p.periodo_inicio, DAY) + 1 AS dias_periodo,
  p.gmv AS gmv_periodo, SUM(d.gmv) AS gmv_soma_dias, SUM(d.gmv) - p.gmv AS dif_gmv,
  p.gmv_afiliados AS afiliados_periodo, SUM(d.gmv_afiliados) AS afiliados_soma_dias, SUM(d.gmv_afiliados) - p.gmv_afiliados AS dif_afiliados,
  p.itens_vendidos AS itens_periodo, SUM(d.itens_vendidos) AS itens_soma_dias, SUM(d.itens_vendidos) - p.itens_vendidos AS dif_itens
FROM periodo p
LEFT JOIN `${DATASET}.vw_shop_diario` d ON d.loja_chave = p.loja_chave AND d.data BETWEEN p.periodo_inicio AND p.periodo_fim
GROUP BY 1, 2, 3, 4, 6, 7, 10, 13;

-- Análise de vídeo › Lista de vídeos › "Exportar todos os dados de vídeo": uma linha por vídeo e por período exportado,
-- todo export acrescentado. Métricas DO PERÍODO (não acumuladas). Export de um dia alimenta vw_video_diario; export de
-- vários dias serve para conferência. video_id = ID numérico do TikTok (do link); chave = video_id, ou o ID interno, ou
-- um hash (vídeo apagado vem sem link e sem ID). Taxas em fração. `bruto` guarda o texto original de cada coluna.
CREATE TABLE IF NOT EXISTS `${DATASET}.video_desempenho` (
  data DATE, periodo_inicio DATE, periodo_fim DATE, chave STRING, video_id STRING, video_vid STRING,
  creator_usuario STRING, creator_nome STRING, link STRING, titulo STRING, publicado_em DATE, duracao_s INT64,
  gmv_atribuido NUMERIC, itens_atribuidos INT64, gpm NUMERIC, visualizacoes INT64, taxa_exibicao FLOAT64, produto_id STRING,
  curtidas INT64, comentarios INT64, compartilhamentos INT64, ctr FLOAT64, ctor FLOAT64,
  extras JSON, bruto JSON, arquivo STRING, exportado_em TIMESTAMP
) PARTITION BY data CLUSTER BY creator_usuario, chave;

-- Uma linha por vídeo e dia, do export mais recente daquele dia.
CREATE OR REPLACE VIEW `${DATASET}.vw_video_diario` AS
SELECT * EXCEPT (rn) FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY data, chave ORDER BY exportado_em DESC) AS rn
  FROM `${DATASET}.video_desempenho` WHERE periodo_inicio = periodo_fim
) WHERE rn = 1;

-- Conferência por criador: soma dos dias × export do período (o mais recente de cada período). Diferença ≠ 0 = investigar.
CREATE OR REPLACE VIEW `${DATASET}.vw_video_conferencia` AS
WITH ultimo AS (
  SELECT periodo_inicio, periodo_fim, MAX(exportado_em) AS exportado_em
  FROM `${DATASET}.video_desempenho` WHERE periodo_fim > periodo_inicio GROUP BY 1, 2
), periodo AS (
  SELECT v.periodo_inicio, v.periodo_fim, v.exportado_em, v.creator_usuario,
    SUM(v.gmv_atribuido) AS gmv, SUM(v.itens_atribuidos) AS itens, SUM(v.visualizacoes) AS visualizacoes, COUNT(*) AS videos
  FROM `${DATASET}.video_desempenho` v JOIN ultimo u USING (periodo_inicio, periodo_fim, exportado_em)
  GROUP BY 1, 2, 3, 4
), dias AS (
  SELECT p.periodo_inicio, p.periodo_fim, d.creator_usuario, COUNT(DISTINCT d.data) AS dias_com_dados,
    SUM(d.gmv_atribuido) AS gmv, SUM(d.itens_atribuidos) AS itens, SUM(d.visualizacoes) AS visualizacoes
  FROM (SELECT DISTINCT periodo_inicio, periodo_fim FROM periodo) p
  JOIN `${DATASET}.vw_video_diario` d ON d.data BETWEEN p.periodo_inicio AND p.periodo_fim
  GROUP BY 1, 2, 3
)
SELECT p.periodo_inicio, p.periodo_fim, p.creator_usuario, p.exportado_em AS periodo_exportado_em, p.videos,
  d.dias_com_dados, DATE_DIFF(p.periodo_fim, p.periodo_inicio, DAY) + 1 AS dias_periodo,
  p.gmv AS gmv_periodo, d.gmv AS gmv_soma_dias, IFNULL(d.gmv, 0) - p.gmv AS dif_gmv,
  p.itens AS itens_periodo, d.itens AS itens_soma_dias, IFNULL(d.itens, 0) - p.itens AS dif_itens,
  p.visualizacoes AS views_periodo, d.visualizacoes AS views_soma_dias, IFNULL(d.visualizacoes, 0) - p.visualizacoes AS dif_views
FROM periodo p LEFT JOIN dias d USING (periodo_inicio, periodo_fim, creator_usuario);

-- Análise de produto › "Exportar todos os dados de produtos dos criadores": uma linha por CRIADOR × PRODUTO e por período
-- exportado, todo export acrescentado. Métricas DO PERÍODO. Export de um dia alimenta vw_produto_diario; export de
-- vários dias serve para conferência. chave = creator_usuario|produto_id. Taxas (ctr, ctor) em fração.
-- atribuido_* = compras depois de clicar (inclui mais tarde); direto_* / pedidos_sku_* = compra direta no link.
CREATE TABLE IF NOT EXISTS `${DATASET}.produto_desempenho` (
  data DATE, periodo_inicio DATE, periodo_fim DATE, chave STRING,
  creator_usuario STRING, creator_nome STRING, produto_id STRING, produto_nome STRING, loja_nome STRING,
  categoria_1 STRING, categoria_2 STRING,
  gmv_atribuido NUMERIC, gmv_atribuido_live NUMERIC, gmv_atribuido_video NUMERIC, gmv_atribuido_cartao NUMERIC,
  gmv_direto NUMERIC, gmv_direto_live NUMERIC, gmv_direto_video NUMERIC, gmv_direto_cartao NUMERIC, gmv_reembolso_direto NUMERIC,
  pedidos_atribuidos INT64, pedidos_atribuidos_live INT64, pedidos_atribuidos_video INT64, pedidos_atribuidos_cartao INT64,
  pedidos_sku_criador INT64, pedidos_sku_live INT64, pedidos_sku_video INT64, pedidos_sku_cartao INT64,
  itens_atribuidos INT64, itens_atribuidos_live INT64, itens_atribuidos_video INT64, itens_atribuidos_cartao INT64,
  itens_criador INT64, itens_criador_live INT64, itens_criador_video INT64, itens_cartao INT64, itens_reembolsados INT64,
  visualizacoes INT64, cliques INT64, ctr FLOAT64, ctor FLOAT64,
  extras JSON, bruto JSON, arquivo STRING, exportado_em TIMESTAMP
) PARTITION BY data CLUSTER BY creator_usuario, produto_id;

-- Uma linha por criador × produto e dia, do export mais recente daquele dia.
CREATE OR REPLACE VIEW `${DATASET}.vw_produto_diario` AS
SELECT * EXCEPT (rn) FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY data, chave ORDER BY exportado_em DESC) AS rn
  FROM `${DATASET}.produto_desempenho` WHERE periodo_inicio = periodo_fim
) WHERE rn = 1;

-- Conferência por criador: soma dos dias × export do período (o mais recente de cada período). Diferença ≠ 0 = investigar.
CREATE OR REPLACE VIEW `${DATASET}.vw_produto_conferencia` AS
WITH ultimo AS (
  SELECT periodo_inicio, periodo_fim, MAX(exportado_em) AS exportado_em
  FROM `${DATASET}.produto_desempenho` WHERE periodo_fim > periodo_inicio GROUP BY 1, 2
), periodo AS (
  SELECT v.periodo_inicio, v.periodo_fim, v.exportado_em, v.creator_usuario,
    SUM(v.gmv_atribuido) AS gmv, SUM(v.itens_atribuidos) AS itens, SUM(v.visualizacoes) AS visualizacoes, COUNT(*) AS linhas
  FROM `${DATASET}.produto_desempenho` v JOIN ultimo u USING (periodo_inicio, periodo_fim, exportado_em)
  GROUP BY 1, 2, 3, 4
), dias AS (
  SELECT p.periodo_inicio, p.periodo_fim, d.creator_usuario, COUNT(DISTINCT d.data) AS dias_com_dados,
    SUM(d.gmv_atribuido) AS gmv, SUM(d.itens_atribuidos) AS itens, SUM(d.visualizacoes) AS visualizacoes
  FROM (SELECT DISTINCT periodo_inicio, periodo_fim FROM periodo) p
  JOIN `${DATASET}.vw_produto_diario` d ON d.data BETWEEN p.periodo_inicio AND p.periodo_fim
  GROUP BY 1, 2, 3
)
SELECT p.periodo_inicio, p.periodo_fim, p.creator_usuario, p.exportado_em AS periodo_exportado_em, p.linhas,
  d.dias_com_dados, DATE_DIFF(p.periodo_fim, p.periodo_inicio, DAY) + 1 AS dias_periodo,
  p.gmv AS gmv_periodo, d.gmv AS gmv_soma_dias, IFNULL(d.gmv, 0) - p.gmv AS dif_gmv,
  p.itens AS itens_periodo, d.itens AS itens_soma_dias, IFNULL(d.itens, 0) - p.itens AS dif_itens,
  p.visualizacoes AS views_periodo, d.visualizacoes AS views_soma_dias, IFNULL(d.visualizacoes, 0) - p.visualizacoes AS dif_views
FROM periodo p LEFT JOIN dias d USING (periodo_inicio, periodo_fim, creator_usuario);

-- Relatório personalizado do Partner Center, dimensão Shop (src/relatorio.js): uma linha por loja e export, todo export
-- acrescentado. Export de um dia alimenta vw_relatorio_lojas_diario. Traz loja_id e loja_codigo direto.
CREATE TABLE IF NOT EXISTS `${DATASET}.relatorio_lojas` (
  data DATE, periodo_inicio DATE, periodo_fim DATE,
  periodo STRING, loja_codigo STRING, loja_id STRING, loja_nome STRING,
  live_pedidos_sku INT64, live_itens INT64, gmv_live NUMERIC, live_ctor_sku FLOAT64,
  live_ctr FLOAT64, live_visualizacoes INT64, live_gpm_exibicao NUMERIC, live_duracao_media FLOAT64,
  gmv_video NUMERIC, video_pedidos_sku INT64, video_media_clientes_dia FLOAT64, video_ctor_sku FLOAT64,
  video_gpm NUMERIC, video_impressoes_produto INT64, video_cliques_produto INT64, video_ctr FLOAT64,
  video_visualizacoes INT64, video_espectadores_produto FLOAT64, vitrine_itens INT64, vitrine_impressoes INT64,
  vitrine_media_clientes_dia FLOAT64, gmv NUMERIC, pedidos INT64, clientes FLOAT64,
  itens_vendidos INT64, ticket_medio NUMERIC, pedidos_sku INT64, gmv_cartao NUMERIC,
  itens_cancelados_devolvidos INT64, gmv_com_cofinanciamento NUMERIC, reembolsos NUMERIC, pct_gmv_live_criador FLOAT64,
  pct_gmv_live_vendedor FLOAT64, pct_gmv_video_criador FLOAT64, pct_gmv_video_vendedor FLOAT64, impressoes_unicas_produto FLOAT64,
  impressoes_produto INT64, cliques_produto INT64, ticket_medio_sku NUMERIC, cliques_unicos FLOAT64,
  afil_gmv_conteudo NUMERIC, afil_amostras_enviadas INT64, afil_frete_estimado NUMERIC, afil_conteudos_amostra INT64,
  gmv_live_criador NUMERIC, gmv_video_afiliado NUMERIC, afil_gmv_colab_aberta NUMERIC, afil_gmv_colab_direcionada NUMERIC,
  afil_gmv_colab_parceiro NUMERIC, gmv_criadores NUMERIC, itens_criadores INT64, afil_reembolsos NUMERIC,
  afil_itens_reembolsados INT64, afil_ticket_medio NUMERIC, afil_ctor FLOAT64, afil_videos INT64,
  afil_lives INT64, afil_media_produtos_colab_dia FLOAT64, afil_media_lives_com_venda_dia FLOAT64, afil_media_videos_com_venda_dia FLOAT64,
  afil_ctr FLOAT64, afil_media_criadores_postaram_dia FLOAT64, afil_media_criadores_com_venda_dia FLOAT64, afil_media_produtos_vendidos_dia FLOAT64,
  afil_media_clientes_dia FLOAT64, afil_criadores_em_colab INT64, afil_comissao_estimada NUMERIC, afil_taxa_fixa_estimada NUMERIC,
  extras JSON, bruto JSON, arquivo STRING, exportado_em TIMESTAMP
) PARTITION BY data CLUSTER BY loja_id;

-- Uma linha por loja e dia, do export mais recente daquele dia.
CREATE OR REPLACE VIEW `${DATASET}.vw_relatorio_lojas_diario` AS
SELECT * EXCEPT (rn) FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY data, loja_id ORDER BY exportado_em DESC) AS rn
  FROM `${DATASET}.relatorio_lojas` WHERE periodo_inicio = periodo_fim
) WHERE rn = 1;

-- Conferência por dia: Relatório personalizado × Análise da loja (GMV, GMV LIVE, itens; GMV de criadores × GMV de afiliados).
CREATE OR REPLACE VIEW `${DATASET}.vw_relatorio_x_shop` AS
WITH r AS (
  SELECT data, COUNT(*) AS lojas, SUM(gmv) AS gmv, SUM(gmv_live) AS gmv_live, SUM(itens_vendidos) AS itens, SUM(gmv_criadores) AS gmv_criadores
  FROM `${DATASET}.vw_relatorio_lojas_diario` GROUP BY 1
), s AS (
  SELECT data, COUNT(*) AS lojas, SUM(gmv) AS gmv, SUM(gmv_live) AS gmv_live, SUM(itens_vendidos) AS itens, SUM(gmv_afiliados) AS gmv_afiliados
  FROM `${DATASET}.vw_shop_diario` GROUP BY 1
)
SELECT data, r.lojas AS lojas_relatorio, s.lojas AS lojas_shop, r.gmv AS gmv_relatorio, s.gmv AS gmv_shop, r.gmv - s.gmv AS dif_gmv,
  r.gmv_live - s.gmv_live AS dif_gmv_live, r.itens - s.itens AS dif_itens, r.gmv_criadores - s.gmv_afiliados AS dif_gmv_afiliados
FROM r LEFT JOIN s USING (data);

-- Relatório personalizado, dimensões Loja + LIVE da conta do TikTok (src/relatorio_lives.js, desde 17/12/2026): uma linha por
-- leitura × loja × live, só as linhas com movimento; métricas do período lido (periodo_inicio–periodo_fim, normalmente os
-- últimos 28 dias); data = dia em que a live começou. A tela é cortada pelo TikTok (não traz todas as lives): serve para
-- descobrir lives que a macro não tem (contas oficiais das marcas, lives de antes da autorização) e o loja_id de cada live.
CREATE TABLE IF NOT EXISTS `${DATASET}.relatorio_lives` (
  periodo_inicio DATE, periodo_fim DATE, room_id STRING, loja_id STRING, loja_codigo STRING, loja_nome STRING, titulo STRING,
  data DATE, inicio_local STRING, fim_local STRING, inicio_ts TIMESTAMP, fim_ts TIMESTAMP,
  gmv_atribuido NUMERIC, gmv_direto NUMERIC, itens_atribuidos INT64, itens_vendidos INT64, espectadores INT64,
  gpm_exibicao NUMERIC, taxa_visitantes FLOAT64, pedidos_atribuidos INT64, clientes INT64, duracao_s INT64,
  visualizacoes INT64, comentarios INT64, compartilhamentos INT64, curtidas INT64, preco_medio NUMERIC, ctor FLOAT64,
  duracao_media_s FLOAT64, novos_seguidores INT64, produtos INT64, impressoes_produto INT64, cliques_produto INT64, ctr FLOAT64,
  extras STRING, lido_em TIMESTAMP
) PARTITION BY DATE(lido_em) CLUSTER BY loja_id, room_id;

-- Uma linha por live × loja, da leitura mais recente em que ela apareceu, com a marcação de quem está ou não na macro
-- (Análise de LIVE) e se já tem Painel da LIVE coletado.
CREATE OR REPLACE VIEW `${DATASET}.vw_relatorio_lives` AS
SELECT r.* EXCEPT (rn),
  r.room_id IN (SELECT room_id FROM `${DATASET}.macro_lives`) AS na_macro,
  r.room_id IN (SELECT room_id FROM `${DATASET}.lives`) AS painel_coletado
FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY room_id, loja_id ORDER BY lido_em DESC) AS rn
  FROM `${DATASET}.relatorio_lives`
) r WHERE rn = 1;

-- Seller Center › Análise de produtos (src/seller_produtos.js), desde 15/12/2026: lojas acessadas pelo Seller Center (hoje só a
-- Suave Care). Uma linha por produto e export; métricas do grupo Tudo sem prefixo e por origem com prefixo (live_vend_,
-- video_vend_, afil_, cartao_). Colunas geradas da lista do leitor (node src/seller_produtos.js --ddl).
CREATE TABLE IF NOT EXISTS `${DATASET}.seller_produtos` (
  data DATE, periodo_inicio DATE, periodo_fim DATE, loja_id STRING, loja_nome STRING, produto_id STRING, produto_nome STRING, faixa_gmv STRING,
  gmv NUMERIC, gmv_atrib_live_vend NUMERIC, gmv_live_vend NUMERIC, gmv_ind_live_vend NUMERIC, gmv_atrib_video_vend NUMERIC, gmv_video_vend NUMERIC,
  gmv_ind_video_vend NUMERIC, gmv_atrib_criador NUMERIC, gmv_atrib_live_criador NUMERIC, gmv_live_afil NUMERIC, gmv_ind_live_criador NUMERIC, gmv_atrib_video_afil NUMERIC,
  gmv_video_afil NUMERIC, gmv_ind_video_criador NUMERIC, gmv_cartao_vend NUMERIC, pedidos INT64, pedidos_sku INT64, itens INT64,
  clientes INT64, ticket_medio NUMERIC, impressoes INT64, cliques INT64, ctr FLOAT64, carrinho INT64,
  taxa_carrinho FLOAT64, ctor FLOAT64, impressoes_unicas INT64, cliques_unicos INT64, ctr_unica FLOAT64, usuarios_carrinho INT64,
  taxa_carrinho_unica FLOAT64, ctor_unica FLOAT64, gmv_com_impostos NUMERIC, imposto NUMERIC, gmv_cofinanciamento NUMERIC, frete NUMERIC,
  reembolsos NUMERIC, itens_reembolsados INT64, clientes_reembolso INT64, loja_impressoes INT64, loja_cliques INT64, loja_cliques_unicos INT64,
  loja_clientes INT64, loja_ctr FLOAT64, loja_ctor FLOAT64, loja_gmv NUMERIC, loja_itens INT64, live_vend_gmv_atrib NUMERIC,
  live_vend_gmv NUMERIC, live_vend_gmv_ind NUMERIC, live_vend_pedidos_atrib INT64, live_vend_pedidos_sku_atrib INT64, live_vend_pedidos_sku INT64, live_vend_pedidos_sku_ind INT64,
  live_vend_itens_atrib INT64, live_vend_itens INT64, live_vend_itens_ind INT64, live_vend_clientes INT64, live_vend_ticket_medio_atrib NUMERIC, live_vend_novas_lives INT64,
  live_vend_impressoes INT64, live_vend_cliques INT64, live_vend_ctr FLOAT64, live_vend_carrinho INT64, live_vend_taxa_carrinho FLOAT64, live_vend_ctor FLOAT64,
  live_vend_impressoes_unicas INT64, live_vend_cliques_unicos INT64, live_vend_ctr_unica FLOAT64, live_vend_usuarios_carrinho INT64, live_vend_taxa_carrinho_unica FLOAT64, live_vend_ctor_unica FLOAT64,
  video_vend_gmv_atrib NUMERIC, video_vend_gmv NUMERIC, video_vend_gmv_ind NUMERIC, video_vend_pedidos_atrib INT64, video_vend_pedidos_sku_atrib INT64, video_vend_pedidos_sku INT64,
  video_vend_pedidos_sku_ind INT64, video_vend_itens_atrib INT64, video_vend_itens INT64, video_vend_itens_ind INT64, video_vend_clientes INT64, video_vend_ticket_medio_atrib NUMERIC,
  video_vend_novos_videos INT64, video_vend_impressoes INT64, video_vend_cliques INT64, video_vend_ctr FLOAT64, video_vend_carrinho INT64, video_vend_taxa_carrinho FLOAT64,
  video_vend_ctor FLOAT64, video_vend_impressoes_unicas INT64, video_vend_cliques_unicos INT64, video_vend_ctr_unica FLOAT64, video_vend_usuarios_carrinho INT64, video_vend_taxa_carrinho_unica FLOAT64,
  video_vend_ctor_unica FLOAT64, afil_gmv_atrib NUMERIC, afil_gmv_atrib_live NUMERIC, afil_gmv_live_afil NUMERIC, afil_gmv_ind_live_criador NUMERIC, afil_gmv_atrib_video NUMERIC,
  afil_gmv_video_afil NUMERIC, afil_gmv_ind_video_criador NUMERIC, afil_pedidos_atrib INT64, afil_pedidos_sku_atrib INT64, afil_itens_atrib INT64, afil_clientes INT64,
  afil_ticket_medio_atrib NUMERIC, afil_criadores_media_dia FLOAT64, afil_novas_lives INT64, afil_novos_videos INT64, afil_impressoes INT64, afil_cliques INT64,
  afil_ctr FLOAT64, afil_carrinho INT64, afil_taxa_carrinho FLOAT64, afil_ctor FLOAT64, afil_impressoes_unicas INT64, afil_cliques_unicos INT64,
  afil_ctr_unica FLOAT64, afil_usuarios_carrinho INT64, afil_taxa_carrinho_unica FLOAT64, afil_ctor_unica FLOAT64, afil_impressoes_live INT64, afil_cliques_live INT64,
  afil_ctr_live FLOAT64, afil_carrinho_live INT64, afil_taxa_carrinho_live FLOAT64, afil_ctor_live FLOAT64, afil_impressoes_unicas_live INT64, afil_cliques_unicos_live INT64,
  afil_ctr_unica_live FLOAT64, afil_usuarios_carrinho_live INT64, afil_taxa_carrinho_unica_live FLOAT64, afil_ctor_unica_live FLOAT64, afil_impressoes_video INT64, afil_cliques_video INT64,
  afil_ctr_video FLOAT64, afil_carrinho_video INT64, afil_taxa_carrinho_video FLOAT64, afil_ctor_video FLOAT64, afil_impressoes_unicas_video INT64, afil_cliques_unicos_video INT64,
  afil_ctr_unica_video FLOAT64, afil_usuarios_carrinho_video INT64, afil_taxa_carrinho_unica_video FLOAT64, afil_ctor_unica_video FLOAT64, cartao_gmv_atrib NUMERIC, cartao_gmv NUMERIC,
  cartao_gmv_ind NUMERIC, cartao_pedidos_atrib INT64, cartao_pedidos_sku_atrib INT64, cartao_pedidos_sku INT64, cartao_pedidos_sku_ind INT64, cartao_itens_atrib INT64,
  cartao_itens INT64, cartao_itens_ind INT64, cartao_clientes INT64, cartao_ticket_medio_atrib NUMERIC, cartao_impressoes INT64, cartao_cliques INT64,
  cartao_ctr FLOAT64, cartao_carrinho INT64, cartao_taxa_carrinho FLOAT64, cartao_ctor FLOAT64, cartao_impressoes_unicas INT64, cartao_cliques_unicos INT64,
  cartao_ctr_unica FLOAT64, cartao_usuarios_carrinho INT64, cartao_taxa_carrinho_unica FLOAT64, cartao_ctor_unica FLOAT64,
  extras JSON, arquivo STRING, exportado_em TIMESTAMP
) PARTITION BY data CLUSTER BY loja_id, produto_id;

-- Uma linha por loja × produto e dia, do export mais recente daquele dia.
CREATE OR REPLACE VIEW `${DATASET}.vw_seller_produtos_diario` AS
SELECT * EXCEPT (rn) FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY data, loja_id, produto_id ORDER BY exportado_em DESC) AS rn
  FROM `${DATASET}.seller_produtos` WHERE periodo_inicio = periodo_fim
) WHERE rn = 1;

-- Conferência: soma dos produtos do dia × total da loja no Shop (Partner Center). Diferença ≠ 0 = investigar.
CREATE OR REPLACE VIEW `${DATASET}.vw_seller_x_shop` AS
WITH p AS (
  SELECT data, loja_id, ANY_VALUE(loja_nome) AS loja_nome, COUNT(*) AS produtos, COUNTIF(gmv > 0) AS produtos_com_venda,
    SUM(gmv) AS gmv, SUM(itens) AS itens
  FROM `${DATASET}.vw_seller_produtos_diario` GROUP BY 1, 2
)
SELECT p.*, s.gmv AS gmv_shop, s.itens_vendidos AS itens_shop, p.gmv - s.gmv AS dif_gmv, p.itens - s.itens_vendidos AS dif_itens
FROM p LEFT JOIN `${DATASET}.vw_shop_diario` s ON s.data = p.data AND s.loja_chave = p.loja_id;

-- Autorizações das lojas (Gerenciamento de vendedores › Gerenciar serviços, src/servicos.js): uma foto por dia de todas as
-- ordens de serviço. aut_bussola = libera os dados da Bússola (o que alimenta as extrações).
CREATE TABLE IF NOT EXISTS `${DATASET}.servicos_lojas` (
  captura_dia DATE, capturado_em TIMESTAMP, loja_nome STRING, loja_id STRING, categoria STRING, status STRING,
  autorizacao_id STRING, servico_nome STRING, inicio DATETIME, vence_em DATETIME, periodo_dias INT64, relatorio_servico STRING,
  aut_compra BOOL, aut_conta BOOL, aut_ticket BOOL, aut_funcao BOOL, aut_bussola BOOL, dias_para_vencer INT64, bruto JSON
) PARTITION BY captura_dia CLUSTER BY loja_nome;

-- Foto mais recente, com os dias até vencer recalculados para hoje.
CREATE OR REPLACE VIEW `${DATASET}.vw_servicos_atual` AS
SELECT * EXCEPT (dias_para_vencer),
  DATE_DIFF(DATE(vence_em), CURRENT_DATE('America/Sao_Paulo'), DAY) AS dias_para_vencer
FROM `${DATASET}.servicos_lojas`
WHERE captura_dia = (SELECT MAX(captura_dia) FROM `${DATASET}.servicos_lojas`);

-- Coleta mais recente de cada live.
CREATE OR REPLACE VIEW `${DATASET}.vw_ultima_coleta` AS
SELECT room_id, ARRAY_AGG(coleta_id ORDER BY coletado_em DESC LIMIT 1)[OFFSET(0)] AS coleta_id
FROM `${DATASET}.lives` GROUP BY room_id;

-- As views abaixo são geradas para cada tabela pelo comando criar-tabelas:
-- vw_lives, vw_live_produtos, vw_live_fixacoes, vw_live_trafego, ... (mesmas colunas, só a última coleta)

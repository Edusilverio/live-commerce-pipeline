// Checagem de saúde dos dados no BigQuery (npm run saude): uma lista de perguntas que, respondidas, dizem se o que está
// no BigQuery está completo e confere. Não abre o navegador; só lê o BigQuery. Cada checagem devolve as linhas com
// problema (nenhuma = OK). Níveis: ERRO (dado faltando ou que não confere: o código de saída vira 1 e, na VM, o
// rotina.sh manda e-mail) e ATENÇÃO (vale olhar, mas pode ser normal). Na VM roda no fim da fila da 01:00.
const { cliente } = require('./bigquery');

const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

// [nome, nível, sql, como mostrar uma linha]. ${ds} = projeto.dataset; @hoje = hoje em São Paulo (trocado por DATE 'AAAA-MM-DD').
function checagens(ds, dsOperacao) {
  const atraso = (rotulo, sql, dias) => [`atualização: ${rotulo}`, 'ERRO',
    `SELECT ultimo FROM (${sql}) WHERE ultimo IS NULL OR ultimo < DATE_SUB(@hoje, INTERVAL ${dias} DAY)`,
    (r) => `último dia ${r.ultimo?.value || r.ultimo || 'nenhum'} (esperado a partir de D-${dias})`];
  // Dias sem nenhum dado nos últimos 60 dias (até D-3, para não acusar o que o TikTok ainda não liberou).
  const buracos = (rotulo, view, desde = null) => [`dias faltando: ${rotulo}`, 'ERRO',
    `SELECT d AS dia FROM UNNEST(GENERATE_DATE_ARRAY(${desde ? `GREATEST(DATE '${desde}', DATE_SUB(@hoje, INTERVAL 60 DAY))` : 'DATE_SUB(@hoje, INTERVAL 60 DAY)'}, DATE_SUB(@hoje, INTERVAL 3 DAY))) d
     WHERE d NOT IN (SELECT DISTINCT data FROM \`${ds}.${view}\` WHERE data >= DATE_SUB(@hoje, INTERVAL 61 DAY)) ORDER BY d`,
    (r) => r.dia.value];
  const conferencia = (rotulo, view, chave) => [`conferência 28 dias: ${rotulo}`, 'ERRO',
    `SELECT ${chave} AS quem, periodo_inicio, periodo_fim, ROUND(dif_gmv, 2) AS dif_gmv, dif_itens FROM \`${ds}.${view}\`
     WHERE periodo_fim = (SELECT MAX(periodo_fim) FROM \`${ds}.${view}\` WHERE periodo_fim < @hoje)
       AND DATE_DIFF(periodo_fim, periodo_inicio, DAY) = 27 AND (ABS(IFNULL(dif_gmv, 0)) > 0.05 OR IFNULL(dif_itens, 0) != 0)`,
    (r) => `${r.quem}: ${r.periodo_inicio.value}–${r.periodo_fim.value}, diferença GMV ${r.dif_gmv}, itens ${r.dif_itens}`];
  return [
    atraso('Análise de LIVE (macro)', `SELECT MAX(data) ultimo FROM \`${ds}.macro_lives\``, 2),
    atraso('Painel da LIVE (coleta)', `SELECT MAX(data) ultimo FROM \`${ds}.lives\``, 4),
    atraso('Análise da loja (Shop)', `SELECT MAX(data) ultimo FROM \`${ds}.vw_shop_diario\``, 2),
    atraso('Análise de vídeo', `SELECT MAX(data) ultimo FROM \`${ds}.vw_video_diario\``, 3),
    atraso('Análise de produto', `SELECT MAX(data) ultimo FROM \`${ds}.vw_produto_diario\``, 3),
    atraso('Relatório personalizado (loja)', `SELECT MAX(data) ultimo FROM \`${ds}.vw_relatorio_lojas_diario\``, 3),
    atraso('Relatório personalizado (lives)', `SELECT MAX(DATE(lido_em, 'America/Sao_Paulo')) ultimo FROM \`${ds}.relatorio_lives\``, 1),
    atraso('Seller Center (Suave Care)', `SELECT MAX(data) ultimo FROM \`${ds}.vw_seller_produtos_diario\``, 2),
    atraso('Autorizações (Gerenciar serviços)', `SELECT MAX(captura_dia) ultimo FROM \`${ds}.servicos_lojas\``, 1),
    atraso('Cópia da operação (Firestore)', `SELECT MAX(copia_dia) ultimo FROM \`${dsOperacao}.firestore_copia\``, 1),

    buracos('Análise da loja', 'vw_shop_diario'),
    buracos('Análise de vídeo', 'vw_video_diario'),
    buracos('Análise de produto', 'vw_produto_diario'),
    buracos('Relatório personalizado (loja)', 'vw_relatorio_lojas_diario'),
    buracos('Seller Center (Suave Care)', 'vw_seller_produtos_diario', '2026-10-16'),

    conferencia('Análise da loja (soma dos dias × período)', 'vw_shop_conferencia', 'loja_nome'),
    conferencia('Análise de vídeo (soma dos dias × período)', 'vw_video_conferencia', 'creator_usuario'),
    conferencia('Análise de produto (soma dos dias × período)', 'vw_produto_conferencia', 'creator_usuario'),
    // Mesma loja e dia nas duas fontes (Lumière e Belle Rose só existem no relatório; lojas novas só no Shop: o total não bate).
    ['conferência: Relatório personalizado × Análise da loja, mesma loja e dia (30 dias)', 'ERRO',
      `SELECT r.data, r.loja_nome, ROUND(r.gmv - s.gmv, 2) dif_gmv, r.itens_vendidos - s.itens_vendidos dif_itens
       FROM \`${ds}.vw_relatorio_lojas_diario\` r JOIN \`${ds}.vw_shop_diario\` s ON s.data = r.data AND s.loja_id = r.loja_id
       WHERE r.data >= DATE_SUB(@hoje, INTERVAL 30 DAY) AND (ABS(r.gmv - s.gmv) > 0.05 OR r.itens_vendidos != s.itens_vendidos) ORDER BY r.data`,
      (r) => `${r.data.value} ${r.loja_nome}: diferença GMV ${r.dif_gmv}, itens ${r.dif_itens}`],
    ['conferência: Seller Center (Suave Care) × Análise da loja (30 dias)', 'ERRO',
      `SELECT data, loja_nome, ROUND(dif_gmv, 2) dif_gmv, dif_itens FROM \`${ds}.vw_seller_x_shop\`
       WHERE data >= DATE_SUB(@hoje, INTERVAL 30 DAY) AND (ABS(IFNULL(dif_gmv, 0)) > 0.05 OR IFNULL(dif_itens, 0) != 0) ORDER BY data`,
      (r) => `${r.data.value} ${r.loja_nome}: diferença GMV ${r.dif_gmv}, itens ${r.dif_itens}`],

    ['macro: live repetida', 'ERRO',
      `SELECT room_id, COUNT(*) n FROM \`${ds}.macro_lives\` GROUP BY 1 HAVING n > 1`, (r) => `${r.room_id} (${r.n}×)`],
    ['horário: macro × Painel da LIVE (30 dias)', 'ERRO',
      `SELECT m.room_id, m.creator_usuario, TIMESTAMP_DIFF(m.inicio_ts, l.inicio_ts, MINUTE) AS dif_min
       FROM \`${ds}.macro_lives\` m JOIN \`${ds}.vw_lives\` l USING (room_id)
       WHERE m.data >= DATE_SUB(@hoje, INTERVAL 30 DAY) AND ABS(TIMESTAMP_DIFF(m.inicio_ts, l.inicio_ts, MINUTE)) > 5`,
      (r) => `${r.room_id} (${r.creator_usuario}): ${r.dif_min} min`],
    ['coleta: lives da macro de D-14 a D-3 sem Painel da LIVE', 'ATENÇÃO',
      `SELECT m.room_id, m.creator_usuario, m.data FROM \`${ds}.macro_lives\` m
       WHERE m.data BETWEEN DATE_SUB(@hoje, INTERVAL 14 DAY) AND DATE_SUB(@hoje, INTERVAL 3 DAY)
         AND m.room_id NOT IN (SELECT room_id FROM \`${ds}.lives\`) ORDER BY m.data`,
      (r) => `${r.data.value} ${r.creator_usuario} ${r.room_id}`],
    // Lives de antes da autorização da loja não abrem o painel: não contam.
    ['coleta: lives fora da macro (Relatório personalizado) sem Painel da LIVE', 'ATENÇÃO',
      `WITH aut AS (SELECT loja_id, MIN(DATE(inicio)) desde FROM \`${ds}.servicos_lojas\` WHERE aut_bussola GROUP BY 1)
       SELECT r.room_id, r.loja_nome, r.data FROM \`${ds}.vw_relatorio_lives\` r LEFT JOIN aut USING (loja_id)
       WHERE NOT r.na_macro AND NOT r.painel_coletado AND r.data <= DATE_SUB(@hoje, INTERVAL 3 DAY)
         AND (aut.desde IS NULL OR r.data >= aut.desde) ORDER BY r.data`,
      (r) => `${r.data.value} ${r.loja_nome} ${r.room_id}`],
    ['autorizações vencendo em até 15 dias', 'ATENÇÃO',
      `SELECT loja_nome, servico_nome, DATE(vence_em) vence, dias_para_vencer FROM \`${ds}.vw_servicos_atual\`
       WHERE status LIKE '%tiv%' AND dias_para_vencer BETWEEN 0 AND 15 ORDER BY dias_para_vencer`,
      (r) => `${r.loja_nome} · ${r.servico_nome}: vence ${r.vence.value} (${r.dias_para_vencer} dia(s))`],
  ];
}

async function checarSaude(cfg, { log = console.log } = {}) {
  const bq = cliente(cfg);
  const ds = `${cfg.projeto}.${cfg.dataset}`;
  const dsOperacao = `${cfg.projeto}.${cfg.dataset_operacao || 'operacao'}`;
  const hoje = hojeSP();
  const lista = checagens(ds, dsOperacao);
  const resultados = await Promise.all(lista.map(async ([nome, nivel, sql, mostrar]) => {
    try {
      // A data vai escrita no SQL: parâmetro DATE pela biblioteca chegou nulo (e toda comparação virava "OK").
      const [linhas] = await bq.query({ query: sql.replaceAll('@hoje', `DATE '${hoje}'`), location: cfg.local || 'southamerica-east1' });
      return { nome, nivel: linhas.length ? nivel : 'OK', itens: linhas.map(mostrar) };
    } catch (e) {
      return { nome, nivel: 'ERRO', itens: [`a checagem não rodou: ${e.message.split('\n')[0]}`] };
    }
  }));
  log(`Saúde dos dados em ${ds} (hoje ${hoje})`);
  for (const r of resultados) {
    log(`${r.nivel.padEnd(7)} ${r.nome}${r.itens.length ? ` · ${r.itens.length}` : ''}`);
    r.itens.slice(0, 10).forEach((i) => log(`          ${i}`));
    if (r.itens.length > 10) log(`          ... e mais ${r.itens.length - 10}`);
  }
  const erros = resultados.filter((r) => r.nivel === 'ERRO').length, atencao = resultados.filter((r) => r.nivel === 'ATENÇÃO').length;
  log(`${resultados.length} checagens: ${resultados.length - erros - atencao} OK, ${atencao} atenção, ${erros} erro(s)`);
  return { erros, atencao, resultados };
}

module.exports = { checarSaude, checagens };

const fs = require('fs');
const os = require('os');
const path = require('path');
const { BigQuery } = require('@google-cloud/bigquery');

const TABELAS = ['lives', 'live_produtos', 'live_fixacoes', 'live_trafego', 'live_publico', 'live_seguidores', 'live_curva', 'live_acoes', 'live_videos', 'live_diagnostico', 'raw_respostas'];

function cliente(cfg) {
  return new BigQuery({ projectId: cfg.projeto, location: cfg.local || 'US' });
}

async function criarTabelas(cfg) {
  const bq = cliente(cfg), ds = `${cfg.projeto}.${cfg.dataset}`;
  const [existe] = await bq.dataset(cfg.dataset).exists();
  if (!existe) await bq.createDataset(cfg.dataset, { location: cfg.local || 'US' });
  const ddl = fs.readFileSync(path.join(__dirname, '..', 'sql', 'tabelas.sql'), 'utf8').replaceAll('${DATASET}', ds);
  await bq.query({ query: ddl });
  const views = TABELAS.filter((t) => t !== 'raw_respostas').map((t) =>
    `CREATE OR REPLACE VIEW \`${ds}.vw_${t}\` AS SELECT t.* FROM \`${ds}.${t}\` t JOIN \`${ds}.vw_ultima_coleta\` u USING (room_id, coleta_id);`).join('\n');
  await bq.query({ query: views });
}

// Lives que já têm uma coleta feita depois de N dias do início: os números já assentaram, não precisa coletar de novo.
async function livesEstaveis(cfg, roomIds) {
  if (!roomIds.length) return new Set();
  const [linhas] = await cliente(cfg).query({
    query: `SELECT DISTINCT room_id FROM \`${cfg.projeto}.${cfg.dataset}.lives\`
            WHERE room_id IN UNNEST(@ids) AND inicio_ts IS NOT NULL
              AND coletado_em >= TIMESTAMP_ADD(inicio_ts, INTERVAL @dias DAY)`,
    params: { ids: roomIds, dias: cfg.dias_para_estabilizar ?? 3 },
  });
  return new Set(linhas.map((l) => l.room_id));
}

// Load job (gratuito) em vez de streaming insert; um arquivo NDJSON por tabela.
async function carregar(cfg, porTabela) {
  const bq = cliente(cfg), resumo = {};
  for (const [tabela, linhas] of Object.entries(porTabela)) {
    if (!linhas.length) continue;
    const arq = path.join(os.tmpdir(), `coletor-${tabela}-${process.pid}-${Date.now()}.ndjson`);
    fs.writeFileSync(arq, linhas.map((l) => JSON.stringify(l)).join('\n') + '\n');
    try {
      await bq.dataset(cfg.dataset).table(tabela).load(arq, { sourceFormat: 'NEWLINE_DELIMITED_JSON', writeDisposition: 'WRITE_APPEND' });
      resumo[tabela] = linhas.length;
    } finally {
      fs.rmSync(arq, { force: true });
    }
  }
  return resumo;
}

// Uma exportação da macro_lives -> tabela macro_lives. Se o mesmo arquivo (sha256) já foi carregado, não carrega de novo.
async function carregarMacroLives(cfg, item, lives) {
  const [ja] = await cliente(cfg).query({
    query: `SELECT COUNT(*) AS n FROM \`${cfg.projeto}.${cfg.dataset}.macro_lives\` WHERE sha256 = @sha`,
    params: { sha: item.sha256 },
  });
  if (ja[0].n > 0) return { macro_lives: 0, ja_carregado: true };
  const meta = { export_data: item.data, exportado_em: item.exportado_em, arquivo: item.arquivo, sha256: item.sha256 };
  return carregar(cfg, { macro_lives: lives.map((l) => ({ ...meta, ...l })) });
}

module.exports = { TABELAS, criarTabelas, livesEstaveis, carregar, carregarMacroLives };

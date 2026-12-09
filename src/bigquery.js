const fs = require('fs');
const os = require('os');
const path = require('path');
const { BigQuery } = require('@google-cloud/bigquery');

const TABELAS = ['lives', 'live_produtos', 'live_fixacoes', 'live_trafego', 'live_publico', 'live_seguidores', 'live_curva', 'live_acoes', 'live_videos', 'live_diagnostico', 'live_comentarios', 'raw_respostas'];

// Credencial: com "credenciais" no config (chave JSON da conta de serviço, guardada FORA do projeto), usa a conta de serviço,
// que não expira. Sem ela, usa o login pessoal (gcloud auth application-default login), que o Workspace faz expirar.
function cliente(cfg) {
  const opcoes = { projectId: cfg.projeto, location: cfg.local || 'US' };
  if (cfg.credenciais) {
    const arq = cfg.credenciais.replace(/^%USERPROFILE%|^~/, require('os').homedir());
    if (!fs.existsSync(arq)) throw new Error(`não achei a chave da conta de serviço em ${arq} (campo "credenciais" do config.json)`);
    opcoes.keyFilename = arq;
  }
  return new BigQuery(opcoes);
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

// Lives que já têm uma coleta feita N horas (padrão 24) depois do início: o GMV atribuído já assentou, não precisa coletar de novo.
async function livesEstaveis(cfg, roomIds) {
  if (!roomIds.length) return new Set();
  const [linhas] = await cliente(cfg).query({
    query: `SELECT DISTINCT room_id FROM \`${cfg.projeto}.${cfg.dataset}.lives\`
            WHERE room_id IN UNNEST(@ids) AND inicio_ts IS NOT NULL
              AND coletado_em >= TIMESTAMP_ADD(inicio_ts, INTERVAL @horas HOUR)`,
    params: { ids: roomIds, horas: cfg.horas_para_estabilizar ?? 24 },
  });
  return new Set(linhas.map((l) => l.room_id));
}

// Load job (gratuito) em vez de streaming insert; um arquivo NDJSON por tabela.
async function carregar(cfg, porTabela, { writeDisposition = 'WRITE_APPEND' } = {}) {
  const bq = cliente(cfg), resumo = {};
  for (const [tabela, linhas] of Object.entries(porTabela)) {
    if (!linhas.length) continue;
    const arq = path.join(os.tmpdir(), `coletor-${tabela}-${process.pid}-${Date.now()}.ndjson`);
    fs.writeFileSync(arq, linhas.map((l) => JSON.stringify(l)).join('\n') + '\n');
    try {
      await bq.dataset(cfg.dataset).table(tabela).load(arq, { sourceFormat: 'NEWLINE_DELIMITED_JSON', writeDisposition });
      resumo[tabela] = linhas.length;
    } finally {
      fs.rmSync(arq, { force: true });
    }
  }
  return resumo;
}

// Uma exportação -> base macro_lives, com a mesma regra de base_macro.js:
// carrega o export inteiro em macro_lives_entrada (substitui) e faz MERGE na base. Rodar duas vezes o mesmo arquivo não duplica nada.
async function carregarMacroLives(cfg, item, lives, dias = 7) {
  const bq = cliente(cfg), ds = `${cfg.projeto}.${cfg.dataset}`;
  const meta = { arquivo: item.arquivo, atualizado_em: item.exportado_em, primeira_captura_em: item.exportado_em };
  await carregar(cfg, { macro_lives_entrada: lives.map((l) => ({ ...l, ...meta })) }, { writeDisposition: 'WRITE_TRUNCATE' });
  const [md] = await bq.dataset(cfg.dataset).table('macro_lives').getMetadata();
  const set = md.schema.fields.map((f) => f.name).filter((c) => c !== 'room_id' && c !== 'primeira_captura_em').map((c) => `${c} = E.${c}`).join(', ');
  const [job] = await bq.createQueryJob({
    query: `MERGE \`${ds}.macro_lives\` B USING \`${ds}.macro_lives_entrada\` E ON B.room_id = E.room_id
            WHEN NOT MATCHED THEN INSERT ROW
            WHEN MATCHED AND E.data >= DATE_SUB(DATE(@export_data), INTERVAL @dias DAY) AND E.atualizado_em > B.atualizado_em
              THEN UPDATE SET ${set}`,
    params: { export_data: item.data, dias },
  });
  await job.getQueryResults();
  const [jmd] = await job.getMetadata();
  const st = (jmd.statistics.query || {}).dmlStats || {};
  return { novas: Number(st.insertedRowCount || 0), atualizadas: Number(st.updatedRowCount || 0) };
}

module.exports = { TABELAS, cliente, criarTabelas, livesEstaveis, carregar, carregarMacroLives };

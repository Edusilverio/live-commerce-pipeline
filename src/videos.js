// Análise de vídeo (Partner Center › Análise de vídeo › Lista de vídeos › "Exportar todos os dados de vídeo").
// CSV "VideoAnalysis_All_Creators_<AAAAMMDD>_<AAAAMMDD>.csv" (data final INCLUSIVA: um dia = mesmo dia nos dois),
// linha 1 = cabeçalho, linha 2 = descrição das métricas, depois uma linha por vídeo com as métricas DO PERÍODO
// (conferido em 11/12: o mesmo vídeo teve 941 visualizações em 08/12 e 19 em 09/12). Inclui vídeos antigos que
// tiveram movimento no período. Taxas vêm em % ("12.50") e são gravadas como fração (0.125).
// "ID do vídeo" é um ID interno (v14025g...); o ID numérico do TikTok está no link. Vídeo apagado vem com "--"
// nos dois: a chave vira um hash de criador + publicação + título.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { lerCsv, _t: { moeda, inteiro, duracao } } = require('./macro_lives');
const { percentual } = require('./shop_lojas')._t;
const { carregar, cliente } = require('./bigquery');
const { traduzirCabecalho } = require('./idioma');

const COLUNAS = {
  'Nome do criador': ['creator_usuario', 'texto'],
  'Apelido do criador': ['creator_nome', 'texto'],
  'ID do vídeo': ['video_vid', 'texto'],
  'Link': ['link', 'texto'],
  'Nome do vídeo': ['titulo', 'texto'],
  'Data da publicação': ['publicado_em', 'data'],
  'Duração': ['duracao_s', 'duracao'],
  'GMV atribuído': ['gmv_atribuido', 'moeda'],
  'Itens atribuídos vendidos': ['itens_atribuidos', 'inteiro'],
  'GPM de vídeo': ['gpm', 'moeda'],
  'Visualizações': ['visualizacoes', 'inteiro'],
  'Taxa de exibição': ['taxa_exibicao', 'percentual'],
  'ID do produto': ['produto_id', 'texto'],
  'Curtidas': ['curtidas', 'inteiro'],
  'Comentários': ['comentarios', 'inteiro'],
  'Compartilhamentos': ['compartilhamentos', 'inteiro'],
  'Taxa de Cliques (CTR)': ['ctr', 'percentual'],
  'CTOR (pedido de SKU) (vídeo)': ['ctor', 'percentual'],
};
const data = (v) => (/^\d{4}-\d\d-\d\d$/.test(String(v).trim()) ? String(v).trim() : undefined);
const CONVERTE = { moeda, inteiro, duracao, percentual, data };
const vazio = (v) => v === '' || v === '-' || v === '--';

// "VideoAnalysis_All_Creators_20261209_20261209.csv" -> { periodo_inicio: '2026-12-09', periodo_fim: '2026-12-09' }
function periodoDoNomeVideo(arquivo) {
  const m = path.basename(arquivo).match(/_(\d{4})(\d\d)(\d\d)_(\d{4})(\d\d)(\d\d)/);
  return m ? { periodo_inicio: `${m[1]}-${m[2]}-${m[3]}`, periodo_fim: `${m[4]}-${m[5]}-${m[6]}` } : null;
}

// Devolve { videos, avisos, cabecalho }. `meta` vai em toda linha (arquivo, exportado_em).
function lerVideos(txt, arquivo, meta = {}) {
  const avisosIdioma = [];
  const [cabLido, , ...resto] = lerCsv(txt);
  const cab = cabLido && traduzirCabecalho(cabLido, 'videos', avisosIdioma);
  if (!cab || !cab.includes('ID do vídeo')) throw new Error('o arquivo não tem a coluna "ID do vídeo": é mesmo o export de Análise de vídeo?');
  const avisos = [...avisosIdioma];
  const faltam = Object.keys(COLUNAS).filter((c) => !cab.includes(c));
  const novas = cab.filter((c) => c && !COLUNAS[c]);
  if (faltam.length) avisos.push(`colunas que sumiram do export: ${faltam.join(', ')}`);
  if (novas.length) avisos.push(`colunas novas no export (ficam em "extras"): ${novas.join(', ')}`);
  const periodo = periodoDoNomeVideo(arquivo) || {};
  if (!periodo.periodo_inicio) avisos.push(`não achei o período no nome do arquivo ${path.basename(arquivo)}`);

  const videos = [];
  for (const r of resto) {
    const v = { ...periodo, data: periodo.periodo_inicio || null, ...meta }, extras = {}, problemas = [];
    cab.forEach((nome, i) => {
      const x = (r[i] ?? '').replace(/^\t/, '').trim(); // o TikTok põe um TAB antes do ID do produto
      const def = COLUNAS[nome];
      if (!def) { if (nome) extras[nome] = x; return; }
      const [col, tipo] = def;
      if (vazio(x)) { v[col] = null; return; }
      if (tipo === 'texto') { v[col] = x; return; }
      const c = CONVERTE[tipo](x);
      if (c === undefined) { problemas.push(`${nome}="${x}"`); v[col] = null; } else v[col] = c;
    });
    if (!v.creator_usuario && !v.link && !v.video_vid) continue;
    const m = String(v.link || '').match(/\/video\/(\d+)/);
    v.video_id = m ? m[1] : null;
    v.chave = v.video_id || v.video_vid
      || 'h' + crypto.createHash('sha1').update([v.creator_usuario, v.publicado_em, v.titulo, v.duracao_s].join('|')).digest('hex').slice(0, 16);
    v.extras = extras;
    v.bruto = Object.fromEntries(cab.map((nome, i) => [nome, r[i] ?? '']));
    if (problemas.length) avisos.push(`vídeo ${v.chave}: não entendi ${problemas.join(', ')}`);
    videos.push(v);
  }
  const chaves = new Set(videos.map((v) => v.chave));
  if (chaves.size !== videos.length) avisos.push(`${videos.length - chaves.size} vídeo(s) repetido(s) no mesmo arquivo`);
  return { videos, avisos, cabecalho: cab };
}

const diaSP = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
const horaSP = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit' })
  .format(new Date(iso)).replaceAll(':', '');

// Copia para exportacoes/videos/<dia do export>/<nome>_<HHMMSS>.csv. Devolve { arquivo (relativo), caminho, exportado_em }.
function guardarVideo(cfg, origem, exportadoEm) {
  const pasta = path.resolve(cfg.pasta_exportacoes || 'exportacoes');
  const jaGuardado = path.resolve(origem).startsWith(path.join(pasta, 'videos') + path.sep);
  const dest = path.join(pasta, 'videos', diaSP(exportadoEm));
  const caminho = jaGuardado ? path.resolve(origem)
    : path.join(dest, `${path.basename(origem, path.extname(origem))}_${horaSP(exportadoEm)}${path.extname(origem)}`);
  if (!jaGuardado) { fs.mkdirSync(dest, { recursive: true }); fs.copyFileSync(origem, caminho); }
  return { arquivo: path.relative(pasta, caminho).replaceAll('\\', '/'), caminho, exportado_em: new Date(exportadoEm).toISOString() };
}

// Apaga o que já houver deste arquivo e carrega de novo: rodar duas vezes não duplica.
async function carregarVideos(cfg, item, videos) {
  const ds = `${cfg.projeto}.${cfg.dataset}`;
  const [job] = await cliente(cfg).createQueryJob({ query: `DELETE FROM \`${ds}.video_desempenho\` WHERE arquivo = @a`, params: { a: item.arquivo } });
  await job.getQueryResults();
  return carregar(cfg, { video_desempenho: videos });
}

const resumo = (videos) => ({
  videos: videos.length,
  gmv: Number(videos.reduce((s, v) => s + (v.gmv_atribuido || 0), 0).toFixed(2)),
  visualizacoes: videos.reduce((s, v) => s + (v.visualizacoes || 0), 0),
  criadores: new Set(videos.map((v) => v.creator_usuario)).size,
});

// Guarda, lê e (se bigquery) carrega um CSV. Usado pelo download e pelo --arquivo.
async function registrarVideo(cfg, origem, exportadoEm, { bigquery }) {
  const item = guardarVideo(cfg, origem, exportadoEm);
  const { videos, avisos } = lerVideos(fs.readFileSync(item.caminho, 'utf8'), item.caminho, { arquivo: item.arquivo, exportado_em: item.exportado_em });
  if (bigquery) await carregarVideos(cfg, item, videos);
  return { item, ...resumo(videos), periodo: periodoDoNomeVideo(item.caminho), avisos };
}

// Registra um CSV (ou todos de uma pasta) baixado à mão.
async function registrarVideosManual(cfg, alvo, { log, bigquery }) {
  const arqs = fs.statSync(alvo).isDirectory()
    ? fs.readdirSync(alvo).filter((f) => /^VideoAnalysis_.*\.csv$/i.test(f)).map((f) => path.join(alvo, f))
    : [alvo];
  if (!arqs.length) throw new Error(`nenhum VideoAnalysis_*.csv em ${path.resolve(alvo)}`);
  for (const a of arqs) {
    const r = await registrarVideo(cfg, a, fs.statSync(a).mtime.toISOString(), { bigquery });
    log(`${r.item.arquivo}: ${r.periodo ? `${r.periodo.periodo_inicio} a ${r.periodo.periodo_fim}` : '?'} · ${r.videos} vídeos de ${r.criadores} criadores · GMV ${r.gmv.toFixed(2)} · ${r.visualizacoes} visualizações${bigquery ? ' · BigQuery' : ''}`);
    r.avisos.forEach((x) => log('  aviso:', x));
  }
}

module.exports = { lerVideos, periodoDoNomeVideo, registrarVideo, registrarVideosManual, carregarVideos, COLUNAS };

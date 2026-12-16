// Partner Center › Relatório personalizado (https://partner.tiktokshop.com/compass/custom-report), dimensão "Shop":
// uma linha por loja com 70 métricas do período (mapeado em 15/12/2026). Arquivo .xlsx
// "CustomReport_Seller service_Shop_<inicio>_<fim>.xlsx" (fim INCLUSIVO), aba "Custom report" (linha 1 = cabeçalho) e
// aba "Metric definition" (nome -> definição). Traz Shop ID e Shop code direto (o export da Análise da loja não traz).
// Conferido em 15/12 com 11/12: GMV, GMV LIVE, GMV vídeo e itens = Análise da loja; "Creator-attributed GMV" = GMV de afiliados.
// Formatos: moeda "R$ 1.234,56"; taxa "1.23%" (-> fração); decimal "4.00"; inteiro.
// O idioma do arquivo segue o da conta (vimos em inglês): colunas lidas pelo nome em inglês; se o cabeçalho vier em
// outro idioma com as mesmas 73 colunas na mesma ordem, lê pela posição e avisa (ver ORDEM).
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const { _t: { moeda } } = require('./macro_lives');
const { carregar, cliente } = require('./bigquery');

// [cabeçalho em inglês, coluna nossa, tipo] na ordem do arquivo. m = moeda, p = taxa (%), d = decimal, i = inteiro, t = texto.
// Repetidas no arquivo (LIVE-attributed GMV e Video-attributed GMV aparecem 2x com o mesmo valor) ficam só na 1ª.
const ORDEM = [
  ['Date', 'periodo', 't'], ['Shop code', 'loja_codigo', 't'], ['Shop ID', 'loja_id', 't'], ['Shop name', 'loja_nome', 't'],
  ['LIVE-attributed SKU orders', 'live_pedidos_sku', 'i'], ['LIVE-attributed items sold', 'live_itens', 'i'], ['LIVE-attributed GMV', 'gmv_live', 'm'],
  ['(LIVE) CTOR (SKU order)', 'live_ctor_sku', 'p'], ['LIVE CTR', 'live_ctr', 'p'], ['LIVE Views', 'live_visualizacoes', 'i'],
  ['(LIVE) Show GPM', 'live_gpm_exibicao', 'm'], ['(LIVE) Avg. viewing duration', 'live_duracao_media', 'd'],
  ['Video-attributed GMV', 'gmv_video', 'm'], ['Video-attributed SKU orders', 'video_pedidos_sku', 'i'],
  ['(Video) Avg. daily customers', 'video_media_clientes_dia', 'd'], ['(Video) CTOR (SKU order)', 'video_ctor_sku', 'p'], ['(Video) GPM', 'video_gpm', 'm'],
  ['(Video) Product Impressions', 'video_impressoes_produto', 'i'], ['(Video) Product Clicks', 'video_cliques_produto', 'i'], ['(Video) CTR', 'video_ctr', 'p'],
  ['Video Views', 'video_visualizacoes', 'i'], ['Video product viewers', 'video_espectadores_produto', 'd'],
  ['Shop tab Items sold', 'vitrine_itens', 'i'], ['Shop tab impressions', 'vitrine_impressoes', 'i'], ['Shop tab average daily customers', 'vitrine_media_clientes_dia', 'd'],
  ['GMV', 'gmv', 'm'], ['Orders', 'pedidos', 'i'], ['Customers', 'clientes', 'd'], ['Items sold', 'itens_vendidos', 'i'], ['AOV', 'ticket_medio', 'm'],
  ['SKU orders', 'pedidos_sku', 'i'], ['LIVE-attributed GMV', null, 'm'], ['Product card-attributed GMV', 'gmv_cartao', 'm'], ['Video-attributed GMV', null, 'm'],
  ['Items canceled and returned', 'itens_cancelados_devolvidos', 'i'], ['GMV (with TikTok co-funding)', 'gmv_com_cofinanciamento', 'm'], ['Refunds', 'reembolsos', 'm'],
  ['Creator LIVE GMV', 'pct_gmv_live_criador', 'p'], ['Seller LIVE-attributed GMV', 'pct_gmv_live_vendedor', 'p'],
  ['Creator video GMV', 'pct_gmv_video_criador', 'p'], ['Seller video-attributed GMV', 'pct_gmv_video_vendedor', 'p'],
  ['Unique product impressions', 'impressoes_unicas_produto', 'd'], ['Product impressions', 'impressoes_produto', 'i'], ['Product clicks', 'cliques_produto', 'i'],
  ['AOV (SKU orders)', 'ticket_medio_sku', 'm'], ['Unique clicks', 'cliques_unicos', 'd'],
  ['(Affiliate) Content GMV', 'afil_gmv_conteudo', 'm'], ['(Affiliate) Samples shipped', 'afil_amostras_enviadas', 'i'],
  ['(Affiliate) Est. shipping costs', 'afil_frete_estimado', 'm'], ['(Affiliate) Total sample content', 'afil_conteudos_amostra', 'i'],
  ['Creator LIVE-attributed GMV', 'gmv_live_criador', 'm'], ['Affiliate video-attributed GMV', 'gmv_video_afiliado', 'm'],
  ['(Affiliate) Open collaboration GMV', 'afil_gmv_colab_aberta', 'm'], ['(Affiliate) Target collaboration GMV', 'afil_gmv_colab_direcionada', 'm'],
  ['Affiliate partner collaboration GMV', 'afil_gmv_colab_parceiro', 'm'], ['Creator-attributed GMV', 'gmv_criadores', 'm'],
  ['Creator-attributed items sold', 'itens_criadores', 'i'], ['(Affiliate) Refunds', 'afil_reembolsos', 'm'], ['(Affiliate) Items refunded', 'afil_itens_reembolsados', 'i'],
  ['(Affiliate) AOV', 'afil_ticket_medio', 'm'], ['(Affiliate) CTOR', 'afil_ctor', 'p'], ['(Affiliate) Videos', 'afil_videos', 'i'], ['(Affiliate) LIVE streams', 'afil_lives', 'i'],
  ['(Affiliate) Avg. daily products in collaborations', 'afil_media_produtos_colab_dia', 'd'],
  ['(Affiliate) Avg. daily LIVE streams with sales', 'afil_media_lives_com_venda_dia', 'd'], ['(Affiliate) Avg. daily videos with sales', 'afil_media_videos_com_venda_dia', 'd'],
  ['(Affiliate) CTR', 'afil_ctr', 'p'], ['Avg. daily creators posted content', 'afil_media_criadores_postaram_dia', 'd'],
  ['Avg. daily creators with sales', 'afil_media_criadores_com_venda_dia', 'd'], ['(Affiliate) Avg. daily products sold', 'afil_media_produtos_vendidos_dia', 'd'],
  ['(Affiliate) Avg. daily customers', 'afil_media_clientes_dia', 'd'], ['Creators in collaborations', 'afil_criadores_em_colab', 'i'],
  ['(Affiliate) Est. commission', 'afil_comissao_estimada', 'm'], ['(Affiliate) Est. flat fee', 'afil_taxa_fixa_estimada', 'm'],
];
const COLUNAS_BQ = ORDEM.filter(([, c]) => c).map(([, c, t]) => [c, t]);

const numero = (v) => { const t = String(v).replace(/,/g, '').trim(); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : undefined; };
const CONVERTE = {
  m: moeda,
  p: (v) => { const t = String(v).replace('%', '').trim(); return /^-?[\d,]+(\.\d+)?$/.test(t) ? Number((Number(t.replace(/,/g, '')) / 100).toFixed(8)) : undefined; },
  d: numero,
  i: (v) => { const x = numero(v); return x === undefined || !Number.isInteger(x) ? undefined : x; },
};

// "CustomReport_Seller service_Shop_2026-12-11_2026-12-11.xlsx" -> { periodo_inicio, periodo_fim } (fim inclusivo)
function periodoDoNomeRelatorio(arquivo) {
  const m = path.basename(arquivo).match(/(\d{4}-\d\d-\d\d)_(\d{4}-\d\d-\d\d)/);
  return m ? { periodo_inicio: m[1], periodo_fim: m[2] } : null;
}

const texto = (c) => {
  const v = c.value;
  if (v == null) return '';
  if (typeof v === 'object' && v.richText) return v.richText.map((r) => r.text).join('');
  if (typeof v === 'object' && 'result' in v) return String(v.result ?? '');
  return String(v);
};

// Devolve { lojas, avisos, cabecalho }.
// Os mesmos cabeçalhos com a tela em português (export de 14/12/2026, conferido em 16/12), na ordem da ORDEM.
const NOMES_PT = [
  "Data", "Código da loja", "ID da loja", "Nome da loja",
  "Pedidos de SKU atribuídos à LIVE", "Itens vendidos atribuídos à LIVE", "GMV atribuído a LIVE", "(LIVE) CTOR (pedido de SKU)",
  "CTR por LIVE", "Visualizações da LIVE", "(LIVE) GPM de exibição", "(LIVE) Duração média de visualização",
  "GMV atribuído a vídeo", "Pedidos de SKU atribuídos a vídeo", "(Vídeo) Média de clientes diários", "(Vídeo) CTOR (pedido de SKU)",
  "(Vídeo) GPM", "(Vídeo) Impressões do produto", "(Vídeo) Cliques no produto", "(Vídeo) CTR",
  "Visualizações do vídeo", "Espectadores dos produtos do vídeo", "Itens vendidos da aba Loja", "Impressões da aba Loja",
  "Média diária de clientes da aba Loja", "GMV", "Pedidos", "Clientes",
  "Itens vendidos", "AOV", "Pedidos de SKU", "GMV atribuído a LIVE",
  "GMV atribuído ao cartão de produto", "GMV atribuído a vídeo", "Itens cancelados e devolvidos", "GMV (com cofinanciamento do TikTok)",
  "Reembolsos", "GMV de LIVE de criador", "GMV atribuído a LIVE do vendedor", "GMV de vídeos de criador",
  "GMV atribuído a vídeos do vendedor", "Impressões únicas do produto", "Impressões do produto", "Cliques no produto",
  "AOV (pedidos de SKU)", "Cliques únicos", "(Afiliados) GMV de conteúdo", "(Afiliados) Amostras enviadas",
  "(Afiliados) Custo de envio estimado", "(Afiliados) Conteúdo total da amostra", "GMV atribuído à LIVE do criador", "GMV atribuído a vídeo de afiliados",
  "(Afiliados) GMV de colaboração aberta", "(Afiliados) GMV de colaboração direcionada", "GMV de colaboração com agência parceira", "GMV atribuído ao criador",
  "Itens vendidos atribuídos ao criador", "(Afiliados) Reembolsos", "(Afiliados) Itens reembolsados", "(Afiliados) AOV",
  "(Afiliados) CTOR", "(Afiliados) Vídeos", "(Afiliados) Transmissões ao vivo", "(Afiliados) Média diária de produtos em colaborações",
  "(Afiliados) Média diária de transmissões ao vivo com vendas", "(Afiliados) Média diária de vídeos com vendas", "(Afiliados) CTR", "Média diária de criadores que publicaram conteúdo",
  "Média diária de criadores com vendas", "(Afiliados) Média diária de produtos vendidos", "(Afiliados) Média de clientes diários", "Criadores em colaborações",
  "(Afiliados) Comissão estimada", "(Afiliados) Taxa fixa estimada",
];
const ORDEM_PT = ORDEM.map((d, i) => [NOMES_PT[i], d[1], d[2]]);

async function lerRelatorio(arquivo, meta = {}) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(arquivo);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('planilha vazia');
  const linhas = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const cel = [];
    for (let i = 1; i <= ws.columnCount; i++) cel.push(texto(row.getCell(i)).trim());
    if (cel.some((c) => c !== '')) linhas.push(cel);
  });
  const [cab, ...resto] = linhas;
  if (!cab) throw new Error('planilha sem cabeçalho');
  const avisos = [];
  // Coluna i -> definição: pelo nome em inglês (a n-ésima ocorrência de um nome repetido vai para a n-ésima da ORDEM).
  let defs;
  const tabela = cab.includes('Shop ID') ? ORDEM : cab.includes('ID da loja') ? ORDEM_PT : null;
  if (tabela) {
    const vistos = {};
    defs = cab.map((nome) => {
      const k = (vistos[nome] = (vistos[nome] || 0) + 1);
      return tabela.filter(([n]) => n === nome)[k - 1] || null;
    });
    const novas = cab.filter((n, i) => n && !defs[i]);
    const faltam = tabela.filter(([n]) => !cab.includes(n)).map(([n]) => n);
    if (novas.length) avisos.push(`colunas novas no export (ficam em "extras"): ${novas.join(', ')}`);
    if (faltam.length) avisos.push(`colunas que sumiram do export: ${faltam.join(', ')}`);
  } else if (cab.length === ORDEM.length) {
    defs = ORDEM;
    avisos.push(`cabeçalho em outro idioma (1ª coluna "${cab[0]}"): lido pela posição; conferir e acrescentar os nomes em relatorio.js`);
  } else {
    throw new Error(`cabeçalho desconhecido (${cab.length} colunas, 1ª "${cab[0]}"): é mesmo o Relatório personalizado por loja?`);
  }
  const periodo = periodoDoNomeRelatorio(arquivo) || {};
  if (!periodo.periodo_inicio) avisos.push(`não achei o período no nome do arquivo ${path.basename(arquivo)}`);
  const lojas = [];
  for (const r of resto) {
    const l = { ...periodo, data: periodo.periodo_inicio === periodo.periodo_fim ? periodo.periodo_inicio : null, ...meta }, extras = {}, problemas = [];
    cab.forEach((nome, i) => {
      const v = r[i] ?? '';
      const def = defs[i];
      if (!def || !def[1]) { if (nome && !def) extras[nome] = v; return; }
      const [, col, tipo] = def;
      if (tipo === 't') { l[col] = v || null; return; }
      if (v === '' || v === '-' || v === '--') { l[col] = null; return; }
      const x = CONVERTE[tipo](v);
      if (x === undefined) { problemas.push(`${nome}="${v}"`); l[col] = null; } else l[col] = x;
    });
    if (!l.loja_id && !l.loja_nome) continue;
    l.extras = extras;
    l.bruto = Object.fromEntries(cab.map((nome, i) => [nome + (cab.indexOf(nome) !== i ? '#2' : ''), r[i] ?? '']));
    if (problemas.length) avisos.push(`loja ${l.loja_nome}: não entendi ${problemas.join(', ')}`);
    lojas.push(l);
  }
  const ids = new Set(lojas.map((l) => l.loja_id));
  if (ids.size !== lojas.length) avisos.push(`${lojas.length - ids.size} loja(s) repetida(s) no mesmo arquivo`);
  return { lojas, avisos, cabecalho: cab };
}

const diaSP = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
const horaSP = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit' })
  .format(new Date(iso)).replaceAll(':', '');

// Copia para exportacoes/relatorio/<dia do export>/CustomReport_Shop_<inicio>_<fim>_<HHMMSS>.xlsx (sem espaço no nome).
function guardarRelatorio(cfg, origem, exportadoEm) {
  const pasta = path.resolve(cfg.pasta_exportacoes || 'exportacoes');
  const jaGuardado = path.resolve(origem).startsWith(path.join(pasta, 'relatorio') + path.sep);
  const dest = path.join(pasta, 'relatorio', diaSP(exportadoEm));
  const p = periodoDoNomeRelatorio(origem);
  const base = p ? `CustomReport_Shop_${p.periodo_inicio}_${p.periodo_fim}` : path.basename(origem, path.extname(origem)).replace(/\s+/g, '_');
  const caminho = jaGuardado ? path.resolve(origem) : path.join(dest, `${base}_${horaSP(exportadoEm)}${path.extname(origem)}`);
  if (!jaGuardado) { fs.mkdirSync(dest, { recursive: true }); fs.copyFileSync(origem, caminho); }
  return { arquivo: path.relative(pasta, caminho).replaceAll('\\', '/'), caminho, exportado_em: new Date(exportadoEm).toISOString() };
}

// Apaga o que já houver deste arquivo e carrega de novo: rodar duas vezes não duplica.
async function carregarRelatorio(cfg, item, lojas) {
  const ds = `${cfg.projeto}.${cfg.dataset}`;
  const [job] = await cliente(cfg).createQueryJob({ query: `DELETE FROM \`${ds}.relatorio_lojas\` WHERE arquivo = @a`, params: { a: item.arquivo } });
  await job.getQueryResults();
  return carregar(cfg, { relatorio_lojas: lojas });
}

const resumo = (lojas) => ({
  lojas: lojas.length,
  gmv: Number(lojas.reduce((s, l) => s + (l.gmv || 0), 0).toFixed(2)),
  pedidos: lojas.reduce((s, l) => s + (l.pedidos || 0), 0),
  itens: lojas.reduce((s, l) => s + (l.itens_vendidos || 0), 0),
  reembolsos: Number(lojas.reduce((s, l) => s + (l.reembolsos || 0), 0).toFixed(2)),
});

async function registrarRelatorio(cfg, origem, exportadoEm, { bigquery }) {
  const item = guardarRelatorio(cfg, origem, exportadoEm);
  const { lojas, avisos } = await lerRelatorio(item.caminho, { arquivo: item.arquivo, exportado_em: item.exportado_em });
  if (bigquery) await carregarRelatorio(cfg, item, lojas);
  return { item, ...resumo(lojas), periodo: periodoDoNomeRelatorio(item.caminho), avisos };
}

async function registrarRelatorioManual(cfg, alvo, { log, bigquery }) {
  const arqs = fs.statSync(alvo).isDirectory()
    ? fs.readdirSync(alvo).filter((f) => /^CustomReport_.*\.xlsx$/i.test(f)).map((f) => path.join(alvo, f))
    : [alvo];
  if (!arqs.length) throw new Error(`nenhum CustomReport_*.xlsx em ${path.resolve(alvo)}`);
  for (const a of arqs) {
    const r = await registrarRelatorio(cfg, a, fs.statSync(a).mtime.toISOString(), { bigquery });
    log(`${r.item.arquivo}: ${r.periodo ? `${r.periodo.periodo_inicio} a ${r.periodo.periodo_fim}` : '?'} · ${r.lojas} lojas · GMV ${r.gmv.toFixed(2)} · ${r.pedidos} pedidos · ${r.itens} itens · reembolsos ${r.reembolsos.toFixed(2)}${bigquery ? ' · BigQuery' : ''}`);
    r.avisos.forEach((x) => log('  aviso:', x));
  }
}

module.exports = { lerRelatorio, periodoDoNomeRelatorio, registrarRelatorio, registrarRelatorioManual, COLUNAS_BQ, ORDEM };

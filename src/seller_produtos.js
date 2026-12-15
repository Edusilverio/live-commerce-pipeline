// Leitor do export "Análise de produtos" do Seller Center (seller-br.tiktok.com › Análise › Análise de produtos › Por
// produto), desde 15/12/2026. Hoje só a Suave Care é acessada assim: a loja não aparece na Análise de produto do Partner
// Center, mas o login da agência abre o Seller Center dela.
// Arquivo product_list_<AAAAMMDD>.xlsx: linha 1 "Data de análise: 13/12/2026~13/12/2026" (fim INCLUSIVO), linha 3 = grupo
// (Tudo | LIVE do vendedor | Vídeo do vendedor | Afiliado | Cartão de produto do vendedor), linha 4 = nome da métrica,
// depois uma linha por produto (inclusive produtos sem venda). 175 colunas em 15/12/2026.
// Coluna no BigQuery = prefixo do grupo + nome curto da métrica. Coluna desconhecida vai para `extras` (com aviso).
// Moeda "R$ 2.100,00"; taxas "7.26%" → fração (0,0726); "--" → nulo.
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const { _t: { moeda } } = require('./macro_lives');
const { carregar, cliente } = require('./bigquery');

const GRUPOS = { 'Tudo': '', 'LIVE do vendedor': 'live_vend_', 'Vídeo do vendedor': 'video_vend_', 'Afiliado': 'afil_', 'Cartão de produto do vendedor': 'cartao_' };
const NOMES = {
  'GMV': 'gmv', 'GMV atribuído': 'gmv_atrib', 'GMV indireto': 'gmv_ind',
  'GMV atribuído a LIVE do vendedor': 'gmv_atrib_live_vend', 'GMV de LIVE do vendedor': 'gmv_live_vend', 'GMV indireto de LIVE do vendedor': 'gmv_ind_live_vend',
  'GMV atribuído a vídeos do vendedor': 'gmv_atrib_video_vend', 'GMV de vídeos do vendedor': 'gmv_video_vend', 'GMV indireto de vídeo do vendedor': 'gmv_ind_video_vend',
  'GMV atribuído ao criador': 'gmv_atrib_criador', 'GMV atribuído à LIVE do criador': 'gmv_atrib_live_criador', 'GMV atribuído a LIVE': 'gmv_atrib_live',
  'GMV de LIVEs de afiliados': 'gmv_live_afil', 'GMV indireto de LIVE do criador': 'gmv_ind_live_criador',
  'GMV atribuído a vídeo de afiliados': 'gmv_atrib_video_afil', 'GMV atribuído a vídeo': 'gmv_atrib_video', 'GMV de vídeos de afiliados': 'gmv_video_afil',
  'GMV indireto de vídeo do criador': 'gmv_ind_video_criador', 'GMV do cartão de produto do vendedor': 'gmv_cartao_vend',
  'Pedidos': 'pedidos', 'Pedidos de SKU': 'pedidos_sku', 'Pedidos atribuídos': 'pedidos_atrib', 'Pedidos de SKU atribuídos': 'pedidos_sku_atrib',
  'Pedidos de SKU indiretos': 'pedidos_sku_ind', 'Itens vendidos': 'itens', 'Itens atribuídos vendidos': 'itens_atrib', 'Itens vendidos indiretamente': 'itens_ind',
  'Clientes estimados': 'clientes', 'AOV (pedidos de SKU)': 'ticket_medio', 'AOV (pedidos de SKU atribuídos)': 'ticket_medio_atrib',
  'Impressões do produto': 'impressoes', 'Cliques no produto': 'cliques', 'CTR': 'ctr', 'Contagem de adições ao carrinho': 'carrinho',
  'Taxa de adição ao carrinho': 'taxa_carrinho', 'CTOR (pedido de SKU)': 'ctor', 'Impressões únicas do produto': 'impressoes_unicas',
  'Cliques únicos': 'cliques_unicos', 'CTR única': 'ctr_unica', 'CTR único': 'ctr_unica', 'Usuários que adicionaram ao carrinho': 'usuarios_carrinho',
  'Usuários ATC': 'usuarios_carrinho', 'Taxa de ATC única': 'taxa_carrinho_unica', 'CTOR única (pedido de SKU)': 'ctor_unica', 'CTOR único (SKU)': 'ctor_unica',
  'GMV com impostos': 'gmv_com_impostos', 'Imposto': 'imposto', 'GMV (com cofinanciamento do TikTok)': 'gmv_cofinanciamento', 'Taxas de envio': 'frete',
  'Reembolsos': 'reembolsos', 'Itens reembolsados': 'itens_reembolsados', 'Clientes com reembolso': 'clientes_reembolso',
  'Impressões do produto na aba Loja': 'loja_impressoes', 'Cliques no produto na aba Loja': 'loja_cliques', 'Cliques únicos no produto na aba Loja': 'loja_cliques_unicos',
  'Estimativa de clientes na aba Loja': 'loja_clientes', 'CTR da aba Loja': 'loja_ctr', 'CTOR da aba Loja (SKU)': 'loja_ctor', 'GMV da aba Loja': 'loja_gmv',
  'Itens vendidos da aba Loja': 'loja_itens', 'Contagem de novas transmissões ao vivo': 'novas_lives', 'Contagem de novos vídeos': 'novos_videos',
  'Média diária de criadores que publicaram conteúdo': 'criadores_media_dia',
};
const SUFIXOS = [[/\s*\(LIVE\)$/, '_live'], [/\s*\(vídeo\)$/i, '_video']];

// Nome do grupo + métrica -> coluna; null se não conhecido.
function coluna(grupo, nome) {
  const prefixo = GRUPOS[grupo];
  if (prefixo === undefined) return null;
  let n = String(nome || '').replace(/\s+/g, ' ').trim(), suf = '';
  for (const [re, s] of SUFIXOS) if (re.test(n)) { n = n.replace(re, ''); suf = s; }
  return NOMES[n] ? prefixo + NOMES[n] + suf : null;
}
const tipo = (c) => (/gmv|ticket|imposto|frete|reembolsos$/.test(c) ? 'NUMERIC' : /ctr|ctor|taxa|media_dia/.test(c) ? 'FLOAT64' : 'INT64');

// Colunas de métricas do arquivo de 15/12/2026, na ordem (para a tabela do BigQuery).
const ORDEM_GRUPOS = {
  'Tudo': ['GMV', 'GMV atribuído a LIVE do vendedor', 'GMV de LIVE do vendedor', 'GMV indireto de LIVE do vendedor', 'GMV atribuído a vídeos do vendedor', 'GMV de vídeos do vendedor', 'GMV indireto de vídeo do vendedor', 'GMV atribuído ao criador', 'GMV atribuído à LIVE do criador', 'GMV de LIVEs de afiliados', 'GMV indireto de LIVE do criador', 'GMV atribuído a vídeo de afiliados', 'GMV de vídeos de afiliados', 'GMV indireto de vídeo do criador', 'GMV do cartão de produto do vendedor', 'Pedidos', 'Pedidos de SKU', 'Itens vendidos', 'Clientes estimados', 'AOV (pedidos de SKU)', 'Impressões do produto', 'Cliques no produto', 'CTR', 'Contagem de adições ao carrinho', 'Taxa de adição ao carrinho', 'CTOR (pedido de SKU)', 'Impressões únicas do produto', 'Cliques únicos', 'CTR única', 'Usuários que adicionaram ao carrinho', 'Taxa de ATC única', 'CTOR única (pedido de SKU)', 'GMV com impostos', 'Imposto', 'GMV (com cofinanciamento do TikTok)', 'Taxas de envio', 'Reembolsos', 'Itens reembolsados', 'Clientes com reembolso', 'Impressões do produto na aba Loja', 'Cliques no produto na aba Loja', 'Cliques únicos no produto na aba Loja', 'Estimativa de clientes na aba Loja', 'CTR da aba Loja', 'CTOR da aba Loja (SKU)', 'GMV da aba Loja', 'Itens vendidos da aba Loja'],
  'LIVE do vendedor': ['GMV atribuído', 'GMV', 'GMV indireto', 'Pedidos atribuídos', 'Pedidos de SKU atribuídos', 'Pedidos de SKU', 'Pedidos de SKU indiretos', 'Itens atribuídos vendidos', 'Itens vendidos', 'Itens vendidos indiretamente', 'Clientes estimados', 'AOV (pedidos de SKU atribuídos)', 'Contagem de novas transmissões ao vivo', 'Impressões do produto', 'Cliques no produto', 'CTR', 'Contagem de adições ao carrinho', 'Taxa de adição ao carrinho', 'CTOR (pedido de SKU)', 'Impressões únicas do produto', 'Cliques únicos', 'CTR única', 'Usuários que adicionaram ao carrinho', 'Taxa de ATC única', 'CTOR única (pedido de SKU)'],
  'Vídeo do vendedor': ['GMV atribuído', 'GMV', 'GMV indireto', 'Pedidos atribuídos', 'Pedidos de SKU atribuídos', 'Pedidos de SKU', 'Pedidos de SKU indiretos', 'Itens atribuídos vendidos', 'Itens vendidos', 'Itens vendidos indiretamente', 'Clientes estimados', 'AOV (pedidos de SKU atribuídos)', 'Contagem de novos vídeos', 'Impressões do produto', 'Cliques no produto', 'CTR', 'Contagem de adições ao carrinho', 'Taxa de adição ao carrinho', 'CTOR (pedido de SKU)', 'Impressões únicas do produto', 'Cliques únicos', 'CTR única', 'Usuários que adicionaram ao carrinho', 'Taxa de ATC única', 'CTOR única (pedido de SKU)'],
  'Afiliado': ['GMV atribuído', 'GMV atribuído a LIVE', 'GMV de LIVEs de afiliados', 'GMV indireto de LIVE do criador', 'GMV atribuído a vídeo', 'GMV de vídeos de afiliados', 'GMV indireto de vídeo do criador', 'Pedidos atribuídos', 'Pedidos de SKU atribuídos', 'Itens atribuídos vendidos', 'Clientes estimados', 'AOV (pedidos de SKU atribuídos)', 'Média diária de criadores que publicaram conteúdo', 'Contagem de novas transmissões ao vivo', 'Contagem de novos vídeos', 'Impressões do produto', 'Cliques no produto', 'CTR', 'Contagem de adições ao carrinho', 'Taxa de adição ao carrinho', 'CTOR (pedido de SKU)', 'Impressões únicas do produto', 'Cliques únicos', 'CTR única', 'Usuários que adicionaram ao carrinho', 'Taxa de ATC única', 'CTOR única (pedido de SKU)',
    ...['LIVE', 'vídeo'].flatMap((s) => ['Impressões do produto', 'Cliques no produto', 'CTR', 'Contagem de adições ao carrinho', 'Taxa de adição ao carrinho', 'CTOR (pedido de SKU)', 'Impressões únicas do produto', 'Cliques únicos', 'CTR único', 'Usuários ATC', 'Taxa de ATC única', 'CTOR único (SKU)'].map((n) => `${n} (${s})`))],
  'Cartão de produto do vendedor': ['GMV atribuído', 'GMV', 'GMV indireto', 'Pedidos atribuídos', 'Pedidos de SKU atribuídos', 'Pedidos de SKU', 'Pedidos de SKU indiretos', 'Itens atribuídos vendidos', 'Itens vendidos', 'Itens vendidos indiretamente', 'Clientes estimados', 'AOV (pedidos de SKU atribuídos)', 'Impressões do produto', 'Cliques no produto', 'CTR', 'Contagem de adições ao carrinho', 'Taxa de adição ao carrinho', 'CTOR (pedido de SKU)', 'Impressões únicas do produto', 'Cliques únicos', 'CTR única', 'Usuários que adicionaram ao carrinho', 'Taxa de ATC única', 'CTOR única (pedido de SKU)'],
};
const METRICAS = Object.entries(ORDEM_GRUPOS).flatMap(([g, ns]) => ns.map((n) => coluna(g, n)));
const BASE = ['data', 'periodo_inicio', 'periodo_fim', 'loja_id', 'loja_nome', 'produto_id', 'produto_nome', 'faixa_gmv'];
const COLUNAS_BQ = [...BASE, ...METRICAS, 'extras', 'arquivo', 'exportado_em'];
// DDL da tabela (sql/tabelas.sql usa a mesma lista; conferido pelo teste em `node src/seller_produtos.js --ddl`).
const DDL_METRICAS = METRICAS.map((c) => `${c} ${tipo(c)}`).join(', ');

const textoCel = (v) => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') { if (v.richText) return v.richText.map((t) => t.text).join(''); if (v.text) return String(v.text); if (v.result !== undefined) return String(v.result); }
  return String(v);
};
function valor(c, bruto) {
  const s = textoCel(bruto).trim();
  if (!s || s === '--' || s === '-') return null;
  const t = tipo(c);
  if (t === 'NUMERIC') { const n = moeda(s); return n === null || n === undefined ? null : Number(n); }
  if (/%$/.test(s)) { const n = Number(s.replace('%', '').replace(',', '.')); return Number.isFinite(n) ? Math.round(n * 1e6) / 1e8 : null; }
  const n = Number(s.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
  return Number.isFinite(n) ? (t === 'INT64' ? Math.round(n) : n) : null;
}

// "Data de análise: 13/12/2026~13/12/2026" -> { periodo_inicio, periodo_fim }
function periodoDoCabecalho(texto) {
  const m = /(\d\d)\/(\d\d)\/(\d{4})\s*~\s*(\d\d)\/(\d\d)\/(\d{4})/.exec(String(texto || ''));
  return m ? { periodo_inicio: `${m[3]}-${m[2]}-${m[1]}`, periodo_fim: `${m[6]}-${m[5]}-${m[4]}` } : null;
}

async function lerSellerProdutos(arquivo, meta = {}) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(arquivo);
  const s = wb.worksheets[0];
  const p = periodoDoCabecalho(textoCel(s.getRow(1).getCell(1).value));
  if (!p) throw new Error(`não achei o período na 1ª linha de ${path.basename(arquivo)}`);
  const grupos = s.getRow(3).values, nomes = s.getRow(4).values;
  const avisos = [];
  const cols = [];
  let grupo = '';
  for (let i = 1; i < nomes.length; i++) {
    if (textoCel(grupos[i])) grupo = textoCel(grupos[i]).trim();
    const nome = textoCel(nomes[i]).trim();
    if (i <= 3) { cols.push({ i, c: ['produto_nome', 'produto_id', 'faixa_gmv'][i - 1] }); continue; }
    const c = coluna(grupo, nome);
    if (!c) avisos.push(`coluna desconhecida: [${grupo}] ${nome} (vai para extras)`);
    cols.push({ i, c, chave: `${grupo}|${nome}` });
  }
  if (cols[1].c !== 'produto_id' || textoCel(nomes[2]).trim() !== 'ID de produto') throw new Error(`cabeçalho inesperado em ${path.basename(arquivo)} (2ª coluna "${textoCel(nomes[2])}")`);
  const vistas = new Set(cols.map((x) => x.c).filter(Boolean));
  const faltam = METRICAS.filter((c) => !vistas.has(c));
  if (faltam.length) avisos.push(`${faltam.length} coluna(s) esperada(s) não vieram: ${faltam.slice(0, 8).join(', ')}`);
  const produtos = [];
  for (let r = 5; r <= s.rowCount; r++) {
    const row = s.getRow(r);
    const id = textoCel(row.getCell(2).value).trim();
    if (!/^\d{6,}$/.test(id)) continue;
    const o = { data: p.periodo_inicio === p.periodo_fim ? p.periodo_inicio : null, ...p, loja_id: meta.loja_id || null, loja_nome: meta.loja_nome || null };
    const extras = {};
    for (const x of cols) {
      const v = row.getCell(x.i).value;
      if (x.i <= 3) { o[x.c] = textoCel(v).trim() || null; continue; }
      if (x.c) o[x.c] = valor(x.c, v); else extras[x.chave] = textoCel(v);
    }
    o.extras = Object.keys(extras).length ? JSON.stringify(extras) : null;
    o.arquivo = meta.arquivo || path.basename(arquivo);
    o.exportado_em = meta.exportado_em || null;
    produtos.push(o);
  }
  return { produtos, periodo: p, avisos };
}

const resumo = (ps) => ({
  produtos: ps.length, com_venda: ps.filter((x) => (x.gmv || 0) > 0).length,
  gmv: ps.reduce((a, x) => a + (x.gmv || 0), 0), itens: ps.reduce((a, x) => a + (x.itens || 0), 0),
});

const diaSP = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
const horaSP = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(iso)).replaceAll(':', '');
const slug = (s) => String(s || 'loja').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');

// Guarda em exportacoes/seller/<dia do export>/<Loja>_produtos_<ini>_<fim>_<HHMMSS>.xlsx
function guardar(cfg, origem, exportadoEm, periodo, loja) {
  const pasta = path.resolve(cfg.pasta_exportacoes || 'exportacoes');
  const dest = path.join(pasta, 'seller', diaSP(exportadoEm));
  const caminho = path.join(dest, `${slug(loja)}_produtos_${periodo.periodo_inicio}_${periodo.periodo_fim}_${horaSP(exportadoEm)}.xlsx`);
  fs.mkdirSync(dest, { recursive: true });
  fs.copyFileSync(origem, caminho);
  return { arquivo: path.relative(pasta, caminho).replaceAll('\\', '/'), caminho, exportado_em: new Date(exportadoEm).toISOString() };
}

async function registrarSellerProdutos(cfg, origem, exportadoEm, { bigquery, loja_id, loja_nome }) {
  const { periodo } = await lerSellerProdutos(origem);
  const item = guardar(cfg, origem, exportadoEm, periodo, loja_nome);
  const { produtos, avisos } = await lerSellerProdutos(item.caminho, { arquivo: item.arquivo, exportado_em: item.exportado_em, loja_id, loja_nome });
  if (bigquery) {
    const ds = `${cfg.projeto}.${cfg.dataset}`;
    const [job] = await cliente(cfg).createQueryJob({ query: `DELETE FROM \`${ds}.seller_produtos\` WHERE arquivo = @a`, params: { a: item.arquivo } });
    await job.getQueryResults();
    await carregar(cfg, { seller_produtos: produtos });
  }
  return { item, periodo, avisos, ...resumo(produtos) };
}

module.exports = { lerSellerProdutos, registrarSellerProdutos, periodoDoCabecalho, COLUNAS_BQ, METRICAS, DDL_METRICAS, coluna };

if (require.main === module && process.argv[2] === '--ddl') console.log(DDL_METRICAS);

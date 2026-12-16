// Export do Partner Center › Análise da loja › Seus vendedores › "Exportar" -> linhas (uma por loja).
// Arquivo .xlsx "ShopList_<inicio>_<fim>.xlsx", aba "Shop List", linha 1 = cabeçalho, uma linha por loja,
// valores somados no período escolhido. A data <fim> do nome é EXCLUSIVA: a tela 10/11–07/12 gera
// ShopList_2026-11-10_2026-12-08. O export não traz o ID da loja (só o nome); o ID vem da tela.
// Colunas lidas pelo nome do cabeçalho; coluna nova vai para `extras` e gera aviso.
const ExcelJS = require('exceljs');
const path = require('path');
const { _t: { moeda, inteiro } } = require('./macro_lives');
const { traduzirCabecalho } = require('./idioma');

// Cabeçalho do TikTok -> [coluna nossa, tipo]
const COLUNAS = {
  'Nome da loja': ['loja_nome', 'texto'],
  'GMV': ['gmv', 'moeda'],
  'Itens vendidos': ['itens_vendidos', 'inteiro'],
  'GMV atribuído a LIVE': ['gmv_live', 'moeda'],
  'GMV atribuído a vídeo': ['gmv_video', 'moeda'],
  'GMV atribuído ao cartão de produto': ['gmv_cartao', 'moeda'],
  'GMV de afiliados': ['gmv_afiliados', 'moeda'],
  'Média de clientes': ['media_clientes', 'inteiro'],
  'Reembolsos': ['reembolsos', 'moeda'],
  'Impressões': ['impressoes', 'inteiro'],
  'Média de visitantes': ['media_visitantes', 'inteiro'],
  'Taxa de conversão média': ['taxa_conversao', 'percentual'],
};

// "1.65" (= 1,65%) -> 0.0165, como as outras taxas do projeto (fração).
const percentual = (v) => {
  const t = String(v).replace('%', '').trim();
  return /^-?\d+(\.\d+)?$/.test(t) ? Number((Number(t) / 100).toFixed(8)) : undefined;
};
const CONVERTE = { moeda, inteiro, percentual };

// "ShopList_2026-11-10_2026-12-08.xlsx" -> { periodo_inicio: '2026-11-10', periodo_fim: '2026-12-07' } (fim inclusivo)
function periodoDoNome(arquivo) {
  const m = path.basename(arquivo).match(/(\d{4}-\d\d-\d\d)_(\d{4}-\d\d-\d\d)/);
  if (!m) return null;
  const fim = new Date(m[2] + 'T00:00:00Z');
  fim.setUTCDate(fim.getUTCDate() - 1);
  return { periodo_inicio: m[1], periodo_fim: fim.toISOString().slice(0, 10) };
}

const texto = (c) => {
  const v = c.value;
  if (v == null) return '';
  if (typeof v === 'object' && v.richText) return v.richText.map((r) => r.text).join('');
  if (typeof v === 'object' && 'result' in v) return String(v.result ?? '');
  return String(v);
};

// Devolve { lojas, avisos, cabecalho }. `meta` vai em toda linha (arquivo, exportado_em...).
async function lerShopList(arquivo, meta = {}) {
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
  const avisosIdioma = [];
  const [cabLido, ...resto] = linhas;
  const cab = cabLido && traduzirCabecalho(cabLido, 'shop', avisosIdioma);
  if (!cab || !cab.includes('Nome da loja')) throw new Error('o arquivo não tem a coluna "Nome da loja": é mesmo o export de Análise da loja?');

  const avisos = [...avisosIdioma];
  const faltam = Object.keys(COLUNAS).filter((c) => !cab.includes(c));
  const novas = cab.filter((c) => c && !COLUNAS[c]);
  if (faltam.length) avisos.push(`colunas que sumiram do export: ${faltam.join(', ')}`);
  if (novas.length) avisos.push(`colunas novas no export (ficam em "extras"): ${novas.join(', ')}`);

  const periodo = periodoDoNome(arquivo) || {};
  if (!periodo.periodo_inicio) avisos.push(`não achei o período no nome do arquivo ${path.basename(arquivo)}`);
  const lojas = [];
  for (const r of resto) {
    const l = { ...periodo, data: periodo.periodo_inicio || null, loja_id: null, ...meta }, extras = {}, problemas = [];
    cab.forEach((nome, i) => {
      const v = r[i] ?? '';
      const def = COLUNAS[nome];
      if (!def) { if (nome) extras[nome] = v; return; }
      const [col, tipo] = def;
      if (tipo === 'texto') { l[col] = v || null; return; }
      if (v === '' || v === '-' || v === '--') { l[col] = null; return; }
      const x = CONVERTE[tipo](v);
      if (x === undefined) { problemas.push(`${nome}="${v}"`); l[col] = null; } else l[col] = x;
    });
    if (!l.loja_nome) continue;
    l.extras = extras;
    l.bruto = Object.fromEntries(cab.map((nome, i) => [nome, r[i] ?? '']));
    if (problemas.length) avisos.push(`loja ${l.loja_nome}: não entendi ${problemas.join(', ')}`);
    lojas.push(l);
  }
  const nomes = new Set(lojas.map((l) => l.loja_nome));
  if (nomes.size !== lojas.length) avisos.push(`${lojas.length - nomes.size} loja(s) com nome repetido no mesmo arquivo`);
  return { lojas, avisos, cabecalho: cab };
}

module.exports = { lerShopList, periodoDoNome, COLUNAS, _t: { percentual } };

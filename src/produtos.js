// Análise de produto (Partner Center › Análise de produto › "Exportar todos os dados de produtos dos criadores").
// CSV "ProductAnalysis_All_Creators_<AAAAMMDD>_<AAAAMMDD>.csv" (data final INCLUSIVA), linha 1 = cabeçalho,
// linha 2 = descrição das métricas, depois uma linha por CRIADOR × PRODUTO com as métricas DO PERÍODO
// (conferido em 12/12: ~1.800 linhas por dia, inclusive produtos só com visualizações). 37 colunas: GMV
// atribuído (total/LIVE/vídeo/cartão), GMV direto (total/LIVE/vídeo/cartão/reembolso), pedidos, itens, cliques,
// visualizações, CTR e CTOR (já em fração), categorias de nível 1 e 2. O ID do produto vem com um TAB na frente.
// O cabeçalho repete "Pedidos de cartões de produtos" (a 1ª é atribuída, a 2ª é pedido de SKU direto) e uma
// coluna vem com espaços em volta: os nomes são aparados e a 2ª ocorrência vira "<nome>#2".
const fs = require('fs');
const path = require('path');
const { lerCsv, _t: { moeda, inteiro } } = require('./macro_lives');
const { carregar, cliente } = require('./bigquery');
const { traduzirCabecalho } = require('./idioma');

const COLUNAS = {
  'Nome do criador': ['creator_usuario', 'texto'],
  'Apelido do criador': ['creator_nome', 'texto'],
  'ID do produto': ['produto_id', 'texto'],
  'Informações do produto': ['produto_nome', 'texto'],
  'Nome da loja': ['loja_nome', 'texto'],
  'Categoria de nível 1': ['categoria_1', 'texto'],
  'Categoria de nível 2': ['categoria_2', 'texto'],
  'GMV atribuído': ['gmv_atribuido', 'moeda'],
  'GMV atribuído a LIVE': ['gmv_atribuido_live', 'moeda'],
  'GMV atribuído a vídeo': ['gmv_atribuido_video', 'moeda'],
  'GMV atribuído ao cartão de produto': ['gmv_atribuido_cartao', 'moeda'],
  'Valor Bruto da Mercadoria (GMV) direto': ['gmv_direto', 'moeda'],
  'Valor Bruto da Mercadoria (GMV) direto da LIVE': ['gmv_direto_live', 'moeda'],
  'Valor Bruto da Mercadoria (GMV) direto de vídeo': ['gmv_direto_video', 'moeda'],
  'Valor Bruto da Mercadoria (GMV) direto do cartão de produto': ['gmv_direto_cartao', 'moeda'],
  'Valor Bruto da Mercadoria (GMV) de reembolso direto': ['gmv_reembolso_direto', 'moeda'],
  'Pedidos atribuídos': ['pedidos_atribuidos', 'inteiro'],
  'Pedidos atribuídos à LIVE': ['pedidos_atribuidos_live', 'inteiro'],
  'Pedidos atribuídos a vídeos': ['pedidos_atribuidos_video', 'inteiro'],
  'Pedidos de cartões de produtos': ['pedidos_atribuidos_cartao', 'inteiro'],
  'Pedidos de SKU de criadores': ['pedidos_sku_criador', 'inteiro'],
  'Pedidos da LIVE': ['pedidos_sku_live', 'inteiro'],
  'Pedidos do vídeo': ['pedidos_sku_video', 'inteiro'],
  'Pedidos de cartões de produtos#2': ['pedidos_sku_cartao', 'inteiro'],
  'Itens atribuídos vendidos': ['itens_atribuidos', 'inteiro'],
  'Itens vendidos atribuídos à LIVE': ['itens_atribuidos_live', 'inteiro'],
  'Itens vendidos atribuídos ao vídeo': ['itens_atribuidos_video', 'inteiro'],
  'Itens vendidos atribuídos ao cartão do produto': ['itens_atribuidos_cartao', 'inteiro'],
  'Itens vendidos de criadores': ['itens_criador', 'inteiro'],
  'Itens de LIVE de criadores vendidos': ['itens_criador_live', 'inteiro'],
  'itens vendidos por vídeo de criador': ['itens_criador_video', 'inteiro'],
  'Cartão de produtos vendidos': ['itens_cartao', 'inteiro'],
  'Itens reembolsados': ['itens_reembolsados', 'inteiro'],
  'Visualizações': ['visualizacoes', 'inteiro'],
  'Cliques no produto': ['cliques', 'inteiro'],
  'CTOR (pedido de SKU)': ['ctor', 'fracao'],
  'Taxa de Cliques (CTR)': ['ctr', 'fracao'],
};
const fracao = (v) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : undefined; };
const CONVERTE = { moeda, inteiro, fracao };
const vazio = (v) => v === '' || v === '-' || v === '--';

// Nomes aparados; nome repetido ganha "#2", "#3"...
function nomesCabecalho(cab) {
  const vistos = {};
  return cab.map((c) => {
    const n = String(c || '').replace(/\s+/g, ' ').trim(); // há espaço não separável no meio de um nome
    vistos[n] = (vistos[n] || 0) + 1;
    return vistos[n] > 1 ? `${n}#${vistos[n]}` : n;
  });
}

// "ProductAnalysis_All_Creators_20261209_20261209.csv" -> { periodo_inicio: '2026-12-09', periodo_fim: '2026-12-09' }
function periodoDoNomeProduto(arquivo) {
  const m = path.basename(arquivo).match(/_(\d{4})(\d\d)(\d\d)_(\d{4})(\d\d)(\d\d)/);
  return m ? { periodo_inicio: `${m[1]}-${m[2]}-${m[3]}`, periodo_fim: `${m[4]}-${m[5]}-${m[6]}` } : null;
}

// Devolve { produtos, avisos, cabecalho }. `meta` vai em toda linha (arquivo, exportado_em).
function lerProdutos(txt, arquivo, meta = {}) {
  const avisosIdioma = [];
  const [cabLido, , ...resto] = lerCsv(txt.replace(/^﻿/, ''));
  const cabOriginal = cabLido && traduzirCabecalho(cabLido, 'produtos', avisosIdioma);
  if (!cabOriginal || !cabOriginal.some((c) => String(c).trim() === 'ID do produto') || !cabOriginal.some((c) => String(c).trim() === 'Nome do criador')) {
    throw new Error('o arquivo não tem as colunas "Nome do criador" e "ID do produto": é mesmo o export de Análise de produto?');
  }
  const cab = nomesCabecalho(cabOriginal);
  const avisos = [...avisosIdioma];
  const faltam = Object.keys(COLUNAS).filter((c) => !cab.includes(c));
  const novas = cab.filter((c) => c && !COLUNAS[c]);
  if (faltam.length) avisos.push(`colunas que sumiram do export: ${faltam.join(', ')}`);
  if (novas.length) avisos.push(`colunas novas no export (ficam em "extras"): ${novas.join(', ')}`);
  const periodo = periodoDoNomeProduto(arquivo) || {};
  if (!periodo.periodo_inicio) avisos.push(`não achei o período no nome do arquivo ${path.basename(arquivo)}`);

  const produtos = [];
  for (const r of resto) {
    const p = { ...periodo, data: periodo.periodo_inicio || null, ...meta }, extras = {}, problemas = [];
    cab.forEach((nome, i) => {
      const x = (r[i] ?? '').replace(/^\t/, '').trim(); // o TikTok põe um TAB antes do ID do produto
      const def = COLUNAS[nome];
      if (!def) { if (nome) extras[nome] = x; return; }
      const [col, tipo] = def;
      if (vazio(x)) { p[col] = null; return; }
      if (tipo === 'texto') { p[col] = x; return; }
      const c = CONVERTE[tipo](x);
      if (c === undefined) { problemas.push(`${nome}="${x}"`); p[col] = null; } else p[col] = c;
    });
    if (!p.creator_usuario && !p.produto_id) continue;
    p.chave = `${p.creator_usuario || ''}|${p.produto_id || ''}`;
    p.extras = extras;
    p.bruto = Object.fromEntries(cab.map((nome, i) => [nome, r[i] ?? '']));
    if (problemas.length) avisos.push(`produto ${p.chave}: não entendi ${problemas.join(', ')}`);
    produtos.push(p);
  }
  const chaves = new Set(produtos.map((p) => p.chave));
  if (chaves.size !== produtos.length) avisos.push(`${produtos.length - chaves.size} par(es) criador × produto repetido(s) no mesmo arquivo`);
  return { produtos, avisos, cabecalho: cab };
}

const diaSP = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
const horaSP = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit' })
  .format(new Date(iso)).replaceAll(':', '');

// Copia para exportacoes/produtos/<dia do export>/<nome>_<HHMMSS>.csv. Devolve { arquivo (relativo), caminho, exportado_em }.
function guardarProduto(cfg, origem, exportadoEm) {
  const pasta = path.resolve(cfg.pasta_exportacoes || 'exportacoes');
  const jaGuardado = path.resolve(origem).startsWith(path.join(pasta, 'produtos') + path.sep);
  const dest = path.join(pasta, 'produtos', diaSP(exportadoEm));
  const caminho = jaGuardado ? path.resolve(origem)
    : path.join(dest, `${path.basename(origem, path.extname(origem))}_${horaSP(exportadoEm)}${path.extname(origem)}`);
  if (!jaGuardado) { fs.mkdirSync(dest, { recursive: true }); fs.copyFileSync(origem, caminho); }
  return { arquivo: path.relative(pasta, caminho).replaceAll('\\', '/'), caminho, exportado_em: new Date(exportadoEm).toISOString() };
}

// Apaga o que já houver deste arquivo e carrega de novo: rodar duas vezes não duplica.
async function carregarProdutos(cfg, item, produtos) {
  const ds = `${cfg.projeto}.${cfg.dataset}`;
  const [job] = await cliente(cfg).createQueryJob({ query: `DELETE FROM \`${ds}.produto_desempenho\` WHERE arquivo = @a`, params: { a: item.arquivo } });
  await job.getQueryResults();
  return carregar(cfg, { produto_desempenho: produtos });
}

const resumo = (produtos) => ({
  linhas: produtos.length,
  produtos: new Set(produtos.map((p) => p.produto_id)).size,
  criadores: new Set(produtos.map((p) => p.creator_usuario)).size,
  com_venda: produtos.filter((p) => (p.gmv_atribuido || 0) > 0).length,
  gmv: Number(produtos.reduce((s, p) => s + (p.gmv_atribuido || 0), 0).toFixed(2)),
  itens: produtos.reduce((s, p) => s + (p.itens_atribuidos || 0), 0),
});

// Guarda, lê e (se bigquery) carrega um CSV. Usado pelo download e pelo --arquivo.
async function registrarProduto(cfg, origem, exportadoEm, { bigquery }) {
  const item = guardarProduto(cfg, origem, exportadoEm);
  const { produtos, avisos } = lerProdutos(fs.readFileSync(item.caminho, 'utf8'), item.caminho, { arquivo: item.arquivo, exportado_em: item.exportado_em });
  if (bigquery) await carregarProdutos(cfg, item, produtos);
  return { item, ...resumo(produtos), periodo: periodoDoNomeProduto(item.caminho), avisos };
}

// Registra um CSV (ou todos de uma pasta) baixado à mão.
async function registrarProdutosManual(cfg, alvo, { log, bigquery }) {
  const arqs = fs.statSync(alvo).isDirectory()
    ? fs.readdirSync(alvo).filter((f) => /ProductAnalysis_.*\.csv$/i.test(f)).map((f) => path.join(alvo, f))
    : [alvo];
  if (!arqs.length) throw new Error(`nenhum ProductAnalysis_*.csv em ${path.resolve(alvo)}`);
  for (const a of arqs) {
    const r = await registrarProduto(cfg, a, fs.statSync(a).mtime.toISOString(), { bigquery });
    log(`${r.item.arquivo}: ${r.periodo ? `${r.periodo.periodo_inicio} a ${r.periodo.periodo_fim}` : '?'} · ${r.linhas} linhas (${r.com_venda} com venda) de ${r.criadores} criadores · GMV ${r.gmv.toFixed(2)} · ${r.itens} itens${bigquery ? ' · BigQuery' : ''}`);
    r.avisos.forEach((x) => log('  aviso:', x));
  }
}

module.exports = { lerProdutos, periodoDoNomeProduto, registrarProduto, registrarProdutosManual, carregarProdutos, COLUNAS };

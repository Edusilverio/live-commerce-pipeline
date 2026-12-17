// Lê o export real mais recente de cada tela (o que estiver em exportacoes/ nesta máquina) e confere que o leitor entende
// tudo: nenhuma coluna sumida, nenhum valor que não entendemos, linhas > 0. Sem arquivo, o teste é pulado (os exports
// nunca vão para o Git). Pega mudança de formato do TikTok antes que ela chegue ao BigQuery.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { lerMacroLives } = require('../src/macro_lives');
const { lerVideos } = require('../src/videos');
const { lerProdutos } = require('../src/produtos');
const { lerShopList } = require('../src/shop_lojas');
const { lerRelatorio } = require('../src/relatorio');
const { lerSellerProdutos } = require('../src/seller_produtos');

const RAIZ = path.join(__dirname, '..', 'exportacoes');
function maisRecente(pasta, padrao) {
  const achados = [];
  const andar = (d) => {
    if (!fs.existsSync(d)) return;
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) andar(p); else if (padrao.test(f.name)) achados.push(p);
    }
  };
  andar(pasta);
  return achados.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || null;
}
// Avisos aceitáveis (o leitor já resolve): export de lives em UTC (corrigido pelo room_id) e cabeçalho em inglês (traduzido).
const graves = (avisos) => avisos.filter((a) => !/corrigido pelo room_id|cabeçalho em inglês: traduzido/.test(a));

const CASOS = [
  ['Análise de LIVE (macro)', RAIZ, /^Agencia_LiveAnalysis_.*\.csv$/, async (a) => { const r = lerMacroLives(fs.readFileSync(a, 'utf8')); return { n: r.lives.length, avisos: r.avisos }; }],
  ['Análise de vídeo', path.join(RAIZ, 'videos'), /^VideoAnalysis_.*\.csv$/, async (a) => { const r = lerVideos(fs.readFileSync(a, 'utf8'), a); return { n: r.videos.length, avisos: r.avisos }; }],
  ['Análise de produto', path.join(RAIZ, 'produtos'), /^ProductAnalysis_.*\.csv$/, async (a) => { const r = lerProdutos(fs.readFileSync(a, 'utf8'), a); return { n: r.produtos.length, avisos: r.avisos }; }],
  ['Análise da loja', path.join(RAIZ, 'shop'), /^ShopList_.*\.xlsx$/, async (a) => { const r = await lerShopList(a); return { n: r.lojas.length, avisos: r.avisos }; }],
  ['Relatório personalizado (loja)', path.join(RAIZ, 'relatorio'), /^CustomReport_.*\.xlsx$/, async (a) => { const r = await lerRelatorio(a); return { n: r.lojas.length, avisos: r.avisos }; }],
  ['Seller Center (Suave Care)', path.join(RAIZ, 'seller'), /\.xlsx$/, async (a) => { const r = await lerSellerProdutos(a); return { n: r.produtos.length, avisos: r.avisos }; }],
];

for (const [nome, pasta, padrao, ler] of CASOS) {
  const arq = maisRecente(pasta, padrao);
  test(`arquivo real: ${nome}`, { skip: arq ? false : 'nenhum export nesta máquina' }, async (t) => {
    const { n, avisos } = await ler(arq);
    t.diagnostic(`${path.relative(RAIZ, arq)}: ${n} linha(s)`);
    assert.ok(n > 0, 'o arquivo não trouxe nenhuma linha');
    assert.deepStrictEqual(graves(avisos), []);
  });
}

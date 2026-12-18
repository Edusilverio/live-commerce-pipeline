// Demonstração sem TikTok e sem BigQuery: lê os exports de exemplo (fictícios), monta a base acumulada de lives
// e mostra o que iria para cada tabela. Uso: npm run demo
const fs = require('fs');
const path = require('path');
const { lerMacroLives } = require('../src/macro_lives');
const { consolidar } = require('../src/base_macro');
const { lerVideos } = require('../src/videos');
const { lerProdutos } = require('../src/produtos');
const { lerShopList } = require('../src/shop_lojas');

const PASTA = path.join(__dirname, '..', 'exemplos');
const arq = (padrao) => path.join(PASTA, fs.readdirSync(PASTA).find((f) => padrao.test(f)));
const reais = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const soma = (linhas, campo) => linhas.reduce((s, l) => s + (l[campo] || 0), 0);

(async () => {
  const macro = lerMacroLives(fs.readFileSync(arq(/LiveAnalysis/), 'utf8'));
  const base = new Map();
  consolidar(base, macro.lives, { arquivo: 'exemplo', exportado_em: '2026-12-18T09:00:00Z', export_data: '2026-12-18' });
  const porCriador = {};
  for (const l of base.values()) porCriador[l.creator_usuario] = (porCriador[l.creator_usuario] || 0) + l.gmv_atribuido;
  console.log(`Análise de LIVE: ${base.size} lives na base acumulada, GMV atribuído ${reais(soma([...base.values()], 'gmv_atribuido'))}`);
  for (const [c, g] of Object.entries(porCriador).sort((a, b) => b[1] - a[1])) console.log(`  @${c.padEnd(20)} ${reais(g)}`);

  const v = arq(/VideoAnalysis/), videos = lerVideos(fs.readFileSync(v, 'utf8'), v).videos;
  console.log(`Análise de vídeo: ${videos.length} vídeos no dia ${videos[0].data}, GMV ${reais(soma(videos, 'gmv_atribuido'))}`);
  const p = arq(/ProductAnalysis/), produtos = lerProdutos(fs.readFileSync(p, 'utf8'), p).produtos;
  console.log(`Análise de produto: ${produtos.length} linhas criador × produto, GMV ${reais(soma(produtos, 'gmv_atribuido'))}`);
  const { lojas } = await lerShopList(arq(/ShopList/));
  console.log(`Análise da loja: ${lojas.length} lojas, GMV ${reais(soma(lojas, 'gmv'))}, GMV real (sem afiliados) ${reais(soma(lojas, 'gmv') - soma(lojas, 'gmv_afiliados'))}`);
})();

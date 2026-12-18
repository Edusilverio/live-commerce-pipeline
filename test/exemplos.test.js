// Lê os arquivos de exemplo (dados fictícios, no formato exato dos exports do TikTok Shop) e confere que cada leitor
// entende tudo: nenhuma coluna sumida, nenhum valor que não entendemos e os números batem com o arquivo.
// Na operação real, o mesmo teste roda sobre o export mais recente de cada tela e pega mudança de formato do TikTok
// antes que ela chegue ao BigQuery.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { lerMacroLives } = require('../src/macro_lives');
const { lerVideos } = require('../src/videos');
const { lerProdutos } = require('../src/produtos');
const { lerShopList } = require('../src/shop_lojas');

const PASTA = path.join(__dirname, '..', 'exemplos');
const arq = (padrao) => path.join(PASTA, fs.readdirSync(PASTA).find((f) => padrao.test(f)));

test('exemplo: Análise de LIVE', () => {
  const { lives, avisos } = lerMacroLives(fs.readFileSync(arq(/LiveAnalysis/), 'utf8'));
  assert.deepStrictEqual(avisos, []);
  assert.strictEqual(lives.length, 24);
  for (const l of lives) {
    assert.match(l.room_id, /^\d{19}$/);
    assert.ok(l.inicio_ts < l.fim_ts);
    assert.ok(l.taxa_visitantes >= 0 && l.taxa_visitantes < 1, 'taxa em fração');
  }
});

test('exemplo: Análise de vídeo', () => {
  const a = arq(/VideoAnalysis/);
  const { videos, avisos } = lerVideos(fs.readFileSync(a, 'utf8'), a);
  assert.deepStrictEqual(avisos, []);
  assert.strictEqual(videos.length, 30);
  assert.ok(videos.every((v) => v.data === '2026-12-16'));
  assert.strictEqual(new Set(videos.map((v) => v.chave)).size, 30, 'chave única por vídeo, inclusive o apagado');
});

test('exemplo: Análise de produto', () => {
  const a = arq(/ProductAnalysis/);
  const { produtos, avisos } = lerProdutos(fs.readFileSync(a, 'utf8'), a);
  assert.deepStrictEqual(avisos, []);
  assert.strictEqual(produtos.length, 18);
  assert.ok(produtos.every((p) => !p.produto_id.includes('\t')));
});

test('exemplo: Análise da loja', async () => {
  const { lojas, avisos } = await lerShopList(arq(/ShopList/));
  assert.deepStrictEqual(avisos, []);
  assert.strictEqual(lojas.length, 7);
  assert.ok(lojas.every((l) => l.periodo_inicio === '2026-12-16' && l.periodo_fim === '2026-12-16'), 'data final do nome é exclusiva');
  assert.ok(lojas.every((l) => l.gmv_afiliados <= l.gmv));
});

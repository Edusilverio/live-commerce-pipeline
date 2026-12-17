// Leitores dos exports com arquivos montados aqui mesmo (sem TikTok, sem BigQuery, sem dados reais no Git).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { lerVideos } = require('../src/videos');
const { lerProdutos, COLUNAS: COL_PROD } = require('../src/produtos');
const { deslocamentoHoras, corrigirFuso } = require('../src/macro_lives');
const { lerLinha, temMovimento, livesForaDaMacro } = require('../src/relatorio_lives');

const csv = (linhas) => linhas.map((l) => l.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');

// room_id do TikTok: os 32 bits de cima são o instante de criação da sala (segundos unix).
const sala = (iso, resto = 12345) => String((BigInt(Math.floor(Date.parse(iso) / 1000)) << 32n) | BigInt(resto));

test('vídeos: tipos, % vira fração, TAB no ID do produto, vídeo apagado ganha chave por hash', () => {
  const cab = ['Nome do criador', 'Apelido do criador', 'ID do vídeo', 'Link', 'Nome do vídeo', 'Data da publicação', 'Duração',
    'GMV atribuído', 'Itens atribuídos vendidos', 'GPM de vídeo', 'Visualizações', 'Taxa de exibição', 'ID do produto', 'Curtidas',
    'Comentários', 'Compartilhamentos', 'Taxa de Cliques (CTR)', 'CTOR (pedido de SKU) (vídeo)'];
  const txt = csv([cab, cab.map(() => 'descrição'),
    ['verdecosmeticos', 'OX', 'v14025g', 'https://www.tiktok.com/@ox/video/7581234567890123456', 'Teste', '2026-12-08', '1min5s',
      'R$ 987,65', '12', '--', '941', '12.50', '\t1729384756', '10', '2', '1', '3.20', '1.05'],
    ['verdecosmeticos', 'OX', '--', '--', 'Apagado', '2026-11-01', '30s', 'R$ 0,00', '0', '--', '19', '0.00', '', '0', '0', '0', '0.00', '0.00']]);
  const { videos, avisos } = lerVideos(txt, 'VideoAnalysis_All_Creators_20261208_20261208.csv');
  assert.deepStrictEqual(avisos, []);
  assert.strictEqual(videos.length, 2);
  const [v, apagado] = videos;
  assert.strictEqual(v.data, '2026-12-08');
  assert.strictEqual(v.gmv_atribuido, 987.65);
  assert.strictEqual(v.visualizacoes, 941);
  assert.strictEqual(v.taxa_exibicao, 0.125);
  assert.strictEqual(v.produto_id, '1729384756');
  assert.strictEqual(v.duracao_s, 65);
  assert.strictEqual(v.gpm, null);
  assert.strictEqual(v.chave, '7581234567890123456');
  assert.match(apagado.chave, /^h[0-9a-f]{16}$/);
});

test('vídeos: recusa arquivo de outra tela', () => {
  assert.throws(() => lerVideos(csv([['Nome', 'GMV'], ['x', 'y']]), 'x.csv'), /ID do vídeo/);
});

test('produtos: nome repetido vira #2, espaço não separável, CTR já em fração', () => {
  const cab = Object.keys(COL_PROD).map((c) => c.replace(/#2$/, ''));
  const linha = cab.map((c) => (/GMV|Valor Bruto/.test(c) ? 'R$ 10,00' : /CTR|CTOR/.test(c) ? '0.0339' : /Nome do criador/.test(c) ? 'bellerose.br'
    : /ID do produto/.test(c) ? '\t1730' : /Nome da loja|Informações|Categoria|Apelido/.test(c) ? 'texto' : '3'));
  cab[cab.indexOf('Nome da loja')] = ' Nome\u00a0da loja '; // como vem no arquivo real
  const { produtos, avisos } = lerProdutos(csv([cab, cab, linha]), 'ProductAnalysis_All_Creators_20261209_20261209.csv');
  assert.deepStrictEqual(avisos, []);
  const [p] = produtos;
  assert.strictEqual(p.chave, 'bellerose.br|1730');
  assert.strictEqual(p.loja_nome, 'texto');
  assert.strictEqual(p.pedidos_atribuidos_cartao, 3);
  assert.strictEqual(p.pedidos_sku_cartao, 3);
  assert.strictEqual(p.ctr, 0.0339);
  assert.strictEqual(p.gmv_atribuido, 10);
});

test('fuso: export com horário em UTC é detectado pelo room_id e volta para Brasília', () => {
  const certo = (ini) => ({ room_id: sala(ini), inicio_ts: new Date(Date.parse(ini) + 40000).toISOString() });
  const lives = ['2026-12-12T21:05:00Z', '2026-12-12T17:02:00Z', '2026-12-14T13:00:00Z'].map(certo);
  assert.strictEqual(deslocamentoHoras(lives), 0);
  assert.strictEqual(corrigirFuso(JSON.parse(JSON.stringify(lives))), 0);
  // o arquivo veio 3 h adiantado (UTC lido como se fosse Brasília)
  const errado = lives.map((l) => ({ ...l, inicio_ts: new Date(Date.parse(l.inicio_ts) + 3 * 3600000).toISOString(), fim_ts: new Date(Date.parse(l.inicio_ts) + 5 * 3600000).toISOString() }));
  assert.strictEqual(corrigirFuso(errado), 3);
  assert.strictEqual(errado[0].inicio_ts, lives[0].inicio_ts);
  assert.strictEqual(errado[0].inicio_local, '2026-12-12 18:05:40');
  assert.strictEqual(errado[0].data, '2026-12-12');
});

test('relatório por LIVE: linha da tabela vira linha nossa, só com movimento', () => {
  const avisos = [];
  const d = { date_range: '2026-11-18~2026-12-15', shop_code: 'BRLC', shop_id: '7495', shop_name: 'Lumière Beauté', room_id: '7700000000000000123',
    room_title: 'Live Lumière', live_time_info: '2026-11-19 19:00:12-2026-11-19 22:10:40', con_attr_cl_live_pay_amt: 'R$ 12.345,67',
    server_watch_ucnt: '3,852', computed_enter_room_rate: '6.72%', live_list_duration: '3:10:28', computed_average_view_duration: '34.5',
    bind_product_cnt: '33', metrica_nova: 'x' };
  const l = lerLinha(d, { periodo_inicio: '2026-11-18', periodo_fim: '2026-12-15', lido_em: 'agora' }, avisos);
  assert.deepStrictEqual(avisos, []);
  assert.strictEqual(l.gmv_atribuido, 12345.67);
  assert.strictEqual(l.espectadores, 3852);
  assert.strictEqual(l.taxa_visitantes, 0.0672);
  assert.strictEqual(l.duracao_s, 3 * 3600 + 10 * 60 + 28);
  assert.strictEqual(l.data, '2026-11-19');
  assert.strictEqual(l.inicio_ts, '2026-11-19T22:00:12.000Z');
  assert.deepStrictEqual(JSON.parse(l.extras), { metrica_nova: 'x' });
  assert.strictEqual(temMovimento(l), true);
  // só produtos vinculados, nenhuma métrica: fica de fora
  assert.strictEqual(temMovimento(lerLinha({ room_id: '1', bind_product_cnt: '20', con_attr_cl_live_pay_amt: 'R$ 0,00' }, {}, [])), false);
  // valor que não entendemos vira aviso, não erro
  lerLinha({ room_id: '2', server_watch_ucnt: 'muitos' }, {}, avisos);
  assert.match(avisos[0], /não entendi server_watch_ucnt/);
});

test('relatório por LIVE: só as lives fora da macro vão para o coletor', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rl-'));
  fs.mkdirSync(path.join(dir, 'relatorio_lives'));
  fs.writeFileSync(path.join(dir, 'relatorio_lives', 'lives.json'), JSON.stringify({
    111: { room_id: '111', loja_nome: 'Belle Rose', data: '2026-11-18' },
    222: { room_id: '222', loja_nome: 'Verde Cosméticos', data: '2026-11-20' },
  }));
  const base = new Map([['222', { room_id: '222' }]]);
  const fora = livesForaDaMacro({ pasta_dados: dir }, base);
  assert.deepStrictEqual([...fora.keys()], ['111']);
  assert.strictEqual(fora.get('111').fonte, 'relatorio');
  assert.strictEqual(livesForaDaMacro({ pasta_dados: path.join(dir, 'nao-existe') }, base).size, 0);
});

// Leitura da macro_lives (CSV do Partner Center). Dados inventados, no mesmo formato do arquivo real.
const test = require('node:test');
const assert = require('node:assert');
const { lerMacroLives, _t } = require('../src/macro_lives');

const CAB = 'Nome do criador,Apelido do criador,ID da transmissão ao vivo,LIVE,Horário de início,GMV atribuído,Valor Bruto da Mercadoria (GMV) direto,Itens atribuídos vendidos,Itens vendidos atribuídos ao criador,Espectadores,GPM de exibição,Porcentagem de visitantes,Pedidos pagos,Clientes,Duração,Visualizações,Comentários,Compartilhamentos,Curtidas,Preço médio,CTOR (pedido de SKU),Duração média de visualização,Novos seguidores,Produtos,Impressões do produto,Cliques no produto,CTR';
const DESC = ',,,,,GMV atribuído,"descrição, com vírgula",x,x,x,x,x,x,x,,x,x,x,x,x,x,x,x,x,x,x,x';
const L1 = 'lojateste,Loja Teste,7700000000000000001,"BLACK | 50% OFF, só hoje",23:30:00 30/11/2026 - 01:15:10 01/12/2026,"R$ 1.234,56","R$ 1.000,00",10,9,300,"R$ 12,34",0.05,8,7,1h45min10s,400,20,3,1000,"R$ 123,45",0.1,1min5s,4,12,5000,250,0.05';
const L2 = 'lojateste,Loja Teste,7700000000000000002,,10:00:00 02/12/2026 - 10:00:41 02/12/2026,R$ 0,R$ 0,0,0,1,"R$ 0,00",0,0,0,41s,1,0,0,0,R$ 0,0,41s,0,0,0,0,0';

test('lê a macro_lives: tipos, datas em São Paulo e linha de descrição ignorada', () => {
  const { lives, avisos } = lerMacroLives([CAB, DESC, L1, L2].join('\r\n') + '\r\n', { export_data: '2026-12-08' });
  assert.deepStrictEqual(avisos, []);
  assert.strictEqual(lives.length, 2);
  const [a, b] = lives;
  assert.strictEqual(a.room_id, '7700000000000000001');
  assert.strictEqual(a.titulo, 'BLACK | 50% OFF, só hoje');
  assert.strictEqual(a.export_data, '2026-12-08');
  assert.strictEqual(a.inicio_local, '2026-11-30 23:30:00');
  assert.strictEqual(a.data, '2026-11-30'); // data local da live, não a de UTC
  assert.strictEqual(a.inicio_ts, '2026-12-01T02:30:00.000Z');
  assert.strictEqual(a.fim_local, '2026-12-01 01:15:10');
  assert.strictEqual(a.gmv_atribuido, 1234.56);
  assert.strictEqual(a.gpm_exibicao, 12.34);
  assert.strictEqual(a.duracao_s, 6310);
  assert.strictEqual(a.duracao_media_s, 65);
  assert.strictEqual(a.ctr, 0.05);
  assert.strictEqual(a.bruto['GMV atribuído'], 'R$ 1.234,56');
  assert.strictEqual(b.titulo, null);
  assert.strictEqual(b.gmv_atribuido, 0);
  assert.strictEqual(b.duracao_s, 41);
});

test('avisa quando o TikTok muda colunas ou manda valor que não entendemos', () => {
  const cab = CAB.replace('CTR', 'Taxa de cliques') + ',Coluna nova';
  const l = L1.replace('"R$ 1.234,56"', '"R$ 1,2 mil"') + ',abc';
  const { lives, avisos } = lerMacroLives([cab, l].join('\n'));
  assert.match(avisos.join('|'), /sumiram do export: CTR/);
  assert.match(avisos.join('|'), /colunas novas.*Taxa de cliques, Coluna nova/);
  assert.match(avisos.join('|'), /GMV atribuído="R\$ 1,2 mil"/);
  assert.strictEqual(lives[0].gmv_atribuido, null);
  assert.strictEqual(lives[0].extras['Coluna nova'], 'abc');
});

test('recusa arquivo que não é o export de Análise de LIVE', () => {
  assert.throws(() => lerMacroLives('a,b,c\n1,2,3\n'), /ID da transmissão ao vivo/);
});

test('conversores', () => {
  assert.strictEqual(_t.moeda('R$ 15.432,10'), 15432.10);
  assert.strictEqual(_t.moeda('R$ 0'), 0);
  assert.strictEqual(_t.duracao('3h5min59s'), 11159);
  assert.strictEqual(_t.duracao('2min'), 120);
  assert.strictEqual(_t.duracao('abc'), undefined);
  assert.strictEqual(_t.inteiro('3.5'), undefined);
});

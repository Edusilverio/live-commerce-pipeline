const test = require('node:test');
const assert = require('node:assert');
const { periodoDoNome, _t: { percentual } } = require('../src/shop_lojas');

test('período do nome do arquivo: data final é exclusiva', () => {
  assert.deepStrictEqual(periodoDoNome('ShopList_2026-11-10_2026-12-08.xlsx'), { periodo_inicio: '2026-11-10', periodo_fim: '2026-12-07' });
  assert.deepStrictEqual(periodoDoNome('x/ShopList_2026-06-01_2026-07-01_101500.xlsx'), { periodo_inicio: '2026-06-01', periodo_fim: '2026-06-30' });
  // um dia só
  assert.deepStrictEqual(periodoDoNome('ShopList_2026-12-31_2027-01-01.xlsx'), { periodo_inicio: '2026-12-31', periodo_fim: '2026-12-31' });
  assert.strictEqual(periodoDoNome('outro.xlsx'), null);
});

test('taxa de conversão em percentual vira fração', () => {
  assert.strictEqual(percentual('1.65'), 0.0165);
  assert.strictEqual(percentual('0.00'), 0);
  assert.strictEqual(percentual('5.99%'), 0.0599);
  assert.strictEqual(percentual('abc'), undefined);
});

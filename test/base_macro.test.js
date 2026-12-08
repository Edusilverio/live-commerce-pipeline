// Regra da base acumulada: entra o novo, atualiza o recente, nunca apaga nem mexe no antigo.
const test = require('node:test');
const assert = require('node:assert');
const { consolidar } = require('../src/base_macro');

const live = (id, data, gmv) => ({ room_id: id, data, gmv_atribuido: gmv });

test('base acumulada: primeira carga, export incompleto e export atrasado', () => {
  const base = new Map();
  // 1ª carga: export completo
  let r = consolidar(base, [live('1', '2026-03-25', 10), live('2', '2026-12-01', 20), live('3', '2026-12-08', 30)],
    { export_data: '2026-12-08', exportado_em: '2026-12-08T14:29:05Z', arquivo: 'a.csv' });
  assert.deepStrictEqual(r, { novas: 3, atualizadas: 0, mantidas: 0 });

  // export seguinte (D-2 = 08/12): sem a live 2 (creator sumiu), live 1 antiga com número diferente, live 3 recente mudou, live 4 nova
  r = consolidar(base, [live('1', '2026-03-25', 99), live('3', '2026-12-08', 31), live('4', '2026-12-09', 40)],
    { export_data: '2026-12-10', exportado_em: '2026-12-10T12:00:00Z', arquivo: 'b.csv' });
  assert.deepStrictEqual(r, { novas: 1, atualizadas: 1, mantidas: 1 });
  assert.strictEqual(base.size, 4);                       // a live 2 continua
  assert.strictEqual(base.get('1').gmv_atribuido, 10);    // antiga não muda
  assert.strictEqual(base.get('3').gmv_atribuido, 31);    // recente atualiza
  assert.strictEqual(base.get('3').arquivo, 'b.csv');
  assert.strictEqual(base.get('3').primeira_captura_em, '2026-12-08T14:29:05Z');
  assert.strictEqual(base.get('4').primeira_captura_em, '2026-12-10T12:00:00Z');

  // um export mais velho processado depois não sobrescreve o mais novo
  r = consolidar(base, [live('3', '2026-12-08', 25)], { export_data: '2026-12-08', exportado_em: '2026-12-08T10:00:00Z', arquivo: 'c.csv' });
  assert.deepStrictEqual(r, { novas: 0, atualizadas: 0, mantidas: 1 });
  assert.strictEqual(base.get('3').gmv_atribuido, 31);
});

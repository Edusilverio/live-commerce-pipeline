// Base acumulada da macro_lives: uma linha por live (room_id), que nunca é apagada.
// Regra de cada exportação nova:
//   - live que a base não tem            -> entra
//   - live recente (até `dias` antes da data do export; padrão 7 = D-7) e export mais novo que o da base -> atualiza
//     (o GMV atribuído soma compras feitas depois da live; o export pode demorar alguns dias para refletir o painel)
//   - live antiga                        -> fica como está, mesmo que o export venha sem ela ou incompleto
// Antes do BigQuery, a base fica em dados/macro_lives/base.ndjson; no BigQuery a mesma regra é um MERGE (bigquery.js).
const fs = require('fs');
const path = require('path');

// Colunas de controle de cada linha da base.
// primeira_captura_em: quando a live entrou na base; atualizado_em: quando foi exportado o arquivo de onde vêm os números.
function consolidar(base, lives, meta, dias = 7) {
  const limite = new Date(new Date(meta.export_data + 'T00:00:00Z').getTime() - dias * 86400000).toISOString().slice(0, 10);
  const r = { novas: 0, atualizadas: 0, mantidas: 0 };
  for (const l of lives) {
    const atual = base.get(l.room_id);
    const linha = { ...l, arquivo: meta.arquivo, atualizado_em: meta.exportado_em };
    if (!atual) {
      base.set(l.room_id, { ...linha, primeira_captura_em: meta.exportado_em });
      r.novas++;
    } else if (l.data && l.data >= limite && meta.exportado_em > atual.atualizado_em) {
      base.set(l.room_id, { ...linha, primeira_captura_em: atual.primeira_captura_em });
      r.atualizadas++;
    } else r.mantidas++;
  }
  return r;
}

function lerBase(arq) {
  const base = new Map();
  if (fs.existsSync(arq)) {
    for (const t of fs.readFileSync(arq, 'utf8').split('\n')) if (t.trim()) { const l = JSON.parse(t); base.set(l.room_id, l); }
  }
  return base;
}

function gravarBase(arq, base) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const linhas = [...base.values()].sort((a, b) => (a.inicio_ts || '').localeCompare(b.inicio_ts || ''));
  fs.writeFileSync(arq + '.tmp', linhas.map((l) => JSON.stringify(l)).join('\n') + '\n');
  fs.renameSync(arq + '.tmp', arq);
}

// Escolhe na base quais lives o coletor do Painel da LIVE vai abrir.
// salas: lista de room_id (ignora o resto). creators: lista de creator_usuario.
// Período: datas (lista de AAAA-MM-DD), ou de/ate, ou todas. Ordem: creator, depois início da live.
function escolherLives(base, { salas, creators, datas, de, ate, todas } = {}) {
  let ls = [...base.values()];
  if (salas && salas.length) {
    const pedidas = new Set(salas);
    const achadas = ls.filter((l) => pedidas.has(l.room_id));
    const fora = salas.filter((s) => !base.has(s)).map((s) => ({ room_id: s, creator_usuario: null, data: null }));
    return [...achadas, ...fora];
  }
  if (creators && creators.length) { const c = new Set(creators.map((x) => x.replace(/^@/, '').toLowerCase())); ls = ls.filter((l) => c.has(String(l.creator_usuario).toLowerCase())); }
  if (!todas) {
    if (datas && datas.length) ls = ls.filter((l) => datas.includes(l.data));
    else ls = ls.filter((l) => l.data && (!de || l.data >= de) && (!ate || l.data <= ate));
  }
  return ls.sort((a, b) => String(a.creator_usuario).localeCompare(String(b.creator_usuario)) || String(a.inicio_ts).localeCompare(String(b.inicio_ts)));
}

module.exports = { consolidar, lerBase, gravarBase, escolherLives };

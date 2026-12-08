// macro_lives do Partner Center (Análise de LIVE › "Exportar dados de LIVE") -> linhas.
// O CSV vem com 1 linha de cabeçalho, 1 linha de descrições das métricas e 1 linha por live.
// As colunas são lidas pelo nome do cabeçalho, não pela posição: se o TikTok mudar a ordem, continua certo;
// se mudar um nome, a coluna nova vai para `extras` e aparece um aviso.

// Cabeçalho do TikTok -> [coluna nossa, tipo]
const COLUNAS = {
  'Nome do criador': ['creator_usuario', 'texto'],
  'Apelido do criador': ['creator_nome', 'texto'],
  'ID da transmissão ao vivo': ['room_id', 'texto'],
  'LIVE': ['titulo', 'texto'],
  'Horário de início': ['periodo', 'periodo'],
  'GMV atribuído': ['gmv_atribuido', 'moeda'],
  'Valor Bruto da Mercadoria (GMV) direto': ['gmv_direto', 'moeda'],
  'Itens atribuídos vendidos': ['itens_atribuidos', 'inteiro'],
  'Itens vendidos atribuídos ao criador': ['itens_criador', 'inteiro'],
  'Espectadores': ['espectadores', 'inteiro'],
  'GPM de exibição': ['gpm_exibicao', 'moeda'],
  'Porcentagem de visitantes': ['taxa_visitantes', 'fracao'],
  'Pedidos pagos': ['pedidos_pagos', 'inteiro'],
  'Clientes': ['clientes', 'inteiro'],
  'Duração': ['duracao_s', 'duracao'],
  'Visualizações': ['visualizacoes', 'inteiro'],
  'Comentários': ['comentarios', 'inteiro'],
  'Compartilhamentos': ['compartilhamentos', 'inteiro'],
  'Curtidas': ['curtidas', 'inteiro'],
  'Preço médio': ['preco_medio', 'moeda'],
  'CTOR (pedido de SKU)': ['ctor', 'fracao'],
  'Duração média de visualização': ['duracao_media_s', 'duracao'],
  'Novos seguidores': ['novos_seguidores', 'inteiro'],
  'Produtos': ['produtos', 'inteiro'],
  'Impressões do produto': ['impressoes_produto', 'inteiro'],
  'Cliques no produto': ['cliques_produto', 'inteiro'],
  'CTR': ['ctr', 'fracao'],
};

function lerCsv(txt) {
  txt = txt.replace(/^﻿/, '');
  const linhas = [];
  let linha = [], cel = '', aspas = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (aspas) {
      if (c === '"' && txt[i + 1] === '"') { cel += '"'; i++; } else if (c === '"') aspas = false; else cel += c;
    } else if (c === '"') aspas = true;
    else if (c === ',') { linha.push(cel); cel = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && txt[i + 1] === '\n') i++;
      linha.push(cel); linhas.push(linha); linha = []; cel = '';
    } else cel += c;
  }
  if (cel !== '' || linha.length) { linha.push(cel); linhas.push(linha); }
  return linhas.filter((l) => l.some((c) => c !== ''));
}

// "R$ 15.432,10" -> 15432.10
const moeda = (v) => {
  const t = String(v).replace(/R\$|\s/g, '');
  if (!/^-?[\d.]+(,\d+)?$/.test(t)) return undefined;
  return Number(t.replace(/\./g, '').replace(',', '.'));
};
const numero = (v) => (/^-?\d+(\.\d+)?(e-?\d+)?$/i.test(String(v).trim()) ? Number(v) : undefined);
const inteiro = (v) => { const x = numero(v); return x === undefined || !Number.isInteger(x) ? undefined : x; };
// "4h58min25s", "1min49s", "58s" -> segundos
const duracao = (v) => {
  const m = String(v).trim().match(/^(?:(\d+)h)?(?:(\d+)min)?(?:(\d+)s)?$/);
  if (!m || !String(v).trim()) return undefined;
  return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
};
// "09:38:26 26/11/2026" -> "2026-11-26 09:38:26" (hora de São Paulo)
const local = (s) => {
  const m = String(s).match(/(\d\d):(\d\d):(\d\d) (\d\d)\/(\d\d)\/(\d{4})/);
  return m ? `${m[6]}-${m[5]}-${m[4]} ${m[1]}:${m[2]}:${m[3]}` : undefined;
};
// São Paulo não tem horário de verão desde 2019: GMT-03:00 fixo.
const utc = (l) => (l ? new Date(l.replace(' ', 'T') + '-03:00').toISOString() : null);

const CONVERTE = { moeda, inteiro, fracao: numero, duracao };

// Devolve { lives, avisos, cabecalho }. `meta` vai em toda linha (arquivo, data do export...).
function lerMacroLives(txt, meta = {}) {
  const [cab, ...resto] = lerCsv(txt);
  if (!cab) throw new Error('arquivo vazio');
  const avisos = [];
  const iId = cab.indexOf('ID da transmissão ao vivo');
  if (iId < 0) throw new Error('o arquivo não tem a coluna "ID da transmissão ao vivo": é mesmo o export de Análise de LIVE?');
  const faltam = Object.keys(COLUNAS).filter((c) => !cab.includes(c));
  const novas = cab.filter((c) => !COLUNAS[c]);
  if (faltam.length) avisos.push(`colunas que sumiram do export: ${faltam.join(', ')}`);
  if (novas.length) avisos.push(`colunas novas no export (ficam em "extras"): ${novas.join(', ')}`);

  const lives = [];
  // A 2ª linha é a descrição das métricas: não tem ID da live.
  for (const r of resto.filter((r) => /^\d{10,}$/.test(r[iId] || ''))) {
    const l = { ...meta }, extras = {}, problemas = [];
    cab.forEach((nome, i) => {
      const v = (r[i] ?? '').trim();
      const def = COLUNAS[nome];
      if (!def) { extras[nome] = v; return; }
      const [col, tipo] = def;
      if (tipo === 'texto') { l[col] = v || null; return; }
      if (tipo === 'periodo') {
        const [ini, fim] = v.split(' - ');
        l.inicio_local = local(ini) || null;
        l.fim_local = local(fim) || null;
        if (v && !l.inicio_local) problemas.push(`${nome}="${v}"`);
        l.inicio_ts = utc(l.inicio_local);
        l.fim_ts = utc(l.fim_local);
        l.data = l.inicio_local ? l.inicio_local.slice(0, 10) : null;
        return;
      }
      if (v === '' || v === '-' || v === '--') { l[col] = null; return; }
      const x = CONVERTE[tipo](v);
      if (x === undefined) { problemas.push(`${nome}="${v}"`); l[col] = null; } else l[col] = x;
    });
    l.extras = extras;
    l.bruto = Object.fromEntries(cab.map((nome, i) => [nome, r[i] ?? '']));
    if (problemas.length) avisos.push(`live ${l.room_id}: não entendi ${problemas.join(', ')}`);
    lives.push(l);
  }
  const ids = new Set(lives.map((l) => l.room_id));
  if (ids.size !== lives.length) avisos.push(`${lives.length - ids.size} live(s) repetida(s) no mesmo arquivo`);
  return { lives, avisos, cabecalho: cab };
}

module.exports = { lerMacroLives, lerCsv, COLUNAS, _t: { moeda, inteiro, duracao, local, utc } };

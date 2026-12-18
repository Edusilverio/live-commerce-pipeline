// Gera os arquivos de exemplo em exemplos/ no mesmo formato dos exports do TikTok Shop, com dados FICTÍCIOS.
// Determinístico (semente fixa): rodar de novo gera os mesmos arquivos. Uso: node scripts/gerar_exemplos.js
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const { COLUNAS: COL_MACRO } = require('../src/macro_lives');
const { COLUNAS: COL_VIDEO } = require('../src/videos');
const { COLUNAS: COL_PROD } = require('../src/produtos');
const { COLUNAS: COL_SHOP } = require('../src/shop_lojas');

const PASTA = path.join(__dirname, '..', 'exemplos');
fs.mkdirSync(PASTA, { recursive: true });

// Gerador pseudoaleatório com semente (mulberry32).
let semente = 20261218;
const rnd = () => { semente |= 0; semente = (semente + 0x6d2b79f5) | 0; let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const entre = (a, b) => Math.floor(a + rnd() * (b - a + 1));
const escolher = (lista) => lista[Math.floor(rnd() * lista.length)];

// Agência e marcas fictícias.
const CRIADORES = [
  ['verdecosmeticos', 'Verde Cosméticos'], ['lumiere.beaute', 'Lumière Beauté'], ['bellerose.br', 'Belle Rose'],
  ['passofirme.centro', 'Passo Firme Centro'], ['docelar.biscoitos', 'Doce Lar Biscoitos'], ['mare.modapraia', 'Maré Moda Praia'],
];
const LOJAS = ['Verde Cosméticos', 'Lumière Beauté', 'Belle Rose', 'Passo Firme Centro', 'Doce Lar Biscoitos', 'Maré Moda Praia', 'Suave Care'];
const PRODUTOS = [
  ['Sérum facial vitamina C 30 ml', 'Beleza e cuidados pessoais', 'Cuidados com a pele'],
  ['Máscara capilar reconstrução 250 g', 'Beleza e cuidados pessoais', 'Cuidados com o cabelo'],
  ['Batom líquido matte', 'Beleza e cuidados pessoais', 'Maquiagem'],
  ['Tênis casual couro', 'Calçados', 'Calçados femininos'],
  ['Biscoito amanteigado lata 400 g', 'Alimentos e bebidas', 'Doces e lanches'],
  ['Biquíni cortininha estampado', 'Moda feminina', 'Moda praia'],
];

const reais = (v) => 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const csv = (linhas) => linhas.map((l) => l.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n') + '\n';
const pad = (n) => String(n).padStart(2, '0');
const duracao = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}h` : '') + (s >= 60 ? `${Math.floor((s % 3600) / 60)}min` : '') + `${s % 60}s`;
const descricoes = (cab, tipos) => cab.map((c) => (tipos[c] === 'texto' ? '' : `Descrição da métrica ${c}`));

// ---------- Análise de LIVE (todas as lives da agência; um snapshot completo por export) ----------
{
  const cab = Object.keys(COL_MACRO);
  const tipos = Object.fromEntries(Object.entries(COL_MACRO).map(([k, v]) => [k, v[1]]));
  const linhas = [cab, descricoes(cab, tipos)];
  for (let i = 0; i < 24; i++) {
    const [usuario, nome] = escolher(CRIADORES);
    const dia = entre(1, 16), hora = entre(10, 21), min = entre(0, 59);
    const inicioUtc = Date.UTC(2026, 11, dia, hora + 3, min, entre(0, 59)); // Brasília = UTC-3
    const dur = entre(3600, 5 * 3600);
    // room_id: os 32 bits de cima são o instante de criação da sala (segundos unix), uns segundos antes do início.
    const roomId = String((BigInt(Math.floor(inicioUtc / 1000) - entre(20, 90)) << 32n) | BigInt(entre(1, 2 ** 31)));
    const local = (ms) => { const d = new Date(ms - 3 * 3600000);
      return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
    const espectadores = entre(300, 6000), itens = entre(0, 250), clientes = Math.floor(itens * 0.6);
    const gmv = itens * (40 + rnd() * 120), impressoes = espectadores * entre(8, 20), cliques = Math.floor(impressoes * (0.01 + rnd() * 0.04));
    const valor = {
      'Nome do criador': usuario, 'Apelido do criador': nome, 'ID da transmissão ao vivo': roomId,
      'LIVE': escolher(['Esquenta de ofertas', 'Live de lançamento', 'Saldão de dezembro', 'Live com convidada', 'Kit presente de Natal']),
      'Horário de início': `${local(inicioUtc)} - ${local(inicioUtc + dur * 1000)}`,
      'GMV atribuído': reais(gmv), 'Valor Bruto da Mercadoria (GMV) direto': reais(gmv * 0.8),
      'Itens atribuídos vendidos': itens, 'Itens vendidos atribuídos ao criador': itens, 'Espectadores': espectadores,
      'GPM de exibição': reais((gmv / impressoes) * 1000), 'Porcentagem de visitantes': rnd() * 0.08,
      'Pedidos pagos': Math.floor(itens * 0.9), 'Clientes': clientes, 'Duração': duracao(dur), 'Visualizações': espectadores * entre(1, 3),
      'Comentários': entre(20, 900), 'Compartilhamentos': entre(0, 200), 'Curtidas': entre(500, 90000),
      'Preço médio': reais(40 + rnd() * 120), 'CTOR (pedido de SKU)': cliques ? clientes / cliques : 0,
      'Duração média de visualização': duracao(entre(30, 180)), 'Novos seguidores': entre(0, 150), 'Produtos': entre(5, 90),
      'Impressões do produto': impressoes, 'Cliques no produto': cliques, 'CTR': cliques / impressoes,
    };
    linhas.push(cab.map((c) => String(valor[c])));
  }
  fs.writeFileSync(path.join(PASTA, 'Agencia_LiveAnalysis_20251218_20261218.csv'), csv(linhas));
}

// ---------- Análise de vídeo (um dia; métricas do dia) ----------
{
  const cab = Object.keys(COL_VIDEO);
  const linhas = [cab, descricoes(cab, Object.fromEntries(Object.entries(COL_VIDEO).map(([k, v]) => [k, v[1]])))];
  for (let i = 0; i < 30; i++) {
    const [usuario, nome] = escolher(CRIADORES);
    const apagado = i === 29; // vídeo apagado vem com "--" no ID e no link
    const id = String(7580000000000000000n + BigInt(entre(1, 999999999)));
    const views = entre(10, 20000), itens = rnd() < 0.3 ? entre(1, 20) : 0;
    const valor = {
      'Nome do criador': usuario, 'Apelido do criador': nome, 'ID do vídeo': apagado ? '--' : `v1402${entre(10000, 99999)}g`,
      'Link': apagado ? '--' : `https://www.tiktok.com/@${usuario}/video/${id}`, 'Nome do vídeo': `Vídeo de teste ${i + 1}`,
      'Data da publicação': `2026-${pad(entre(10, 12))}-${pad(entre(1, 16))}`, 'Duração': duracao(entre(8, 180)),
      'GMV atribuído': reais(itens * (30 + rnd() * 90)), 'Itens atribuídos vendidos': itens, 'GPM de vídeo': '--', 'Visualizações': views,
      'Taxa de exibição': (rnd() * 20).toFixed(2), 'ID do produto': itens ? `\t17${entre(10000000, 99999999)}` : '',
      'Curtidas': Math.floor(views * 0.05), 'Comentários': entre(0, 60), 'Compartilhamentos': entre(0, 40),
      'Taxa de Cliques (CTR)': (rnd() * 5).toFixed(2), 'CTOR (pedido de SKU) (vídeo)': (rnd() * 3).toFixed(2),
    };
    linhas.push(cab.map((c) => String(valor[c])));
  }
  fs.writeFileSync(path.join(PASTA, 'VideoAnalysis_All_Creators_20261216_20261216.csv'), csv(linhas));
}

// ---------- Análise de produto (um dia; criador × produto) ----------
{
  const chaves = Object.keys(COL_PROD);
  const cab = chaves.map((c) => c.replace(/#2$/, '')); // o arquivo real repete o nome "Pedidos de cartões de produtos"
  const linhas = [cab, descricoes(cab, Object.fromEntries(Object.entries(COL_PROD).map(([k, v]) => [k.replace(/#2$/, ''), v[1]])))];
  CRIADORES.forEach(([usuario, nome], i) => PRODUTOS.slice(0, 3).forEach(([produto, cat1, cat2], j) => {
    const itens = rnd() < 0.5 ? entre(1, 30) : 0, preco = 30 + rnd() * 150, views = entre(50, 8000), cliques = Math.floor(views * 0.05);
    const valor = (c) => {
      const t = COL_PROD[c][1];
      if (c === 'Nome do criador') return usuario;
      if (c === 'Apelido do criador') return nome;
      if (c === 'ID do produto') return `\t17${pad(i)}${pad(j)}000${i}${j}`;
      if (c === 'Informações do produto') return produto;
      if (c === 'Nome da loja') return LOJAS[i];
      if (c === 'Categoria de nível 1') return cat1;
      if (c === 'Categoria de nível 2') return cat2;
      if (c === 'Visualizações') return views;
      if (c === 'Cliques no produto') return cliques;
      if (t === 'moeda') return reais(/reembolso/.test(c) ? 0 : /LIVE/.test(c) ? itens * preco * 0.7 : /vídeo/.test(c) ? itens * preco * 0.2 : /cartão/.test(c) ? itens * preco * 0.1 : itens * preco);
      if (t === 'fracao') return (cliques ? itens / cliques : 0).toFixed(4);
      return c === 'Itens reembolsados' ? 0 : itens;
    };
    linhas.push(chaves.map((c) => String(valor(c))));
  }));
  fs.writeFileSync(path.join(PASTA, 'ProductAnalysis_All_Creators_20261216_20261216.csv'), '\ufeff' + csv(linhas));
}

// ---------- Análise da loja (um dia; uma linha por loja; a data final do nome é exclusiva) ----------
(async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Shop List');
  ws.addRow(Object.keys(COL_SHOP));
  for (const loja of LOJAS) {
    const gmv = 1000 + rnd() * 30000, afiliados = gmv * (0.2 + rnd() * 0.5);
    ws.addRow([loja, reais(gmv), entre(10, 400), reais(gmv * 0.5), reais(gmv * 0.2), reais(gmv * 0.15), reais(afiliados),
      entre(10, 300), reais(gmv * 0.03), entre(5000, 300000), entre(200, 9000), (rnd() * 4).toFixed(2)]);
  }
  await wb.xlsx.writeFile(path.join(PASTA, 'ShopList_2026-12-16_2026-12-17.xlsx'));
  console.log(`exemplos gerados em ${PASTA}`);
})();

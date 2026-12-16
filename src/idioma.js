// Cabeçalhos dos exports em inglês -> os nomes em português que os leitores usam (desde 16/12/2026).
// A tela do TikTok às vezes troca a parte de análises para inglês (15–16/12 no note): o navegador fixa pt-BR
// (navegador.js), e isto é a 2ª camada: se mesmo assim um arquivo vier em inglês, o leitor traduz o cabeçalho, segue
// e avisa. Conferido com o MESMO dia exportado nos dois idiomas: os valores são idênticos (vídeos de 08/12: 251 linhas,
// R$ 1.111,11 e 56.396 visualizações nos dois; o fuso "GMT+00:00" da tela em inglês não muda os dados).
// Coluna em inglês que não está aqui continua com o nome em inglês: o leitor a manda para `extras` e avisa.
const MAPAS = {
  videos: {
    'Creator username': 'Nome do criador', 'Creator nickname': 'Apelido do criador', 'Video ID': 'ID do vídeo', 'Link': 'Link',
    'Video name': 'Nome do vídeo', 'Post time': 'Data da publicação', 'Duration': 'Duração', 'Attributed GMV': 'GMV atribuído',
    'Attributed items sold': 'Itens atribuídos vendidos', 'Video GPM': 'GPM de vídeo', 'Views': 'Visualizações',
    'Completion rate': 'Taxa de exibição', 'Product ID': 'ID do produto', 'Likes': 'Curtidas', 'Comments': 'Comentários',
    'Shares': 'Compartilhamentos', 'CTR': 'Taxa de Cliques (CTR)', 'CTOR (SKU order) (video)': 'CTOR (pedido de SKU) (vídeo)',
  },
  produtos: {
    'Creator username': 'Nome do criador', 'Creator nickname': 'Apelido do criador', 'Product ID': 'ID do produto',
    'Product info': 'Informações do produto', 'Shop name': 'Nome da loja', 'Level 1 category': 'Categoria de nível 1',
    'Level 2 category': 'Categoria de nível 2', 'Attributed GMV': 'GMV atribuído', 'LIVE-attributed GMV': 'GMV atribuído a LIVE',
    'Video-attributed GMV': 'GMV atribuído a vídeo', 'Product card-attributed GMV': 'GMV atribuído ao cartão de produto',
    'Direct GMV': 'Valor Bruto da Mercadoria (GMV) direto', 'LIVE direct GMV': 'Valor Bruto da Mercadoria (GMV) direto da LIVE',
    'Video direct GMV': 'Valor Bruto da Mercadoria (GMV) direto de vídeo',
    'Product card direct GMV': 'Valor Bruto da Mercadoria (GMV) direto do cartão de produto',
    'Direct refund GMV': 'Valor Bruto da Mercadoria (GMV) de reembolso direto', 'Attributed orders': 'Pedidos atribuídos',
    'LIVE-attributed orders': 'Pedidos atribuídos à LIVE', 'Video-attributed orders': 'Pedidos atribuídos a vídeos',
    'Product card orders': 'Pedidos de cartões de produtos', 'Creator SKU orders': 'Pedidos de SKU de criadores',
    'LIVE orders': 'Pedidos da LIVE', 'Video orders': 'Pedidos do vídeo', 'Attributed items sold': 'Itens atribuídos vendidos',
    'LIVE-attributed items sold': 'Itens vendidos atribuídos à LIVE', 'Video-attributed items sold': 'Itens vendidos atribuídos ao vídeo',
    'Product card-attributed items sold': 'Itens vendidos atribuídos ao cartão do produto', 'Creator items sold': 'Itens vendidos de criadores',
    'Creator LIVE items sold': 'Itens de LIVE de criadores vendidos', 'creator video items sold': 'itens vendidos por vídeo de criador',
    'Product card products sold': 'Cartão de produtos vendidos', 'Refunded items': 'Itens reembolsados', 'Views': 'Visualizações',
    'Product clicks': 'Cliques no produto', 'CTOR (SKU order)': 'CTOR (pedido de SKU)', 'CTR': 'Taxa de Cliques (CTR)',
  },
  shop: {
    'Shop name': 'Nome da loja', 'GMV': 'GMV', 'Items sold': 'Itens vendidos', 'LIVE-attributed GMV': 'GMV atribuído a LIVE',
    'Video-attributed GMV': 'GMV atribuído a vídeo', 'Product card-attributed GMV': 'GMV atribuído ao cartão de produto',
    'Affiliate GMV': 'GMV de afiliados', 'Avg customers': 'Média de clientes', 'Refunds': 'Reembolsos', 'Impressions': 'Impressões',
    'Avg visitors': 'Média de visitantes', 'Avg conversion rate': 'Taxa de conversão média',
  },
  macro: {},
};

const limpo = (s) => String(s ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

// Detector: quantas colunas do cabeçalho estão em inglês (estão no mapa e não são iguais ao nome em português).
function detectarIdioma(cab, tipo) {
  const mapa = MAPAS[tipo] || {};
  const ingles = cab.filter((n) => mapa[limpo(n)] !== undefined && mapa[limpo(n)] !== limpo(n)).length;
  return ingles >= Math.max(2, Math.ceil(cab.length / 3)) ? 'en' : 'pt';
}

// Cabeçalho em inglês -> português (mesma ordem e mesmo tamanho). Em português, devolve como veio.
function traduzirCabecalho(cab, tipo, avisos) {
  if (detectarIdioma(cab, tipo) !== 'en') return cab;
  const mapa = MAPAS[tipo];
  const sem = cab.filter((n) => limpo(n) && mapa[limpo(n)] === undefined);
  if (avisos) avisos.push(`arquivo com cabeçalho em inglês: traduzido para português${sem.length ? ` (sem tradução, vão para extras: ${sem.join(', ')})` : ''}; a tela do TikTok trocou de idioma?`);
  return cab.map((n) => (mapa[limpo(n)] !== undefined ? mapa[limpo(n)] : n));
}

module.exports = { MAPAS, detectarIdioma, traduzirCabecalho };

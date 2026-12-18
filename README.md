# live-commerce-pipeline

Pipeline de dados de **live commerce no TikTok Shop**: lê os relatórios que o Partner Center exporta (lives, lojas, vídeos e produtos), padroniza tudo, carrega no **BigQuery** e confere todo dia se os números estão completos e batem entre as fontes.

> Esta é uma **versão de vitrine** de um pipeline em produção numa agência de live commerce. Nomes de marcas, lojas, criadores, IDs e valores são **fictícios** (a agência daqui é a "Aurora Live"). A automação do navegador que baixa os arquivos e o agendamento na VM ficaram de fora; o que está aqui é o núcleo: leitores, modelo no BigQuery e qualidade de dados.

## O problema

A agência opera dezenas de lojas e criadores no TikTok Shop com um único acesso de parceiro (Partner Center). Os dados existem, mas só em telas e exports manuais:

- cada tela exporta num formato (CSV com linha de descrição, XLSX, cabeçalho com nome repetido, espaço não separável, TAB na frente do ID, moeda "R$ 1.234,56", taxa ora em fração, ora em %);
- algumas telas ignoram o filtro de data e sempre trazem tudo; outras filtram por dia;
- o GMV de uma live continua subindo dias depois dela (compras atribuídas tardias);
- o idioma da tela pode trocar sozinho (cabeçalhos em inglês no mesmo arquivo);
- lojas mudam de nome, entram na agência no meio do mês, e o export às vezes vem incompleto.

O objetivo é ter no BigQuery uma base confiável, diária, que responda "quanto vendeu cada live, loja, vídeo e produto", com a confiança de que nada sumiu.

## Arquitetura

```mermaid
flowchart LR
  subgraph TikTok["TikTok Shop Partner Center"]
    A1[Análise de LIVE<br/>CSV, snapshot completo]
    A2[Análise da loja<br/>XLSX, por dia]
    A3[Análise de vídeo<br/>CSV, por dia]
    A4[Análise de produto<br/>CSV, por dia]
  end
  A1 & A2 & A3 & A4 -->|download agendado| B[(Arquivo bruto<br/>exatamente como veio<br/>+ manifesto)]
  B --> C[Leitores<br/>src/*.js]
  C -->|NDJSON, load job| D[(BigQuery<br/>tabelas de entrada)]
  D --> E[Views tratadas<br/>vw_*_diario]
  E --> F[Conferências<br/>soma dos dias × período]
  E --> G[Checagem de saúde<br/>src/saude.js]
  G -->|erro| H[Alerta por e-mail]
  E --> I[Dashboards]
```

Mais detalhes em [docs/arquitetura.md](docs/arquitetura.md).

## Decisões que valem a leitura

| Decisão | Por quê |
|---|---|
| **Guardar o arquivo bruto exatamente como veio**, com um manifesto | Retomável e auditável: dá para refazer a base inteira a partir dos arquivos, e nada é baixado duas vezes. |
| **Ler colunas pelo nome do cabeçalho, nunca pela posição** | Se a ordem muda, continua certo. Se um nome muda, a coluna nova vai para `extras` e gera aviso: o dado não se perde e a mudança aparece. |
| **Base acumulada de lives: uma linha por live, nada é apagado** | O export de lives é um snapshot completo (o filtro de data não filtra). Live nova entra; live dos últimos 7 dias é atualizada pelo export mais novo (o GMV ainda sobe); live antiga fica como está, mesmo se um export vier incompleto. No BigQuery, a mesma regra é um `MERGE`. |
| **Grão diário para loja, vídeo e produto** | Essas telas filtram por dia. Um export por dia permite somar qualquer período e, principalmente, conferir. |
| **Conferência de 28 dias** | Além dos exports diários, baixa-se o período de 28 dias. A view `vw_*_conferencia` compara a soma dos dias com o export do período: a diferença tem que ser zero. |
| **Toda carga é append + view com o mais recente** | Nenhuma carga sobrescreve nada. Reprocessar é seguro (idempotente por arquivo) e o histórico de cada export fica disponível. |
| **Chave da loja pelo ID, não pelo nome** | Uma loja trocou de nome no meio do mês e as views passaram a contar o dia em dobro. Agora `vw_shop_lojas` resolve a `loja_chave` (ID; sem ID, o ID do mesmo nome em outro export; senão o nome). |
| **Fuso conferido pelo `room_id`** | Os 32 bits de cima do ID da live são o instante de criação da sala. Se o export vier em UTC em vez de Brasília, o leitor detecta o deslocamento e corrige. |
| **Taxas sempre em fração** | `0.0339` = 3,39%, venha a tela em fração ou em %. |

## Estrutura

```
src/
  macro_lives.js      leitor do export de lives (27 colunas) + correção de fuso
  base_macro.js       base acumulada (regra novo / atualiza / mantém)
  shop_lojas.js       leitor do ShopList (XLSX, uma linha por loja)
  videos.js           leitor da Análise de vídeo (vídeo × dia)
  produtos.js         leitor da Análise de produto (criador × produto × dia)
  relatorio.js        leitor do Relatório personalizado (73 métricas, PT ou EN)
  seller_produtos.js  leitor do export de produtos do Seller Center (175 colunas em grupos)
  idioma.js           tradução de cabeçalhos em inglês para os nomes em português
  bigquery.js         cliente, criação de tabelas, load jobs e MERGE da base de lives
  saude.js            25 checagens de qualidade no BigQuery
sql/tabelas.sql       tabelas e views (entrada, tratadas, conferências)
exemplos/             exports fictícios no formato real de cada tela
scripts/              gerador dos exemplos e demonstração
test/                 testes dos leitores (node:test)
```

## Rodando

Precisa de Node 20 ou mais novo.

```bash
npm install
npm test          # 15 testes: leitores, base acumulada, fuso, exemplos
npm run demo      # lê os exemplos e mostra o que iria para cada tabela
npm run exemplos  # gera de novo os arquivos de exemplo (semente fixa)
```

Saída do `npm run demo`:

```
Análise de LIVE: 24 lives na base acumulada, GMV atribuído R$ 281.962,39
  @verdecosmeticos      R$ 67.301,71
  @mare.modapraia       R$ 61.021,46
  @docelar.biscoitos    R$ 44.916,76
  @passofirme.centro    R$ 44.811,52
  @bellerose.br         R$ 42.018,36
  @lumiere.beaute       R$ 21.892,58
Análise de vídeo: 30 vídeos no dia 2026-12-16, GMV R$ 6.566,82
Análise de produto: 18 linhas criador × produto, GMV R$ 9.379,00
Análise da loja: 7 lojas, GMV R$ 164.443,98, GMV real (sem afiliados) R$ 86.956,21
```

Para carregar no BigQuery, copie `config.exemplo.json` para `config.json`, preencha o projeto e a chave da conta de serviço (guardada fora do repositório) e use `criarTabelas` e `carregar` de `src/bigquery.js`.

## Qualidade de dados

A checagem de saúde (`src/saude.js`) roda no fim da fila diária e só lê o BigQuery. Cada pergunta devolve as linhas com problema; nenhuma linha = OK.

- **Atualização:** cada fonte tem dado até o dia esperado (D-1, D-2 ou D-3, conforme a tela libera).
- **Dias faltando:** nenhum buraco nos últimos 60 dias.
- **Conferências:** soma dos dias = export do período, por loja, criador e produto; e o cruzamento entre fontes diferentes (relatório personalizado × análise da loja, por loja e dia).
- **Duplicidade:** nenhuma live repetida na base.
- **Consistência:** horário da live igual nas duas fontes que o trazem.

Qualquer `ERRO` muda o código de saída para 1, e a rotina manda um e-mail. Na operação real, as conferências fecham com diferença zero em GMV, itens e visualizações.

## Stack

Node.js · BigQuery · ExcelJS · `node:test` · (na versão completa: Playwright, VM no GCP com cron, Cloud Logging e Cloud Monitoring para alertas)

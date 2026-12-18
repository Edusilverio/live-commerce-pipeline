# Arquitetura

## Camadas

```mermaid
flowchart TB
  subgraph Bruto["1. Bruto (disco / GCS)"]
    R1["exportacoes/AAAA-MM-DD/arquivo original"]
    R2["manifesto.json: o que já foi baixado, quando e com quantas linhas"]
  end
  subgraph Entrada["2. Entrada (BigQuery, append)"]
    E1[macro_lives_entrada]
    E2[shop_lojas]
    E3[video_desempenho]
    E4[produto_desempenho]
    E5[relatorio_lojas]
  end
  subgraph Tratado["3. Tratado (views)"]
    T1[macro_lives: uma linha por live]
    T2[vw_shop_diario]
    T3[vw_video_diario]
    T4[vw_produto_diario]
    T5[vw_relatorio_lojas_diario]
  end
  subgraph Conferencia["4. Conferência"]
    C1[vw_shop_conferencia]
    C2[vw_video_conferencia]
    C3[vw_produto_conferencia]
    C4[vw_relatorio_x_shop]
  end
  Bruto --> Entrada --> Tratado --> Conferencia
  E1 -- MERGE --> T1
```

1. **Bruto.** O arquivo fica exatamente como veio, numa pasta por dia, com um manifesto. Reprocessar é ler de novo os arquivos.
2. **Entrada.** Cada export é acrescentado inteiro (load job de NDJSON, `WRITE_APPEND`), com as colunas de controle `arquivo`, `exportado_em`, `periodo_inicio` e `periodo_fim`. Carregar o mesmo arquivo duas vezes não duplica: a carga é idempotente por arquivo.
3. **Tratado.** As views `vw_*_diario` ficam, para cada dia e chave, com o export mais recente (`ROW_NUMBER() OVER (PARTITION BY data, chave ORDER BY exportado_em DESC)`). Um dia é reexportado até ficar "estável" (exportado 8 dias ou mais depois dele), porque o TikTok ainda corrige números nesse intervalo.
4. **Conferência.** A soma dos dias tem que ser igual ao export do período de 28 dias, por loja, criador ou produto.

## Fontes

| Tela | Formato | Grão | Filtro de data | Chave |
|---|---|---|---|---|
| Análise de LIVE | CSV, 27 colunas, linha 2 = descrições | live | **não filtra** (snapshot completo) | `room_id` (19 dígitos) |
| Análise da loja | XLSX, 12 colunas | loja × dia | filtra (modo Dia) | ID da loja (capturado da tela; o export só traz o nome) |
| Análise de vídeo | CSV, 18 colunas | vídeo × dia | filtra | ID numérico do link; vídeo apagado = hash |
| Análise de produto | CSV, 37 colunas | criador × produto × dia | filtra | `criador|produto_id` |
| Relatório personalizado | XLSX, 73 colunas (PT ou EN) | loja × dia | filtra | ID e código da loja |

Particularidades que os leitores tratam:

- linha de descrição das métricas logo abaixo do cabeçalho;
- nome de coluna repetido ("Pedidos de cartões de produtos" aparece duas vezes: a 2ª vira `#2`);
- espaço não separável dentro do nome da coluna e BOM no início do arquivo;
- TAB na frente do ID do produto;
- `"--"` no lugar de valor ausente;
- moeda `R$ 1.234,56`, duração `2h15min30s`, período `HH:MM:SS DD/MM/AAAA - HH:MM:SS DD/MM/AAAA`;
- taxa em fração numa tela e em % na outra;
- data final do nome do arquivo inclusiva numa tela e exclusiva na outra;
- cabeçalho em inglês quando a tela troca de idioma (`idioma.js` traduz e avisa).

## Base acumulada de lives

O export de lives sempre traz todas as lives desde o início, mas às vezes vem incompleto (faltam criadores inteiros, de forma intermitente). Por isso a base nunca apaga:

```mermaid
flowchart TD
  L[live no export novo] --> Q1{já está na base?}
  Q1 -- não --> N[entra]
  Q1 -- sim --> Q2{"live dos últimos 7 dias<br/>e export mais novo?"}
  Q2 -- sim --> A[atualiza os números]
  Q2 -- não --> M[fica como está]
```

Além disso, o download compara a quantidade de criadores com o último export completo e tenta de novo (até 3 vezes) quando vem menos.

## Fila diária (versão completa)

```mermaid
sequenceDiagram
  participant Cron as cron (01:00)
  participant VM as VM no GCP
  participant TT as Partner Center
  participant BQ as BigQuery
  participant Mail as Alerta
  Cron->>VM: liga e inicia a fila
  loop cada tela
    VM->>TT: abre a tela, escolhe o dia, exporta
    TT-->>VM: arquivo
    VM->>BQ: load job (append)
  end
  VM->>BQ: checagem de saúde
  alt algum ERRO
    VM->>Mail: e-mail com o que falhou
  end
  VM->>VM: desliga
```

Cada etapa roda sozinha (uma trava impede duas execuções ao mesmo tempo); uma falha não derruba as outras e o dia que falhou fica pendente no manifesto para a próxima execução. A VM só fica ligada durante a fila, o que corta o custo para uma fração do que seria deixá-la ligada 24 horas.

# Bug: leitura do laudo InBody importa a série histórica em vez da medição atual

> Especificação escrita para o app `nutri-agent`. Sem dados pessoais: este
> repositório é público. A fixture com valores reais de um laudo deve ficar
> apenas no repositório privado.

## Sintoma

Ao importar um laudo de bioimpedância (InBody270S), o agente extrai **todos os
pesos da série temporal** impressa no rodapé, em vez de registrar apenas a
medição daquele exame.

## Causa provável

O laudo tem cinco regiões com números em formato de medida. Só a primeira é a
medição atual; as outras quatro são armadilhas para extração por OCR ou por
varredura de números soltos.

| Região do laudo | Contém | Deve alimentar a medição atual? |
|---|---|---|
| `Análise da Composição Corporal` (topo) | água, proteína, minerais, massa de gordura, peso | **Sim** — é a fonte da verdade |
| `Dados adicionais` (coluna direita) | massa muscular esquelética, massa livre de gordura, TMB, RCQ, cintura, grau de obesidade, SMI | **Sim** |
| `Histórico da Composição Corporal` (rodapé) | ~8 pontos de peso, massa muscular e PGC | Não — série histórica |
| `Ângulo de Fase de Corpo Inteiro` | ~5 pontos com datas próprias | Não — série histórica |
| `Perdas de calorias do exercício` | dezenas de números por modalidade | Nunca — não é medição |

Duas armadilhas adicionais de parsing:

- **Faixas de referência entre parênteses**: valores como `74,8 ( 56,6~76,6 )`.
  O número válido é o que antecede o parêntese; os dois de dentro são os
  limites da faixa normal e não devem ser lidos como medida.
- **Decimal com vírgula**: o laudo é pt-BR (`48,4`, `4,49`). Normalizar antes
  de converter para número.

## Comportamento esperado

1. Registrar **uma única medição** por importação.
2. A data da medição vem do campo `Data / Hora` do **cabeçalho**, não da série
   histórica e não da data de upload do arquivo.
3. Campos da medição atual:
   - peso (kg)
   - massa de gordura (kg) e percentual de gordura corporal (PGC, %)
   - massa muscular esquelética (kg)
   - massa livre de gordura (kg)
   - água corporal total (L), proteína (kg), minerais (kg)
   - IMC, SMI, taxa metabólica basal (kcal)
   - **nível de gordura visceral**
   - circunferência da cintura (cm), relação cintura-quadril
   - pontuação InBody, ângulo de fase (valor atual apenas)
4. Análise segmentar (braços, tronco, pernas), magra e de gordura, quando
   presente: também pertence à medição atual.
5. O bloco `Histórico da Composição Corporal` pode ser aproveitado para
   **backfill** da tela de evolução, mas apenas como pontos históricos
   distintos e datados — jamais mesclado com a medição atual. Se as datas de
   cada ponto não forem legíveis com confiança, **descartar o bloco**.

## Como validar

Importar um laudo cujo peso atual seja **menor** que vários pontos da série
histórica. O registro criado deve ter exatamente o peso do cabeçalho. Se a
tela de evolução ganhar mais de um ponto novo por importação, o bug persiste.

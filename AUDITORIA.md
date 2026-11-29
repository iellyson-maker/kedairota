# Auditoria do Kedai Rota (v1 → v2)

## Bugs encontrados na v1 (todos corrigidos e cobertos por teste)

| # | Gravidade | Problema | Efeito para o motorista |
|---|-----------|----------|-------------------------|
| 1 | Alta | Busca em metros ("800 m") era ignorada | Considerava 0 km até o passageiro: corrida parecia melhor do que era |
| 2 | Alta | Sem o tempo da corrida, o lucro/hora usava só o tempo da busca | R$/hora absurdamente alto, "Vale" falso |
| 3 | Alta | Sem km da busca, assumia 0 km em silêncio e ainda dizia "já contando os 0 km" | Veredito otimista sem aviso |
| 4 | Média | "R$ 15" (sem centavos) não era lido | Oferta não avaliada |
| 5 | Média | Valores "R$ 1,85/km" da 99 podiam ser lidos como o valor da corrida | Valor errado |
| 6 | Média | `num("0.500")` virava 500 | Números absurdos em entradas com ponto |
| 7 | Média | Recarregar a mesma oferta duplicava o histórico | Histórico inflado |
| 8 | Baixa | `textBox.open = true` em uma `<section>` (não faz nada) | Código morto |
| 9 | Baixa | Verde e vermelho com contraste abaixo do AA no texto pequeno (modo escuro) | Leitura pior ao sol |
| 10 | Baixa | Colar texto disparava a avaliação duas vezes | Trabalho dobrado |

## O que entrou na v2

- **Leitor de oferta novo:** junta tempo e distância vizinhos em pares e classifica cada par pelo texto em volta ("de distância", "embarque", "viagem"). Lê metros, horas ("1 h 5 min", "1h05"), erros de OCR ("RS", "kms"), categoria, paradas, nota do passageiro e dinâmica.
- **"Valeria a partir de R$ X":** o valor mínimo que bateria todas as suas metas.
- **Motivo com números:** "Por km R$ 1,61 (meta R$ 1,80)" no lugar de frases genéricas.
- **Novas metas:** valor mínimo da corrida e km máximo até o passageiro.
- **Volta vazia:** conta o retorno sem passageiro quando o destino é longe.
- **Tempo estimado:** quando a oferta não mostra o tempo, estima pela velocidade média e avisa.
- **Aceitei / Recusei e o card "Hoje":** corridas, faturamento, lucro, lucro/hora, taxa de aceitação e barra da meta diária.
- **Falar o veredito** (opcional).
- **Atalho por números:** `?v=&ki=&mi=&kc=&mc=`.
- **19 testes automáticos** do núcleo de cálculo e leitura.

## Próximos passos recomendados

1. Hospedar também fora do claude.ai (GitHub Pages) com service worker, para funcionar sem sinal.
2. Coletar textos reais de ofertas (Uber e 99) e transformar cada um em teste.
3. Metas por horário (madrugada, pico) e por categoria.

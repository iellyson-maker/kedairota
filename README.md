# Kedai Rota

App web pessoal que diz se a corrida da Uber ou da 99 vale a pena: lucro real, R$/km, lucro por hora e o valor a partir do qual a corrida passaria a valer.

## Como mandar a oferta

- **Atalho do iPhone (texto):** abra com `?t=<texto da oferta>`.
- **Atalho do iPhone (números):** `?v=14,80&ki=1,3&mi=4&kc=7,9&mc=16`. Os campos são: valor, km até o passageiro, min até o passageiro, km da corrida, min da corrida. Também aceita `#` no lugar de `?`.
- **Colar:** cole o texto da oferta na tela.
- **Print:** quando aberto pelo Claude, o botão "Enviar print" lê a imagem.

Depois do veredito, toque em **Aceitei** ou **Recusei** para montar o resumo do dia e acompanhar a meta diária.

## Testes

```bash
node --test tests/core.test.mjs
```

O núcleo de cálculo e leitura fica no bloco `<script id="kr-core">` do `index.html`. Ele não mexe na tela, então os testes rodam direto no Node.

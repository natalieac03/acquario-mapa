# Montserrat, hospedada aqui dentro

Os quatro `.woff2` desta pasta são a Montserrat **variável** (eixo `wght`),
baixada de `fonts.gstatic.com` (release v31 do Google Fonts) e servida pelo
próprio bundle. Nada é pedido a `fonts.googleapis.com` em tempo de execução:
a tela não pode depender de rede externa para ter tipografia.

| arquivo | estilo | subconjunto |
| --- | --- | --- |
| `montserrat-latin.woff2` | normal | `latin` |
| `montserrat-latin-ext.woff2` | normal | `latin-ext` |
| `montserrat-italic-latin.woff2` | itálico | `latin` |
| `montserrat-italic-latin-ext.woff2` | itálico | `latin-ext` |

**Por que variável e não três pesos estáticos.** O CSS do produto pede oito
pesos diferentes (400, 500, 600, 650, 700, 750, 800 e 850). Com faces
estáticas, 650 viraria 700 e 850 viraria 700 — o desenho perderia degraus que
alguém escolheu. O arquivo variável entrega a faixa inteira sem baixar um byte
a mais: são DOIS arquivos por estilo, não oito.

**Por que o itálico também.** O `:root` declara `font-synthesis: none`, e o
projeto usa itálico de verdade em doze regras. Sem a face itálica, esse texto
sairia em pé — a marcação continuaria dizendo "itálico" e a tela não mostraria
nada.

**Por que `latin-ext` também.** O produto é pt-BR e o `latin` já cobre a
acentuação portuguesa; `latin-ext` só é baixado se algum caractere daquela
faixa aparecer (nome próprio estrangeiro numa lista vinda do warehouse, por
exemplo). Pelo `unicode-range`, quem nunca encontra esses caracteres nunca
paga por eles.

Licença: SIL Open Font License 1.1 — texto integral em `OFL.txt`.

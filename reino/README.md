# Muralha

Jogo de estratégia para celular. Um líder ergue uma vila, monta um exército e derruba o reino rival. Feito com Vite, TypeScript e Three.js, e empacotado para Android com Capacitor 8.

## Como se joga

- **Líder:** anda com o dedo. Colhe, caça e luta sozinho quando chega perto.
- **Recursos:** comida, madeira, pedra e ouro. O líder carrega nas costas e guarda no centro da vila.
- **Placas:** fique em cima para construir, treinar, evoluir ou melhorar.
- **Aldeões:** trabalham na fazenda, serraria, pedreira e mina. Em um ataque, se escondem no centro.
- **Construções:** casas, mercado, quartel, arquearia, estábulo, ferraria, oficina de cerco, castelo, torres e muralha.
- **Conserto:** leve madeira até uma ruína ou muralha de madeira. A muralha de pedra pede pedra.

### Eras

| Era | O que libera |
|---|---|
| Vilarejo | Começo da vila |
| Feudo | Pedra, arqueiros, muralha e torres |
| Castelo | Cavalaria, espadachins, ferraria e castelo |
| Império | Armas de cerco e soldados de elite |

### Triângulo das unidades

| Unidade | Vence | Perde para |
|---|---|---|
| Lanceiro | Cavalaria | Arqueiros |
| Arqueiro | Lanceiros | Cavalaria |
| Cavaleiro | Arqueiros | Lanceiros |

Espadachins vencem lanceiros e caem para arqueiros em grupo. Aríetes e catapultas derrubam construções e são fracos de perto.

### Ordem do exército

Um único botão. Cada toque troca a ordem: **Defender**, **Seguir**, **Atacar**.

### Ondas e reino rival

- O inimigo ataca em ondas. O aviso chega 20 segundos antes, com o lado e a dica de defesa.
- A tela mostra de onde eles vêm e quais unidades trazem.
- A partir da era Castelo, a ordem **Atacar** leva o exército aos acampamentos.
- Cada acampamento destruído fecha um lado, enfraquece as ondas e deixa um saque.
- Na era Império, o exército pode marchar até a fortaleza. Aríetes e catapultas causam o maior dano nela.
- Três vitórias folgadas seguidas, a partir da onda 10, chamam a batalha final. Ela também chega na onda 18.
- Vencer a batalha final deixa a fortaleza exposta.

### Regiões

| Região | Regra |
|---|---|
| Vale Verde | Sem regra especial |
| Serra Gelada | Fazendas rendem menos e há mais ouro. Fora da vila, o líder não recupera vida |
| Deserto do Sol | Árvores crescem devagar, fazendas rendem um pouco menos e há muito ouro |
| Terra do Vulcão | Inimigos mais rápidos, fazendas e árvores mais fracas e mais ouro |

### Vitória e derrota

- **Vitória:** a fortaleza cai. Você viaja para a próxima região e começa uma vila nova. Depois da quarta, o ciclo recomeça.
- **Derrota:** o centro da vila cai. O progresso é apagado.
- Se o líder cai, perde a carga e volta ao centro.

## Rodar no navegador

Precisa do Node 22 ou mais novo.

```bash
npm ci
npm run dev
```

Abra o endereço que aparecer no terminal. O celular, na mesma rede Wi-Fi, também pode abrir o endereço "Network".

`npm run build` gera o jogo inteiro em um único arquivo, `dist/index.html`.

## Gerar o APK

Precisa de JDK 21 e do Android SDK com Platform 36.

```bash
export ANDROID_HOME=/caminho/do/sdk
npm ci
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

O APK de teste sai em `android/app/build/outputs/apk/debug/app-debug.apk`. No Windows, use `gradlew.bat`. Para abrir no Android Studio, rode `npx cap open android`.

O ID do app é `com.muralha.app` e o progresso usa a chave `muralha`. Por isso ele convive com o jogo da pasta `jogo/` no mesmo aparelho.

## Onde está cada assunto

| Arquivo em `src/` | Assunto |
|---|---|
| `config.ts` | Regras, custos, posições e textos |
| `state.ts` | Formas dos dados e contas pequenas |
| `game.ts` | Estado do jogo, salvar, abrir e ordem das etapas |
| `main.ts` | Início, menus, gravação e laço de quadros |
| `economy.ts` | Estoque, carga, aldeões e mercado |
| `buildings.ts` | Placas, construções, muralhas, portões e eras |
| `leader.ts` | Movimento, colheita e luta do líder |
| `units.ts` | Soldados, ordens e movimento |
| `combat.ts` | Golpes, flechas, pedras e torres |
| `enemies.ts` | Ondas, avisos, acampamentos e fortaleza |
| `terrain.ts` | Chão, floresta, pedras, plantações e caça |
| `effects.ts` | Partículas, textos e itens que voam |
| `render.ts` | Desenho de cada quadro e câmera |
| `guide.ts` | Próximo passo sugerido (seta amarela) |
| `hud.ts`, `ui.ts` | Tudo que aparece por cima do mapa |
| `tutorial.ts` | Lições |
| `models.ts`, `models-buildings.ts`, `models-units.ts` | Arte 3D gerada por código |
| `icons.ts`, `audio.ts` | Ícones e sons |

## Ajustar a dificuldade

Tudo em `src/config.ts`:

- **Tempo:** `FIRST_CALM`, `CALM`, `WARN`, `FIGHT_MAX`.
- **Força das ondas:** `waveBudget` (tamanho) e `foePower` (vida e dano).
- **Batalha final:** `DOMINATE`, `DOMINATE_FROM`, `LAST_WAVE`.
- **Unidades:** `UNITS`, `TRAIN`, `ERA_UNIT`.
- **Economia:** `ERAS`, `ECO`, `WAR`, `YIELD`, `VILLAGER_COST`, `SELL`.
- **Defesa:** `CENTER_HP`, `WALL_HP`.
- **Acampamentos e fortaleza:** `CAMPS`, `CAMP_CUT`, `FORT`.
- **Regiões:** `BIOMES`.

## Arte

`arte/icone-frente.svg` e `arte/icone-fundo.svg` são as fontes do ícone. Se mudar os desenhos, gere de novo os PNGs em `android/app/src/main/res`.

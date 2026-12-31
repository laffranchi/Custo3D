# Lenha & Brasa

Jogo para celular em que um lenhador derruba árvores, enfrenta ursos e vende lenha e bifes no acampamento da vila. Feito com Vite, TypeScript e Three.js, e empacotado para Android com Capacitor 8.

## Rodar no navegador

Precisa do Node 22 ou mais novo.

```bash
npm install
npm run dev
```

Abra o endereço que aparecer no terminal. O celular, na mesma rede Wi-Fi, também pode abrir o endereço "Network".

`npm run build` gera o jogo inteiro em um único arquivo, `dist/index.html`.

## Gerar o APK

Precisa de:

- JDK 21
- Android SDK com Platform 36 e Build-Tools 35.0.0 (o Android Studio instala)
- `ANDROID_HOME` apontando para o SDK, ou `android/local.properties` com `sdk.dir=...`

```bash
npm install
npm run android:apk
```

O APK de teste sai em `android/app/build/outputs/apk/debug/app-debug.apk`. No Windows, rode `npm run android:sync` e depois `gradlew.bat assembleDebug` dentro da pasta `android`.

Para publicar na Play Store é preciso um pacote assinado (`.aab`): no Android Studio, use **Build > Generate Signed App Bundle or APK**.

## Abrir no Android Studio

Use o Android Studio Otter (2025.2.1) ou mais novo.

```bash
npm install
npm run android:sync
npx cap open android
```

Também dá para abrir a pasta `android` direto pelo Android Studio. Rode `npm run android:sync` sempre que mudar o código do jogo.

## Adicionar iOS (em um Mac)

Precisa do Xcode 26 ou mais novo.

```bash
npm install
npm install @capacitor/ios@^8
npm run build
npx cap add ios
npx cap open ios
```

No Xcode, ainda falta:

- travar a orientação em retrato;
- colocar o ícone e a tela de abertura (os desenhos estão em `arte/`);
- escolher a sua conta em **Signing & Capabilities**.

A vibração feita com `navigator.vibrate` não funciona no iOS. Para ter vibração no iPhone, use o plugin `@capacitor/haptics`.

Depois de mudar o jogo, rode `npm run build && npx cap sync ios`.

## Arte

`arte/icone-frente.svg` e `arte/icone-fundo.svg` são as fontes do ícone e da abertura. Se mudar os desenhos, gere de novo os PNGs em `android/app/src/main/res`.

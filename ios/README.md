# Regia för iPhone

En riktig iPhone-app (Swift, SwiftUI) som visar Regias sidor från webbplatsen
inuti en inbyggd flikrad. Inget byggs två gånger: sidorna kommer från den
publicerade sajten, och appen lägger till det som bara en app kan göra.

## Så hänger det ihop

- `Regia/AppConfig.swift`: sajtens adress (byt här när Regia får egen domän).
- `Regia/RootView.swift`: utan inloggning visas inloggningssidan utan flikrad.
  När en klubbsida öppnas skickar sajten personens meny, och de fyra första
  sidorna blir flikar (Liquid Glass på iOS 26, krymper när man scrollar ner).
  Resten ligger under **Mer**, med Inställningar och Mitt konto sist.
- `Regia/WebScreen.swift`: en webbvy per flik (fliken minns sin sida), dra ner
  för att ladda om, svep bakåt, länkar utanför Regia öppnas i Safari, filer
  (PDF, Excel) går till dela-menyn, "Ingen anslutning"-vy utan internet.
- Webbsidans del: `components/app-bridge.tsx`. Sajten känner igen appen på
  `RegiaApp/` i webbläsarens namn och skickar meddelanden till
  `window.webkit.messageHandlers.regia`:
  - `{ type: "menu", clubId, tabs, more }` personens sidor i egen ordning.
  - `{ type: "open", path }` en länk till en sida som hör till en annan flik.
  - `{ type: "page", path }` vilken sida som är öppen (inloggningssidan = utloggad).

## Köra appen

1. Installera Xcode (App Store) och öppna `ios/Regia.xcodeproj`.
2. Xcode › Settings › Accounts: logga in med ditt Apple-ID.
3. Klicka på projektet **Regia** › fliken *Signing & Capabilities* › välj ditt
   team under *Team*. Säger Xcode att paket-id:t `app.regiaclub.ios` är
   upptaget, byt det till något eget.
4. Välj en simulator (t.ex. iPhone 17) eller din iPhone (sladd) och tryck ▶.
   På en riktig iPhone: slå på Utvecklarläge under Inställningar › Integritet
   och säkerhet, och lita på utvecklaren under Inställningar › Allmänt ›
   VPN och enhetshantering.

Från Terminal (utan att öppna Xcode):

```sh
cd ios
xcodebuild -project Regia.xcodeproj -scheme Regia \
  -destination 'generic/platform=iOS Simulator' build
```

## Visa en annan sajt än den riktiga (förhandsversion)

Appen visar den riktiga sajten. Miljövariabeln `REGIA_BASE_URL` pekar den mot en annan
adress, till exempel en förhandsversion från Vercel eller en lokal server. Bara Xcode och
`simctl launch` kan sätta den, så en installerad app använder alltid den riktiga sajten.

- I Xcode: Product → Scheme → Edit Scheme… → Run → Arguments. Bocka i `REGIA_BASE_URL`
  (den pekar på PR 207:s förhandsversion och är avbockad från början).
- Från Terminal:

```sh
SIMCTL_CHILD_REGIA_BASE_URL=https://din-forhandsversion.vercel.app \
  xcrun simctl launch --terminate-running-process booted app.regiaclub.ios
```

Förhandsversioner på Vercel ligger bakom Vercels inloggning (Deployment Protection), och
den kan appen inte ta sig förbi. Stäng av skyddet för förhandsversioner i Vercel, eller
vänta tills PR:en är sammanfogad och använd den riktiga sajten.

## Nästa steg

- Pushnotiser för Notiser och Meddelanden (kräver Apple Developer Program).
- Logga in med Face ID.
- Universella länkar, så att länkar till Regia i mejl öppnas i appen.
- TestFlight och App Store (kräver Apple Developer Program, 99 USD per år).
- Sidor som görs helt inbyggda, en i taget, där det gör störst skillnad.

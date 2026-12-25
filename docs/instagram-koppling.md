# Koppla Marknadsföring till Instagram på riktigt

Marknadsföring fungerar i **testläge** tills den riktiga kopplingen finns. I testläget
publiceras ingenting på Instagram: inlägget markeras som publicerat i Regia och får tre
påhittade kommentarer att prova med. Sidorna, databasen och knapparna är desamma i
testläget och på riktigt, så bara själva kopplingen (`lib/marketing/connection.ts`)
byts ut.

Kopplingen använder Metas officiella **Instagram API with Instagram Login**. Den är
gratis. Instagram-kontot behöver ingen Facebooksida.

> Nycklar, lösenord och koder skickas aldrig i chatten eller läggs i koden. De skrivs
> in direkt i Vercel (miljövariabler) och Supabase (Vault).

## Del 1. Det TJ gör (cirka 30 minuter)

### 1. Gör klubbens Instagram till ett professionellt konto

1. Öppna Instagram-appen och logga in på klubbens konto.
2. Gå till **Profil › ☰ › Konto­typ och verktyg › Byt till professionellt konto**.
3. Välj **Företag** (eller Kreatör). Det är gratis och kan ändras tillbaka.

### 2. Skapa ett Meta-utvecklarkonto

1. Gå till <https://developers.facebook.com> och logga in med ditt eget Facebook-konto.
2. Klicka **Kom igång** och följ stegen (bekräfta telefonnummer och e-post).

### 3. Skapa appen "Regia" hos Meta

1. I <https://developers.facebook.com/apps> klickar du **Skapa app**.
2. Välj användningsfallet **Hantera meddelanden och innehåll på Instagram**.
3. Ge appen namnet **Regia** och fyll i din e-postadress.
4. Under **Instagram › API-konfiguration med Instagram-inloggning**:
   - Lägg till behörigheterna `instagram_business_basic`,
     `instagram_business_content_publish`, `instagram_business_manage_comments` och
     `instagram_business_manage_insights` (för Statistik).
   - Under **Inloggning med Instagram** lägger du till omdirigeringsadressen
     `https://club-player-assessment.vercel.app/api/instagram/callback`.
5. Under **Appinställningar › Grundläggande**: lägg till länken till integritetspolicyn
   `https://club-player-assessment.vercel.app/integritet` och en ikon (1024 × 1024).

### 4. Lägg till Solna FC:s Instagram som testare

Så länge Meta inte har granskat appen kan bara konton som är tillagda som testare
kopplas. Det räcker för att Solna FC ska kunna använda det på riktigt.

1. I appen: **Applägen › Roller › Instagram-testare › Lägg till** och skriv klubbens
   Instagram-namn.
2. Logga in på klubbens Instagram på datorn, gå till **Inställningar › Appar och
   webbplatser › Testarinbjudningar** och godkänn inbjudan.

### 5. Lägg in appens nycklar i Vercel

1. Öppna appen hos Meta, **Instagram › API-konfiguration**, och kopiera
   **Instagram-appens id** och **Instagram-appens hemlighet**.
2. I Vercel: projektet **club-player-assessment › Settings › Environment Variables**.
   Lägg till `INSTAGRAM_APP_ID` och `INSTAGRAM_APP_SECRET` för Production.
3. Säg till i tråden att det är klart, utan att skicka värdena.

## Del 2. Det Claude bygger sedan

- Knappen **Koppla Instagram** under Marknadsföring, som skickar till Instagrams
  inloggning och tar emot svaret på `/api/instagram/callback`.
- Kontots nyckel sparas krypterad i Supabase Vault, som FOGIS-nyckeln under Tabell.
  Den förnyas automatiskt innan den går ut (efter 60 dagar).
- `instagramConnection` i `lib/marketing/connection.ts`: publicera bild, karusell,
  reel och story, hämta kommentarer, svara och dölja, och hämta siffrorna till
  Statistik (likes, kommentarer, delningar, sparade, nådde, visningar). En storys
  siffror finns bara under dess 24 timmar, så de hämtas innan den försvinner.
- Ett jobb som publicerar planerade inlägg på minuten (Vercel Cron), i stället för när
  någon öppnar sidan.
- Bilderna lämnas till Instagram via en länk som lever en kort stund, så de behöver
  inte vara offentliga.

## Del 3. När andra klubbar ska kunna koppla sina konton

Då måste Meta granska appen. Det tar ofta 1–4 veckor och nekas ofta första gången.

1. **Verifiera företaget** bakom Regia i Metas affärsinställningar (organisationsnummer,
   adress och ett dokument som visar företaget).
2. **Åtkomstverifiering** som teknikleverantör: ett formulär om hur Regia hjälper andra
   klubbar. Svar brukar komma inom 5 dagar.
3. **Appgranskning**: en inspelad film per behörighet som visar hur den används i Regia,
   steg-för-steg-instruktioner och ett testkonto för granskaren. Claude kan förbereda
   filmerna och texterna.

## Det som Instagram inte tillåter via kopplingen

- Instagrams egna filter, musik och butikstaggar.
- Andra bildformat än JPEG (Regia gör om bilderna automatiskt).
- Fler än cirka 100 inlägg per dygn och konto.
- Alt-text på reels och stories.

## Källor

- [Meta: publicera innehåll](https://developers.facebook.com/docs/instagram-platform/content-publishing/)
- [Meta: appgranskning](https://developers.facebook.com/documentation/instagram-platform/app-review)
- [Meta: åtkomstverifiering](https://developers.facebook.com/docs/development/release/access-verification/)

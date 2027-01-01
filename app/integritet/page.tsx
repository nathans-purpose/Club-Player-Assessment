import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: `Integritet – ${APP_NAME}` };

// A short privacy notice (spec §8). Open to everyone, signed in or not.
export default function PrivacyPage() {
  return (
    <LegalPage title={t("privacy.title", "Så hanteras personuppgifter")}>
      <LegalSection title={t("privacy.controller", "Vem som ansvarar")}>
        <p>
          {t(
            "privacy.controller.body",
            "Varje klubb som använder appen är personuppgiftsansvarig för uppgifterna om sina spelare och ledare. Appen behandlar uppgifterna för klubbens räkning, som personuppgiftsbiträde. Frågor om en spelares uppgifter ställs till klubben.",
          )}
        </p>
      </LegalSection>
      <LegalSection title={t("privacy.what", "Vilka uppgifter som sparas")}>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>{t("privacy.what.leaders", "Om ledare: namn, e-postadress och vilken roll de har i klubben.")}</li>
          <li>
            {t(
              "privacy.what.players",
              "Om spelare: namn, tröjnummer, lagdel och födelseår, och om klubben vill antal matcher, mål, assist, gula kort och kontraktets sista år.",
            )}
          </li>
          <li>
            {t("privacy.what.assessments", "Ledarnas bedömningar: betyg, positioner, träningsnärvaro och kommentarer.")}
          </li>
          <li>
            {t(
              "privacy.what.season",
              "Säsongsplanering: var ledarna tror att varje spelare passar in nästa säsong, och namn, klubb och position på spelare utanför klubben som ledarna vill värva. Inga kontaktuppgifter.",
            )}
          </li>
          <li>
            {t(
              "privacy.what.staff",
              "Matcher och fys: vilka som spelade, minuter och matchbetyg, träningsfrånvaro, fysiska betyg 1–10, om spelaren är spelbar, begränsad eller ej spelbar och ungefär när spelaren är tillbaka.",
            )}
          </li>
          <li>
            {t(
              "privacy.what.health",
              "Skador och sjukdom: vilken typ av skada eller sjukdom, sida, datum och en kort anteckning. Inga diagnoser från vården och inga journaler.",
            )}
          </li>
          <li>
            {t(
              "privacy.what.scouting",
              "Scouting: namn, födelseår, klubb, position och fot på spelare i andra klubbar, och scouternas bedömningar. Inga kontaktuppgifter. Avslutade spelare flyttas till ett arkiv efter 12 månader och raderas två år efter att de avslutades.",
            )}
          </li>
          <li>
            {t(
              "privacy.what.opponents",
              "Motståndarrapporter: vad scouten noterade om ett motståndarlag under en match, med tröjnummer och korta noteringar, aldrig namn. Bara rekryteringsteamet, tränare, sportchef och admins ser dem. Raderas 12 månader efter matchen.",
            )}
          </li>
        </ul>
        <p>
          {t(
            "privacy.what.not",
            "Appen sparar inga foton av spelare, inga fullständiga födelsedatum (bara året) och inga personnummer. Spelare har inga konton och ser aldrig bedömningarna.",
          )}
        </p>
      </LegalSection>
      <LegalSection id="halsa" title={t("privacy.health", "Skador och sjukdom")}>
        <p>
          {t(
            "privacy.health.body",
            "Uppgifter om skador och sjukdom är hälsouppgifter, som dataskyddsförordningen (GDPR) skyddar extra. Klubbens medicinskt ansvariga fyller i dem, och bara de ser vad det är; tränare, styrelse och administratörer ser bara om spelaren är spelbar och ungefär när hen är tillbaka. Klubben ansvarar för att informera spelarna, och vårdnadshavare för spelare under 18, och för att ha en rättslig grund för uppgifterna. Den som vill få sina skadeuppgifter raderade säger till klubben, och de raderas direkt. Annars raderas en skada 12 månader efter att spelaren är tillbaka. Tiderna som appen föreslår är ungefärliga och ersätter inte en bedömning från vården.",
          )}
        </p>
      </LegalSection>
      <LegalSection title={t("privacy.why", "Varför")}>
        <p>
          {t(
            "privacy.why.body",
            "Uppgifterna används bara för att klubbens ledare tillsammans ska kunna bedöma spelarna och planera träning och laguttagning. Den rättsliga grunden bestämmer klubben, oftast berättigat intresse.",
          )}
        </p>
      </LegalSection>
      <LegalSection title={t("privacy.who", "Vem som ser vad")}>
        <p>
          {t(
            "privacy.who.body",
            "Bara klubbens ledare och administratörer ser klubbens uppgifter. En ledares utkast syns bara för ledaren själv tills det skickas in. Ingen i en annan klubb kan se något.",
          )}
        </p>
      </LegalSection>
      <LegalSection title={t("privacy.where", "Var uppgifterna finns")}>
        <p>
          {t(
            "privacy.where.body",
            "Uppgifterna lagras inom EU. När en klubb läser in en spellista eller en grafisk profil skickas filen till en AI-tjänst som läser den, och filen raderas direkt efteråt.",
          )}
        </p>
      </LegalSection>
      <LegalSection title={t("privacy.rights", "Rättigheter")}>
        <p>
          {t(
            "privacy.rights.body",
            "Spelare, vårdnadshavare och ledare har rätt att få veta vad som finns sparat och att få det rättat eller raderat. Klubbens administratörer kan exportera all klubbens data och radera en spelare eller hela klubben under Inställningar, Data och integritet. Varje ledare kan själv radera sitt konto under Mitt konto; då tas namn, e-postadress, medlemskap, egna bedömningar, felanmälningar och meddelanden till Regia bort för gott. Den som är missnöjd kan vända sig till Integritetsskyddsmyndigheten (IMY).",
          )}
        </p>
      </LegalSection>
      <LegalSection id="kontakt" title={t("privacy.contact", "Kontaktformuläret på startsidan")}>
        <p>
          {t(
            "privacy.contact.body",
            "Den som skriver till oss via kontaktformuläret lämnar namn, e-postadress, förening och ett meddelande. Uppgifterna används bara för att svara och för att bestämma om föreningen ska få börja använda Regia. Bara de som driver Regia kan läsa dem, och de raderas när ärendet är avslutat, senast efter 12 månader. Här är vi själva personuppgiftsansvariga, och den rättsliga grunden är berättigat intresse. Den som vill få sina uppgifter raderade tidigare kan skriva det i ett nytt meddelande.",
          )}
        </p>
      </LegalSection>
      <LegalSection id="felanmalan" title={t("privacy.errorReports", "Felanmälan")}>
        <p>
          {t(
            "privacy.errorReports.body",
            "Den som skickar en felanmälan med den röda knappen bredvid loggan skickar sitt namn, sin förening, sidan hen var på, webbläsare och skärmstorlek, fel som sidan visade och det hen skriver. Den som tar en skärmbild ser och beskär den innan den skickas; den kan visa det som syntes på sidan, till exempel spelare. Bara de som driver Regia kan läsa felanmälningar, inte klubben. De används bara för att rätta fel och raderas när felet är åtgärdat, senast efter 12 månader.",
          )}
        </p>
      </LegalSection>
      <LegalSection id="matning" title={t("privacy.usage", "Besök och användning")}>
        <p>
          {t(
            "privacy.usage.body",
            "Regia räknar besök på den öppna hemsidan utan kakor och utan att spara något i din webbläsare. En besökare känns igen under ett dygn med en kod som görs av adress och webbläsare och en nyckel som byts varje dag; adressen sparas aldrig. Vi sparar sidan, varifrån du kom, om det är mobil eller dator, land och ungefär hur länge sidan syntes.",
          )}
        </p>
        <p>
          {t(
            "privacy.usage.app",
            "Inne i appen räknas vilka sidor som öppnas, på vilken sorts enhet, hur länge de syns och hur ofta i-texterna läses, tillsammans med vilken roll personen har. De som driver Regia ser bara summor per roll och sida, aldrig vad en viss person har gjort. Det används för att förstå vad som behöver bli bättre. Uppgifterna raderas efter två år.",
          )}
        </p>
      </LegalSection>
      <LegalSection id="regia-besok" title={t("privacy.supportVisits", "När Regia hjälper till")}>
        <p>
          {t(
            "privacy.supportVisits.body",
            "De som driver Regia kan gå in i en förening för att hjälpa till, till exempel med inställningar, roller eller truppen. De blir då tillfälligt admin i högst två timmar. Skador och sjukdom, styrelsens delar och meddelanden är alltid stängda för dem. Föreningens admins ser varje besök under Inställningar.",
          )}
        </p>
      </LegalSection>
      <LegalSection id="regia-meddelanden" title={t("privacy.regiaMessages", "Meddelanden från Regia")}>
        <p>
          {t(
            "privacy.regiaMessages.body",
            "De som driver Regia kan skriva till dig i Meddelanden, till exempel om en felanmälan eller en fråga. De ser ditt namn och vilka föreningar du är med i, aldrig din e-postadress. Du kan svara så länge ärendet är öppet. Bara du och Regias administratörer läser samtalet, och stängda ärenden raderas efter 12 månader.",
          )}
        </p>
      </LegalSection>
      <LegalSection title={t("privacy.retention", "Hur länge")}>
        <p>
          {t(
            "privacy.retention.body",
            "Uppgifterna finns kvar tills klubben raderar dem. Klubben bör radera spelare som har lämnat och bedömningar som inte längre behövs.",
          )}
        </p>
      </LegalSection>
    </LegalPage>
  );
}

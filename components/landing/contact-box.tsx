import Link from "next/link";
import { ContactForm } from "./contact-form";
import { t } from "@/lib/i18n";

/** The contact form in its glass box with the privacy line under it: on the start page and on Så fungerar det. */
export function ContactBox() {
  return (
    <div className="flex w-full max-w-xl flex-col gap-4">
      <div className="glass rounded-2xl p-4 sm:p-6">
        <ContactForm
          copy={{
            name: t("landing.contact.name", "Namn"),
            email: t("landing.contact.email", "E-post"),
            club: t("landing.contact.club", "Förening"),
            clubHint: t("landing.contact.clubHint", "Gärna med laget, till exempel Exempel IF P15."),
            message: t("landing.contact.message", "Vad vill ni använda Regia till?"),
            messageHint: t(
              "landing.contact.messageHint",
              "Till exempel nivå, hur många ledare ni är och vad ni vill få bättre koll på.",
            ),
            send: t("landing.contact.send", "Skicka"),
            sending: t("landing.contact.sending", "Skickar …"),
            sent: t("landing.contact.sent", "Tack! Vi har fått ditt meddelande och hör av oss."),
          }}
        />
      </div>
      <p className="px-1 text-sm text-muted">
        {t(
          "landing.contact.privacy",
          "Vi använder uppgifterna bara för att svara dig och raderar dem när ärendet är klart.",
        )}{" "}
        <Link href="/integritet#kontakt" className="font-medium text-primary-ink underline">
          {t("landing.contact.privacyLink", "Integritet")}
        </Link>
      </p>
    </div>
  );
}

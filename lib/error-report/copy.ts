import { t } from "@/lib/i18n";
import type { ReportCopy } from "@/components/error-report/report-button";

/** Felanmälan's texts, through t() so a club's text overrides apply. */
export function errorReportCopy(): ReportCopy {
  return {
    button: t("report.button", "Felanmälan"),
    title: t("report.title", "Felanmälan"),
    message: t("report.message", "Vad blev fel?"),
    placeholder: t("report.placeholder", "Till exempel: knappen Spara gör ingenting."),
    takeShot: t("report.takeShot", "Ta skärmbild"),
    taking: t("report.taking", "Tar skärmbild …"),
    retake: t("report.retake", "Ta om"),
    removeShot: t("report.removeShot", "Ta bort bilden"),
    shotAlt: t("report.shotAlt", "Skärmbilden som skickas med"),
    shotFailed: t("report.shotFailed", "Skärmbilden gick inte att ta. Du kan skicka utan bild."),
    found: t("report.found", "{count} fel upptäcktes på sidan"),
    foundOne: t("report.foundOne", "1 fel upptäcktes på sidan"),
    sentWith: t("report.sentWith", "Går bara till Regias administratörer, med sidan du är på och vilken webbläsare du använder."),
    send: t("report.send", "Skicka"),
    sending: t("report.sending", "Skickar …"),
    sent: t("report.sent", "Tack! Felanmälan är skickad till Regias administratörer."),
    empty: t("report.empty", "Skriv vad som blev fel eller ta en skärmbild."),
    failed: t("report.failed", "Det gick inte att skicka. Försök igen."),
    limited: t("report.limited", "Du har skickat många felanmälningar den senaste timmen. Vänta en stund."),
    close: t("common.close", "Stäng"),
    adminLink: t("report.adminLink", "Alla felanmälningar"),
    pickArea: t("report.pickArea", "Dra över det du vill visa"),
    wholePage: t("report.wholePage", "Hela sidan"),
    cancel: t("common.cancel", "Avbryt"),
    pen: t("report.pen", "Rita"),
    box: t("report.box", "Ram"),
    arrow: t("report.arrow", "Pil"),
    undo: t("report.undo", "Ångra"),
    done: t("report.done", "Klar"),
    colour: t("report.colour", "Färg"),
    red: t("report.red", "Röd"),
    yellow: t("report.yellow", "Gul"),
  };
}

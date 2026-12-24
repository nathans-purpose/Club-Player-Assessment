import "server-only";
import type { FeaturePickerCopy } from "@/components/feature-picker";
import { t } from "@/lib/i18n";
import { CLUB_FEATURES, FEATURE_COPY, type ClubFeature } from "./features";

/** The texts for the feature picker, through t() so a club's own wording applies. */
export function featurePickerCopy(): FeaturePickerCopy {
  const features = Object.fromEntries(
    CLUB_FEATURES.map((f) => [
      f,
      {
        title: t(`features.${f}.title`, FEATURE_COPY[f].title),
        who: t(`features.${f}.who`, FEATURE_COPY[f].who),
        body: t(`features.${f}.body`, FEATURE_COPY[f].body),
        menuLabel: t(`nav.menu.${f}`, FEATURE_COPY[f].menuLabel),
      },
    ]),
  ) as Record<ClubFeature, FeaturePickerCopy["features"][ClubFeature]>;
  return {
    features,
    selected: t("features.legend", "Funktioner klubben använder"),
    core: t("features.core", "Alltid med: Hem, Notiser, Trupp och Identitet"),
    coreBody: t(
      "features.coreBody",
      "Spelarbedömningen, lagbilden och er identitet är grunden och finns i alla klubbar.",
    ),
    preview: t("features.preview", "Så kan er Hem se ut"),
    previewHint: t("features.previewHint", "Bocka i och ur för att se skillnaden"),
    example: t("features.example", "exempel"),
    menu: {
      home: t("nav.menu.home", "Hem"),
      notices: t("nav.menu.notices", "Notiser"),
      squad: t("nav.menu.squad", "Trupp"),
      playingIdea: t("nav.menu.playingIdea", "Identitet"),
      clubGroup: t("nav.clubGroup", "Klubben"),
    },
    cards: {
      squad: t("home.squad.title", "Truppen"),
      pitch: t("home.pitch.title", "Planen"),
      club: t("home.club.title", "Klubben"),
    },
    save: t("common.save", "Spara"),
    saving: t("common.saving", "Sparar …"),
    saved: t("features.saved", "Sparat. Menyn och Hem visar nu det ni har valt."),
  };
}

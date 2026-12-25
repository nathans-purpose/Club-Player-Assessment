/** "EIF" for Exempelklubben IF: the letters shown in the phone when the club has no crest. */
export function clubInitials(name: string): string {
  const words = name.split(/[\s-]+/).filter(Boolean);
  const letters = words.length > 1 ? words.map((w) => w[0]).join("") : name.slice(0, 3);
  return letters.slice(0, 3).toUpperCase();
}

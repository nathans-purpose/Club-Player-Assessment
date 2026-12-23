// Limits of the start page's contact form; the database checks the same.
export const CONTACT_LIMITS = { name: 80, email: 254, club: 120, message: 2000 } as const;

/** Forms sent faster than this after the page loaded are taken for bots. */
export const CONTACT_MIN_FILL_MS = 3000;

export type ContactField = keyof typeof CONTACT_LIMITS;

export type ContactInput = Record<ContactField, string>;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Field errors in Swedish, or an empty object when the input is fine. */
export function validateContact(input: ContactInput): Partial<Record<ContactField, string>> {
  const errors: Partial<Record<ContactField, string>> = {};
  if (!input.name) errors.name = "Skriv ditt namn.";
  else if (input.name.length > CONTACT_LIMITS.name) errors.name = `Högst ${CONTACT_LIMITS.name} tecken.`;
  if (!EMAIL.test(input.email) || input.email.length > CONTACT_LIMITS.email)
    errors.email = "Skriv en giltig e-postadress.";
  if (!input.club) errors.club = "Skriv vilken förening du representerar.";
  else if (input.club.length > CONTACT_LIMITS.club) errors.club = `Högst ${CONTACT_LIMITS.club} tecken.`;
  if (!input.message) errors.message = "Berätta kort vad ni vill.";
  else if (input.message.length > CONTACT_LIMITS.message)
    errors.message = `Högst ${CONTACT_LIMITS.message} tecken.`;
  return errors;
}

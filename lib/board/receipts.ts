// Receipts on Ekonomi's entries: a photo from the phone, a picture or a PDF,
// kept in the private bucket finance-receipts under <club_id>/<year>/.
// Shared by the browser (to get a file ready) and the server (to check it).

export const RECEIPT_BUCKET = "finance-receipts";
/** The bucket's limit; photos are shrunk to JPEG first, so only large PDFs meet it. */
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
export const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type ReceiptType = (typeof RECEIPT_TYPES)[number];

/** For the file field: the phone offers its camera and its pictures, the computer pictures and PDFs. */
export const RECEIPT_ACCEPT = "image/*,application/pdf,.pdf";

export function isReceiptType(value: unknown): value is ReceiptType {
  return typeof value === "string" && (RECEIPT_TYPES as readonly string[]).includes(value);
}

/** Storage path for a receipt: `<clubId>/<year>/<random>.<ext>`. The original file name is not kept. */
export function receiptPath(clubId: string, year: number, id: string, type: ReceiptType): string {
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[type];
  return `${clubId}/${year}/${id}.${ext}`;
}

/** True when a path the browser sends back lies in the club's own folder and looks like one of ours. */
export function isOwnReceiptPath(clubId: string, year: number, path: unknown): path is string {
  return typeof path === "string" && new RegExp(`^${clubId}/${year}/[0-9a-f-]{36}\\.(jpg|png|webp|pdf)$`).test(path);
}

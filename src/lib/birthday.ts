/**
 * Birthdays follow the IST calendar day, matching the rest of the product.
 * dateOfBirth is stored as a calendar date (YYYY-MM-DD), so only month and day matter.
 */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function isBirthdayToday(
  dateOfBirth: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!dateOfBirth) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateOfBirth);
  if (!match) return false;

  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  return ist.getUTCMonth() + 1 === month && ist.getUTCDate() === day;
}

function titleWord(word: string): string {
  return word
    .split("-")
    .map((part) =>
      part
        ? part.charAt(0).toLocaleUpperCase() + part.slice(1).toLocaleLowerCase()
        : part,
    )
    .join("-");
}

/** First name, in sentence case, so a stored "TUSHAR D SHEKOKAR" greets as "Tushar". */
export function birthdayFirstName(fullName?: string | null): string | null {
  const first = fullName?.trim().split(/\s+/)[0];
  if (!first) return null;
  return titleWord(first);
}

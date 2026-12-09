import type { Article } from "@/data/content";

const MONTHS: Record<string, number> = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};

export const dateValue = (date: string) => {
  const isoTimestamp = Date.parse(date);
  if (!Number.isNaN(isoTimestamp) && /^\d{4}-\d{2}-\d{2}/.test(date)) {
    return isoTimestamp;
  }
  const [day, month, year] = date.split(" ");
  const monthIndex = MONTHS[month?.toLowerCase() ?? ""];
  if (!day || monthIndex === undefined || !year) return 0;
  return Date.UTC(Number(year), monthIndex, Number(day));
};

export const newestFirst = (items: Article[]) =>
  [...items].sort((a, b) => dateValue(b.published_at || b.date) - dateValue(a.published_at || a.date));

export const readingTime = (body: string) => Math.max(1, Math.ceil(body.trim().split(/\s+/).filter(Boolean).length / 210));

export const truncateWords = (text: string, maxWords = 50): string => {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  return `${words.slice(0, maxWords).join(" ")}…`;
};

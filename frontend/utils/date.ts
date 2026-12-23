export const formatLocalDate = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const DAY_MS = 24 * 60 * 60 * 1000;
// Salons run on Indian time, whatever zone the phone is set to. India has one
// zone and no daylight saving, so a fixed shift is enough.
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The date in India at this moment, such as "2026-12-27". */
export const indiaToday = (now: number): string =>
    new Date(now + INDIA_OFFSET_MS).toISOString().slice(0, 10);

/** Today in India, or so many days later: getIndiaDay(1) is tomorrow. */
export const getIndiaDay = (days = 0): string => indiaToday(Date.now() + days * DAY_MS);

/** The moment when clocks in India show this date and time. */
export const indiaMoment = (date: string, time: string): number =>
    Date.parse(`${date}T${time}:00+05:30`);

/** This date and the ones after it. */
export const listDays = (from: string, count: number): string[] =>
    Array.from({ length: count }, (_, i) =>
        new Date(Date.parse(`${from}T00:00:00Z`) + i * DAY_MS).toISOString().slice(0, 10),
    );

/** "2026-12-24" as that calendar day on this phone; a time behind it is ignored. */
export const parseDay = (day?: string | null): Date | null => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day || '');
    if (!match) return null;
    const [, year, month, date] = match.map(Number);
    const parsed = new Date(year, month - 1, date);
    return parsed.getMonth() === month - 1 ? parsed : null;
};

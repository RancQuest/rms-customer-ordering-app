import type { AvailabilityWindow } from '@/types/api';

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first on screen
const DAY_MIN = 24 * 60;
const WEEK_MIN = 7 * DAY_MIN;

/** "08:00" → "8 AM", "17:30" → "5:30 PM". */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

const range = (w: AvailabilityWindow) => `${formatTime(w.startTime)} – ${formatTime(w.endTime)}`;

/** "Mon–Fri 8 AM – 11 AM · Sat, Sun 9 AM – 12 PM"; null when the menu has no hours (served all the time). */
export function summarizeHours(windows?: AvailabilityWindow[]): string | null {
  if (!windows?.length) return null;
  const byDay = new Map<number, string>();
  for (const d of WEEK) {
    const r = windows.filter((w) => w.dayOfWeek === d).sort((a, b) => a.startTime.localeCompare(b.startTime)).map(range);
    if (r.length) byDay.set(d, r.join(', '));
  }
  const groups: { days: number[]; hours: string }[] = [];
  for (const d of WEEK) {
    const hours = byDay.get(d);
    if (!hours) continue;
    const last = groups[groups.length - 1];
    if (last && last.hours === hours && last.days[last.days.length - 1] === WEEK[WEEK.indexOf(d) - 1]) last.days.push(d);
    else groups.push({ days: [d], hours });
  }
  if (groups.length === 1 && groups[0].days.length === 7) return `Every day ${groups[0].hours}`;
  return groups
    .map((g) => `${g.days.length >= 3 ? `${DAY_SHORT[g.days[0]]}–${DAY_SHORT[g.days[g.days.length - 1]]}` : g.days.map((d) => DAY_SHORT[d]).join(', ')} ${g.hours}`)
    .join(' · ');
}

function minutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** The window as minute ranges within a week (Sunday 00:00 = 0); overnight windows wrap. */
function intervals(w: AvailabilityWindow): [number, number][] {
  const from = w.dayOfWeek * DAY_MIN + minutes(w.startTime);
  let length = minutes(w.endTime) - minutes(w.startTime);
  if (length <= 0) length += DAY_MIN;
  const to = from + length;
  return to <= WEEK_MIN ? [[from, to]] : [[from, WEEK_MIN], [0, to - WEEK_MIN]];
}

/** Where to read the restaurant's local time from. */
export interface RestaurantClock {
  timeZone?: string;
  /** Current offset from UTC by the server's time-zone data; preferred over the browser's zone rules. */
  utcOffsetMinutes?: number | null;
}

/** Minute of the week (Sunday 00:00 = 0) right now in the restaurant's local time. */
export function weekMinuteIn({ timeZone, utcOffsetMinutes }: RestaurantClock, now: Date): number {
  if (typeof utcOffsetMinutes === 'number') {
    const local = new Date(now.getTime() + utcOffsetMinutes * 60_000);
    return local.getUTCDay() * DAY_MIN + local.getUTCHours() * 60 + local.getUTCMinutes();
  }
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', { timeZone: timeZone || 'America/Vancouver', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Vancouver', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '0';
  return DAY_SHORT.indexOf(get('weekday')) * DAY_MIN + Number(get('hour')) * 60 + Number(get('minute'));
}

const clockTime = (weekMinute: number) => {
  const m = ((weekMinute % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return formatTime(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
};

export interface OpenState {
  open: boolean;
  /** "Open now until 11 AM", "Opens today at 5 PM", "Opens tomorrow at 8 AM", "Opens Monday at 8 AM", or "Served all day". */
  label: string;
}

/** Whether a menu is being served at this moment, and when it closes or next opens. */
export function openState(windows: AvailabilityWindow[] | undefined, clock: RestaurantClock, now: Date): OpenState {
  if (!windows?.length) return { open: true, label: 'Served all day' };
  const nowMin = weekMinuteIn(clock, now);
  const all = windows.flatMap(intervals);
  const current = all.find(([from, to]) => nowMin >= from && nowMin < to);
  if (current) {
    // A window ending at the end of the week may continue in a wrapped piece; show the real end.
    const end = current[1] === WEEK_MIN ? (all.find(([from]) => from === 0)?.[1] ?? 0) + WEEK_MIN : current[1];
    return { open: true, label: `Open now until ${clockTime(end)}` };
  }
  let best = Infinity;
  for (const [from] of all) best = Math.min(best, (from - nowMin + WEEK_MIN) % WEEK_MIN);
  if (!Number.isFinite(best)) return { open: false, label: 'Not served right now' };
  const at = nowMin + best;
  const daysAhead = Math.floor(at / DAY_MIN) - Math.floor(nowMin / DAY_MIN);
  const day = DAY_LONG[Math.floor((at % WEEK_MIN) / DAY_MIN)];
  const when = daysAhead === 0 ? 'today' : daysAhead === 1 ? 'tomorrow' : day;
  return { open: false, label: `Opens ${when} at ${clockTime(at)}` };
}

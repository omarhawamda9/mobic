/** Best scores and Daily Challenge history, kept on this device only. */
const KEY = "mobic.games.v1";

interface Store {
  best: Record<string, number>;
  daily: Record<string, Record<string, { score: number; marks: boolean[] }>>;
}

const read = (): Store => {
  if (typeof window === "undefined") return { best: {}, daily: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { best: raw.best ?? {}, daily: raw.daily ?? {} };
  } catch {
    return { best: {}, daily: {} };
  }
};
const write = (s: Store) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked: scores are a nicety, never break the game */
  }
};

export const getBest = (game: string, subject: string): number | null => read().best[`${game}:${subject}`] ?? null;

/** Saves the value if it beats the old one. Returns true when it is a new best. */
export function submitBest(game: string, subject: string, value: number, lowerIsBetter = false): boolean {
  const s = read();
  const k = `${game}:${subject}`;
  const old = s.best[k];
  const better = old === undefined || (lowerIsBetter ? value < old : value > old);
  if (better) {
    s.best[k] = value;
    write(s);
  }
  return better;
}

/** Local calendar day, e.g. 2026-12-11. */
export const todayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const getDaily = (subject: string, day = todayKey()) => read().daily[day]?.[subject] ?? null;

export function saveDaily(subject: string, score: number, marks: boolean[], day = todayKey()) {
  const s = read();
  s.daily[day] = { ...(s.daily[day] ?? {}), [subject]: { score, marks } };
  // keep about three months of history
  const keep = Object.keys(s.daily).sort().slice(-90);
  s.daily = Object.fromEntries(keep.map((k) => [k, s.daily[k]]));
  write(s);
}

/** Consecutive days, ending today or yesterday, on which the student finished a Daily Challenge on any course. */
export function dailyStreak(): number {
  const days = new Set(Object.entries(read().daily).filter(([, v]) => Object.keys(v).length).map(([k]) => k));
  const d = new Date();
  if (!days.has(todayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(todayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

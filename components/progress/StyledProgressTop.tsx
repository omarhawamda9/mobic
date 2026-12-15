"use client";
import { inkOn } from "@/lib/designStyle";

const tint = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, var(--m-canvas))`;

/** Grade ladder: every grade a step, the estimate lit, the target marked. */
function Ladder({ order, lo, hi, target, fill, onFill, label }: { order: string[]; lo: string | null; hi: string | null; target: string | null; fill: string; onFill: string; label: string }) {
  const grades = order.filter((g) => g !== "U").slice().reverse();
  const a = hi ? order.indexOf(hi) : -1;
  const b = lo ? order.indexOf(lo) : -1;
  return (
    <ol className="flex items-end gap-1.5" aria-label="Grade ladder">
      {grades.map((g, i) => {
        const idx = order.indexOf(g);
        const lit = a >= 0 && idx <= b && idx >= a;
        const h = 28 + i * 14;
        return (
          <li key={g} className="flex flex-col items-center gap-1">
            {target === g && <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: label }}>Target</span>}
            <span className={`grid w-9 place-items-end pb-1.5 text-sm font-bold sm:w-14 ${"rounded-t-xl"}`} style={{ height: h, background: lit ? fill : "var(--m-track)", color: lit ? onFill : "var(--m-text)", outline: target === g ? `3px solid ${label}` : undefined, outlineOffset: 2 }}>
              <span className="w-full text-center">{g}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function StyledProgressTop({
  colour, courseName, grade, target, results, touched, total, pct,
}: {
  colour: string;
  courseName: string;
  grade: { ready: true; range: string; lo: string; hi: string; order: string[]; n: number } | { ready: false; have: number; need: number };
  target: string | null;
  results: number;
  touched: number;
  total: number;
  pct: number | null;
}) {
  const ink = inkOn(colour);
  const order = grade.ready ? grade.order : ["A*", "A", "B", "C", "D", "E", "U"];
  return (
    <section
      aria-label="Your grade"
      className="rounded-3xl px-6 py-7 sm:px-9"
      style={{ background: tint(colour, 12) }}
    >
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div>
          <p className="text-sm font-bold text-[color:var(--m-muted)]">{courseName} · {grade.ready ? "grade estimate" : "grade estimate (not enough yet)"}</p>
          <p className="mt-1 text-7xl font-bold leading-none tracking-tight text-[color:var(--m-heading)]">
            {grade.ready ? grade.range.replace(" to ", "–") : "–"}
          </p>
          <p className="mt-3 max-w-sm text-sm text-[color:var(--m-text)]">
            {"need" in grade ? `About ${grade.need} marked exam questions across a few topics unlock this. You have ${grade.have}.` : `From ${grade.n} exam-style results. A rough guide, not a prediction.`}
          </p>
        </div>
        <Ladder order={order} lo={grade.ready ? grade.lo : null} hi={grade.ready ? grade.hi : null} target={target} fill={colour} onFill={inkOn(colour)} label="var(--m-heading)" />
      </div>
      <dl className={`mt-8 grid grid-cols-3 gap-3 sm:gap-6 border-t pt-5 border-[color:var(--m-border)]`}>
        {[
          ["Topics", `${touched}/${total}`],
          ["Results", String(results)],
          ["Average", pct === null ? "–" : `${pct}%`],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs font-bold text-[color:var(--m-muted)]">{k}</dt>
            <dd className={`mt-1 font-bold tabular-nums leading-none text-[color:var(--m-heading)] text-2xl sm:text-3xl`}>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

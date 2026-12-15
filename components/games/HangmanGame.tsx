"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import GameShell, { useBackLabel, btn2, Loading, Result, useContent } from "./GameShell";
import { forTopic, loadGlossary, shuffled, type Term } from "@/lib/gameContent";
import { recordEvidence } from "@/lib/evidence";
import { getBest, submitBest } from "@/lib/gameStats";
import type { GameProps } from "./GameHost";

const WORDS = 8;
const LIVES = 6;
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

const isLetter = (c: string) => /[a-z]/i.test(c);

/** One more body part for each life lost. */
function Gallows({ lost }: { lost: number }) {
  return (
    <svg viewBox="0 0 120 130" className="h-32 w-28 shrink-0 text-[color:var(--m-text)]" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
      <path d="M10 125h100M30 125V10h55v18" stroke="var(--m-muted)" />
      {lost > 0 && <circle cx="85" cy="40" r="12" />}
      {lost > 1 && <path d="M85 52v34" />}
      {lost > 2 && <path d="M85 60 68 76" />}
      {lost > 3 && <path d="M85 60 102 76" />}
      {lost > 4 && <path d="M85 86 70 108" />}
      {lost > 5 && <path d="M85 86 100 108" />}
    </svg>
  );
}

export default function HangmanGame({ subject, courseName, onClose, topicId }: GameProps) {
  const backLabel = useBackLabel();
  const { data: terms, failed } = useContent(() => loadGlossary(subject), subject);
  const [deck, setDeck] = useState<Term[]>([]);
  const [i, setI] = useState(0);
  const [guessed, setGuessed] = useState<string[]>([]);
  const [lives, setLives] = useState(LIVES);
  const [results, setResults] = useState<{ term: Term; solved: boolean; lives: number }[]>([]);
  const [say, setSay] = useState("");
  const settled = useRef(false);

  const begin = useCallback(() => {
    if (!terms) return;
    const ok = forTopic(terms.filter((t) => t.term.length <= 26), topicId, 3, subject).items;
    setDeck(shuffled(ok).slice(0, WORDS));
    setI(0);
    setGuessed([]);
    setLives(LIVES);
    setResults([]);
    setSay("");
    settled.current = false;
  }, [terms, topicId]);
  useEffect(begin, [begin]);

  const word = deck[i]?.term ?? "";
  const letters = Array.from(new Set(word.toUpperCase().split("").filter(isLetter)));
  const solved = word !== "" && letters.every((l) => guessed.includes(l));
  const dead = lives <= 0;
  const over = deck.length > 0 && i >= deck.length;
  const roundDone = solved || dead;

  const guess = useCallback(
    (l: string) => {
      if (roundDone || guessed.includes(l)) return;
      setGuessed((g) => [...g, l]);
      if (letters.includes(l)) setSay(`${l} is in the term.`);
      else {
        setLives((n) => n - 1);
        setSay(`No ${l}. ${lives - 1} ${lives - 1 === 1 ? "life" : "lives"} left.`);
      }
    },
    [roundDone, guessed, letters, lives],
  );

  // physical keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (/^[a-z]$/i.test(e.key)) guess(e.key.toUpperCase());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [guess]);

  // record the finished word once
  useEffect(() => {
    if (roundDone && !settled.current) {
      settled.current = true;
      setResults((r) => [...r, { term: deck[i], solved, lives }]);
      recordEvidence({ subject, topic: deck[i].topic, src: "hangman", got: solved ? 1 : 0, max: 1 });
      setSay(solved ? `Solved: ${word}.` : `Out of lives. The term was ${word}.`);
    }
  }, [roundDone, deck, i, solved, lives, word, subject]);

  const next = () => {
    settled.current = false;
    setI((n) => n + 1);
    setGuessed([]);
    setLives(LIVES);
    setSay("");
  };

  const hint = () => {
    const l = letters.find((x) => !guessed.includes(x));
    if (!l || lives < 2) return;
    setGuessed((g) => [...g, l]);
    setLives((n) => n - 1);
    setSay(`Hint: the term contains ${l}. ${lives - 1} lives left.`);
  };

  const wins = results.filter((r) => r.solved).length;
  useEffect(() => {
    if (over) submitBest("hangman", subject, wins);
  }, [over, subject, wins]);
  const missed = results.filter((r) => !r.solved);
  const shown = word
    .split("")
    .map((c) => (!isLetter(c) || guessed.includes(c.toUpperCase()) || dead ? c : "_"))
    .join("");

  return (
    <GameShell title="Key Term Hangman" course={courseName} onClose={onClose}>
      {!terms ? (
        <Loading failed={failed} what="terms" />
      ) : over ? (
        <Result headline={`${wins} of ${deck.length} terms found`} detail={`Best: ${getBest("hangman", subject) ?? wins}`}>
          {missed.length > 0 && (
            <>
              <h2 className="mt-5 text-lg font-bold text-[color:var(--m-heading)]">Worth another look</h2>
              <ul className="mt-1 divide-y divide-[color:var(--m-border)] border-y border-[color:var(--m-border)]">
                {missed.map((m) => (
                  <li key={m.term.term} className="py-3">
                    <p className="font-semibold text-[color:var(--m-heading)]">{m.term.term}</p>
                    <p className="text-[15px] text-[color:var(--m-text)]">{m.term.definition}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <button onClick={begin} className="btn-chunk">
              Play again
            </button>
            <button onClick={onClose} className={btn2}>
              {backLabel}
            </button>
          </div>
        </Result>
      ) : (
        <>
          <p className="mt-1 text-sm text-[color:var(--m-muted)]">
            Term {i + 1} of {deck.length}. Type letters on your keyboard or tap them below.
          </p>
          <div className="mt-4 flex items-start gap-5">
            <Gallows lost={LIVES - lives} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--m-muted)]">Definition</p>
              <p className="mt-1 text-[17px] leading-snug text-[color:var(--m-heading)]">{deck[i]?.definition}</p>
              <p className="mt-3 text-sm text-[color:var(--m-muted)]">
                Lives left: <strong className="tabular-nums text-[color:var(--m-text)]">{lives}</strong> of {LIVES}
              </p>
            </div>
          </div>
          <p
            aria-label={`Term, ${letters.length} different letters: ${shown.split("").map((c) => (c === "_" ? "blank" : c)).join(" ")}`}
            role="img"
            className={`mt-5 break-words font-mono text-2xl font-bold tracking-[0.2em] ${dead ? "text-[color:var(--m-bad)]" : solved ? "text-[color:var(--m-good)]" : "text-[color:var(--m-heading)]"}`}
          >
            {shown}
          </p>
          {!roundDone ? (
            <>
              <div role="group" aria-label="Letters" className="mt-4 grid grid-cols-7 gap-1.5 min-[420px]:grid-cols-9 sm:grid-cols-[repeat(13,minmax(0,1fr))]">
                {ABC.map((l) => {
                  const used = guessed.includes(l);
                  const hit = used && letters.includes(l);
                  return (
                    <button
                      key={l}
                      onClick={() => guess(l)}
                      disabled={used}
                      aria-label={used ? `${l}, ${hit ? "in the term" : "not in the term"}` : l}
                      className={`h-11 rounded-lg border text-sm font-bold ${
                        used
                          ? hit
                            ? "border-[color:var(--m-good)] bg-[color:var(--m-box)] text-[color:var(--m-good)]"
                            : "border-transparent bg-[color:var(--m-box)] text-[color:var(--m-muted)] line-through"
                          : "border-[color:var(--m-field)] text-[color:var(--m-text)] hover:border-primary"
                      }`}
                    >
                      {l}
                    </button>
                  );
                })}
              </div>
              <button onClick={hint} disabled={lives < 2} className={`${btn2} mt-3`}>
                Reveal a letter (costs a life)
              </button>
            </>
          ) : (
            <div className="mt-4">
              <p className={`text-lg font-bold ${solved ? "text-[color:var(--m-good)]" : "text-[color:var(--m-bad)]"}`}>{solved ? "Got it!" : `Out of lives. The term was "${word}".`}</p>
              <button onClick={next} className="btn-chunk mt-3">
                {i + 1 < deck.length ? "Next term" : "See results"}
              </button>
            </div>
          )}
          <p role="status" aria-live="polite" className="sr-only">
            {say}
          </p>
        </>
      )}
    </GameShell>
  );
}

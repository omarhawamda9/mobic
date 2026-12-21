import { useId } from "react";

export function Trophy() {
  return (
    <svg aria-hidden="true" className="game-glyph shrink-0" width="26" height="26" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3h12v6a6 6 0 0 1-12 0V3Z" />
      <path d="M6 5H2v1a6 6 0 0 0 5 6m11-7h4v1a6 6 0 0 1-5 6M12 15v3a3 3 0 0 1-3 3m3-3a3 3 0 0 0 3 3M7 21h10" />
    </svg>
  );
}

const metals = [
  ["Gold", "#fff3a6", "#f6b51b", "#804000"],
  ["Silver", "#f8fafc", "#b6c5d7", "#36475d"],
  ["Bronze", "#ffdab8", "#e69051", "#733513"],
] as const;

export function Rank({ place }: { place: number }) {
  const id = useId();
  if (place > 3) return <>#{place}</>;
  const [metal, light, dark, ink] = metals[place - 1];
  return (
    <svg role="img" aria-label={`${metal} medal, rank ${place}`} width="30" height="36" viewBox="0 0 30 36">
      <defs><linearGradient id={id} x2="60%" y2="100%"><stop stopColor={light}/><stop offset="1" stopColor={dark}/></linearGradient></defs>
      <path d="M3 1h9l7 13h-9z" fill="#3730a3"/><path d="M27 1h-9l-7 13h9z" fill="#6366f1"/>
      <circle cx="15" cy="22" r="13" fill={`url(#${id})`} stroke={ink}/>
      <circle cx="15" cy="22" r="10" fill="none" stroke={ink} opacity=".45"/>
      <text x="15" y="27" textAnchor="middle" fontSize="14" fontWeight="800" fill={ink}>{place}</text>
    </svg>
  );
}

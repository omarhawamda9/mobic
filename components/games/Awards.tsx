import { useId } from "react";

export function Trophy() {
  const gold = useId();
  const fill = `url(#${gold})`;
  return (
    <svg aria-hidden="true" width="40" height="40" viewBox="0 0 48 48" fill={fill} stroke="#92400e" strokeWidth="1.3" strokeLinejoin="round">
      <defs>
        <linearGradient id={gold}>
          <stop stopColor="#d97706"/><stop offset=".28" stopColor="#fff7ae"/>
          <stop offset=".52" stopColor="#fcd34d"/><stop offset=".84" stopColor="#f59e0b"/><stop offset="1" stopColor="#b45309"/>
        </linearGradient>
      </defs>
      <path d="M13 9H3Q3 24 18 24v-3Q7 20 7 12h6zm22 0h10Q45 24 30 24v-3q11-1 11-9h-6z"/>
      <path d="M21 26q2 9-6 10v3h18v-3q-8-1-6-10z"/>
      <path d="M11 6h26q-1 23-13 23T11 6Z"/>
      <rect x="9" y="4" width="30" height="4" rx="2"/>
      <path d="m24 11 2 4 4.5.6-3.3 3.2.8 4.4-4-2.1-4 2.1.8-4.4-3.3-3.2L22 15z" fill="#fffbda" stroke="#b45309" strokeWidth="1"/>
      <rect x="12" y="37" width="24" height="8" rx="2" fill="#392524"/>
      <rect x="17" y="39" width="14" height="4" rx="1" stroke="none"/>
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

import type { JSX } from "react";

const PAINT: Record<string, [string, string]> = { A: ["#fff6e0", "#0f5c60"], B: ["#0f5c60", "#fff6e0"], C: ["#fff6e0", "#c2321b"], D: ["#c2321b", "#fff6e0"], E: ["#161511", "#e8a13a"] };

/** The same three bodies as the hero, seen from the side. */
export function Car({ letter, fuel }: { letter: string; fuel?: number }): JSX.Element {
  const [body, trim] = PAINT[letter] ?? ["#fff6e0", "#0f5c60"];
  const van = letter === "B" || letter === "E";
  const text = body === "#fff6e0" ? "#fff6e0" : "#161511";
  const disc = body === "#fff6e0" ? "#161511" : "#fff6e0";
  return (
    <svg viewBox="0 0 120 72" aria-hidden="true" className="car">
      {van ? (
        <>
          <path d="M8 58V34L24 10q2-4 7-4h74q8 0 8 8v44z" fill={body} />
          <path d="M18 32 30 14h16v18z" fill="#22393c" />
          <rect x="40" y="1" width="52" height="6" rx="3" fill={trim} />
        </>
      ) : (
        <>
          <path d="M34 32 48 9q2-3 6-3h36q4 0 6 4l10 22z" fill="#22393c" />
          <path d="M46 10q2-5 8-5h36q5 0 7 5z" fill={trim} />
          <rect x="70" y="8" width="5" height="26" fill={trim} />
          <path d="M6 58V40q0-5 6-6l22-4h72q8 0 8 8v20z" fill={body} />
        </>
      )}
      <rect x="3" y="51" width="114" height="7" rx="3.5" fill={trim} />
      <circle cx="60" cy="42" r="11" fill={disc} />
      <text x="60" y="47.500" textAnchor="middle" fontSize="15" fontWeight="900" fill={text}>{letter}</text>
      {[30, 90].map((x) => (
        <g key={x}>
          <circle cx={x} cy="60" r="11" fill="#161511" />
          <circle cx={x} cy="60" r="5" fill="#fff6e0" />
        </g>
      ))}
      <circle cx="104" cy="42" r="4" fill={fuel ? "#e8a13a" : "#161511"} stroke="#161511" strokeWidth="2" />
    </svg>
  );
}

export const Mark = (): JSX.Element => (
  <svg viewBox="0 0 40 40" aria-hidden="true" className="mark">
    <circle cx="20" cy="20" r="19" fill="#c2321b" />
    <circle cx="20" cy="20" r="15" fill="#fff6e0" />
    <path d="M20 9c2 5 7 9 7 14a7 7 0 0 1-14 0c0-5 5-9 7-14z" fill="#161511" />
  </svg>
);

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef, useState, type JSX } from "react";
import { clock, EXAMPLE_NIGHT, LETTERS } from "./rehearsal.ts";
import { Logo, Mark, prefersCalm, Swap } from "./ui.tsx";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface Moment {
  time: string;
  keeper: string;
  then: string;
  to: string;
  amount: string;
}
const waitAfter = (order: number): string => {
  const next = EXAMPLE_NIGHT[order + 1];
  if (!next) return "Every wallet has gas, so it stops";
  return `Then waits ${Math.round((next.at - (EXAMPLE_NIGHT[order]?.at ?? 0)) / 60_000)} minutes, picked at random`;
};
const MOMENTS: readonly Moment[] = [
  { time: "0m", keeper: "Your deposit of 0.01 BNB arrives", then: waitAfter(-1), to: "Your main wallet to NEAR Intents", amount: "0.01 BNB" },
  ...EXAMPLE_NIGHT.map(({ index, at }, order) => {
    const letter = LETTERS[index] ?? "?";
    return { time: clock(at), keeper: `Wallet ${letter} is empty, so it sends 0.002 BNB`, then: waitAfter(order), to: `NEAR Intents to wallet ${letter}`, amount: "0.002 BNB" };
  }),
];
const LAST = MOMENTS.length - 1;

/** One night of the keeper. It plays once when it comes into view, and each row brings its moment back. */
export function Night(): JSX.Element {
  const root = useRef<HTMLElement>(null);
  const show = useRef<gsap.core.Timeline>(null);
  // Without a script, and with reduced motion, the page shows how the night ends.
  const [moment, setMoment] = useState(LAST);

  useGSAP(() => {
    if (prefersCalm()) return;
    const timeline = gsap.timeline({ scrollTrigger: { trigger: root.current, start: "top 40%", once: true } });
    MOMENTS.forEach((_, i) => timeline.call(setMoment, [i], i * 1.15));
    setMoment(0);
    show.current = timeline;
  }, { scope: root });

  const choose = (next: number): void => {
    show.current?.kill();
    setMoment(next);
  };
  const time = MOMENTS[moment]?.time;
  return (
    <section className="night" id="how" ref={root} aria-labelledby="how-title">
      <div className="wrap night-head">
        <div>
          <h2 id="how-title">One deposit in, separate payments out</h2>
          <p>Nofunder pays one empty wallet at a time, after a random wait. The public sees the route pay, not you</p>
        </div>
        <div className="clock"><Swap id={String(time)}><b>{time}</b></Swap><span>after your deposit</span></div>
      </div>
      <div className="row-of-pumps">
        {MOMENTS.map((_, i) => (
          <img key={i} src={`./station/night-${i}.webp`} width={2560} height={1024} loading="lazy" data-shown={i <= moment} alt={i === moment ? `The tank and three pumps at night. ${moment} of 3 cars ${moment === 1 ? "has" : "have"} been fuelled` : ""} />
        ))}
      </div>
      <div className="wrap">
        <table className="record">
          <thead>
            <tr><th scope="col">Time</th><th scope="col"><Mark />Keeper, on your computer</th><th scope="col"><Logo of="bnb" />Public on BNB Chain</th></tr>
          </thead>
          <tbody>
            {MOMENTS.map(({ time: at, keeper, then, to, amount }, i) => (
              <tr key={at} data-on={i === moment || undefined} data-later={i > moment || undefined}>
                <th scope="row"><button onClick={() => choose(i)} aria-pressed={i === moment} aria-label={`Show the station after ${at}`}>{at}</button></th>
                <td>{keeper}<span>{then}</span></td>
                <td><Logo of="bnb" /><span>{to}</span><b data-drop={i > 0 || undefined}>{amount}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

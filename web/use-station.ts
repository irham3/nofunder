import gsap from "gsap";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Station } from "./scene/station.ts";
import type { Layout } from "./scene/state.ts";
import { LOGO } from "./ui.tsx";

export const isNarrow = (): boolean => innerWidth <= 720;
export const prefersCalm = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

async function loadPicture(src: string): Promise<HTMLImageElement> {
  const picture = new Image();
  picture.src = src;
  await picture.decode();
  return picture;
}

async function openStation(canvas: HTMLCanvasElement, layout: Layout): Promise<Station> {
  const [{ Station }, bnb, near] = await Promise.all([
    import("./scene/station.ts"),
    loadPicture(LOGO.bnb),
    loadPicture(LOGO.near),
    // The roof sign and the pump screens are drawn once, so their fonts must be here first.
    document.fonts.load('800 40px "Red Hat Display Variable"'),
    document.fonts.load('600 40px "Red Hat Mono Variable"'),
  ]);
  return new Station(canvas, { bnb, near }, layout);
}

interface Options {
  paused: boolean;
  layout: () => Layout;
  /** Runs once the station exists, and whenever the box around the canvas changes size. */
  place: (station: Station) => void;
  ready: (station: Station) => void;
}
interface Stage {
  canvas: RefObject<HTMLCanvasElement | null>;
  station: RefObject<Station | null>;
  live: boolean;
}

/** Puts a station on a canvas shortly before it scrolls into view, and draws it only while it can be seen. */
export function useStation(options: Options): Stage {
  const canvas = useRef<HTMLCanvasElement>(null);
  const station = useRef<Station | null>(null);
  const latest = useRef(options);
  const [live, setLive] = useState(false);
  useEffect(() => {
    latest.current = options;
    if (station.current) station.current.paused = options.paused;
  });
  useEffect(() => {
    const node = canvas.current;
    const box = node?.parentElement;
    // Without WebGL the still picture stays, and nothing heavy is downloaded.
    if (!node || !box || !document.createElement("canvas").getContext("webgl2")) return;
    let gone = false;
    let seen = false;
    let frame = 0;
    const calm = prefersCalm();
    const draw = (_time: number, elapsed: number): void => {
      // With reduced motion nothing moves by itself, so a few frames a second are enough.
      if (seen && !(calm && frame++ % 10)) station.current?.draw(calm ? 0 : Math.min(elapsed, 250) / 1000);
    };
    const visible = new IntersectionObserver(([entry]) => {
      seen = entry?.isIntersecting ?? false;
    });
    const resized = new ResizeObserver(() => {
      if (station.current) latest.current.place(station.current);
    });
    const nearby = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      nearby.disconnect();
      openStation(node, latest.current.layout()).then((made) => {
        if (gone) return made.dispose();
        station.current = made;
        made.paused = latest.current.paused;
        latest.current.place(made);
        latest.current.ready(made);
        visible.observe(box);
        resized.observe(box);
        gsap.ticker.add(draw);
        setLive(true);
      }, () => setLive(false));
    }, { rootMargin: "60% 0px" });
    nearby.observe(box);
    return () => {
      gone = true;
      gsap.ticker.remove(draw);
      for (const observer of [nearby, visible, resized]) observer.disconnect();
      station.current?.dispose();
      station.current = null;
    };
  }, []);
  return { canvas, station, live };
}

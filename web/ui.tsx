import { AnimatePresence, motion } from "motion/react";
import type { JSX, ReactNode } from "react";

export const REPO = "https://github.com/irham3/nofunder";
export const press = { whileTap: { y: 5 }, transition: { duration: 0.08 } } as const;

/** New words roll up into place; they are never faded, so they stay readable. */
export function Roll({ id, children }: { id: string; children: ReactNode }): JSX.Element {
  return (
    <span className="roll">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={id} initial={{ y: "110%" }} animate={{ y: 0 }} exit={{ y: "-110%" }} transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}>
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

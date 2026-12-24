import { AnimatePresence, motion } from "motion/react";
import type { JSX, ReactNode } from "react";

export const REPO = "https://github.com/irham3/nofunder";
/** Files in the public folder, because the page's security policy blocks the data URLs a bundler would make of them. */
export const LOGO = { bnb: "./brand/partners/bnb-chain-symbol.svg", near: "./brand/partners/near-intents-icon.png" } as const;
export const press = { whileTap: { y: 5 }, transition: { duration: 0.08 } } as const;

/** Always beside the brand's name, so the picture itself stays silent. */
export const Logo = ({ of }: { of: keyof typeof LOGO }): JSX.Element => <img className="logo" src={LOGO[of]} alt="" width={96} height={96} />;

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

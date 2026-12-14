import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

/**
 * The Analytics section's one button: a real bordered button with an icon, never an underlined link (the owner's rule).
 * With `href` it is an anchor drawn the same (a door to another page); without, a button. `quiet` is the smaller one
 * that sits at the end of a sentence ("Open", "See").
 */
export function Btn({ icon: I, children, href, onClick, quiet = false, label, trail = false, className }: {
  icon?: Icon;
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  quiet?: boolean;
  /** The accessible name when the visible words are short ("Open" → "Open Meera Nair's page"). */
  label?: string;
  /** The icon after the words (an arrow that says "goes on"). */
  trail?: boolean;
  className?: string;
}): JSX.Element {
  const cls = `ax-btn${quiet ? " is-quiet" : ""}${className ? ` ${className}` : ""}`;
  const icon = I ? <I size={quiet ? 13 : 14} aria-hidden="true" /> : null;
  const body = trail ? <>{children}{icon}</> : <>{icon}{children}</>;
  if (href) return <a className={cls} href={href} aria-label={label}>{body}</a>;
  return <button type="button" className={cls} onClick={onClick} aria-label={label}>{body}</button>;
}

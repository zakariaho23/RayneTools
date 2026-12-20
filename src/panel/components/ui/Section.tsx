import React from "react";
import { LucideIcon } from "lucide-react";
import { clsx } from "clsx";

type Tone = "accent" | "neutral" | "warn" | "danger" | "success";

interface SectionProps {
  title: string;
  icon?: LucideIcon;
  hint?: React.ReactNode;
  tone?: Tone;
  border?: boolean;
  className?: string;
  children: React.ReactNode;
}

const toneStyles: Record<Tone, string> = {
  accent: "text-accentb",
  neutral: "text-dim",
  warn: "text-warn",
  danger: "text-danger",
  success: "text-good",
};

/**
 * Consistent section wrapper: eyebrow header + optional hint + content.
 * `border` draws the hairline separator used between grouped tool areas.
 */
export const Section: React.FC<SectionProps> = ({
  title,
  icon: Icon,
  hint,
  tone = "accent",
  border = true,
  className,
  children,
}) => (
  <section
    className={clsx(
      "flex min-w-0 flex-col gap-2",
      border && "border-t border-line/55 pt-3.5",
      className
    )}
  >
    <header className="flex min-w-0 items-center gap-1.5 px-0.5">
      {Icon && <Icon className={clsx("h-3 w-3 flex-shrink-0", toneStyles[tone])} strokeWidth={1.85} />}
      <h2 className="rt-eyebrow min-w-0 truncate">{title}</h2>
      {hint && (
        <span className="ml-auto flex flex-shrink-0 items-center gap-1 text-[9px] font-normal normal-case tracking-normal text-faint">
          {hint}
        </span>
      )}
    </header>
    {children}
  </section>
);

import React from "react";
import { clsx } from "clsx";

interface ToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  /** Render only the switch track (no label row). */
  bare?: boolean;
  ariaLabel?: string;
}

/**
 * Compact, accessible switch. Uses role="switch" and preserves the
 * callers' existing boolean state handlers.
 */
export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  label,
  description,
  icon,
  disabled,
  className,
  bare,
  ariaLabel,
}) => {
  const control = (
    <span className="rt-switch" data-on={checked ? "true" : "false"} aria-hidden="true">
      <span className="rt-switch-thumb" />
    </span>
  );

  if (bare) {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel || label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={clsx("inline-flex outline-none disabled:opacity-40", className)}
      >
        {control}
      </button>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx(
        "group flex w-full items-center gap-2 rounded-[7px] px-1 py-1 text-left transition-colors duration-100",
        "hover:bg-hover/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35",
        disabled && "pointer-events-none opacity-40",
        className
      )}
    >
      {icon && <span className="flex-shrink-0 text-faint transition-colors group-hover:text-dim">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-[9.5px] leading-snug text-faint">{description}</span>}
      </span>
      {control}
    </button>
  );
};

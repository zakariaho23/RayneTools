import React, { useState } from "react";
import { LucideIcon, Loader2 } from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { useAudio } from "../../context/AudioContext";

interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  sublabel?: string;
  icon?: LucideIcon;
  variant?: "primary" | "secondary" | "accent" | "danger" | "ghost" | "cyber" | "teal";
  size?: "sm" | "md" | "lg" | "grid";
  shortcut?: string;
  tooltip?: string;
  onClickAction?: () => Promise<any> | void;
}

const VARIANTS: Record<string, string> = {
  primary:
    "border-accentb/55 bg-accent text-[#15131f] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_5px_16px_-6px_rgba(139,124,255,0.65)] hover:bg-accentb hover:border-accentb",
  secondary:
    "border-line/80 bg-raised/55 text-ink hover:bg-hover/75 hover:border-line",
  accent:
    "border-warn/25 bg-warn/10 text-warn hover:bg-warn/15 hover:border-warn/45",
  danger:
    "border-danger/25 bg-danger/10 text-danger hover:bg-danger/15 hover:border-danger/45",
  ghost:
    "border-transparent bg-transparent text-dim shadow-none hover:bg-hover/55 hover:text-ink",
  // Backwards-compatible aliases used by older tab markup.
  teal:
    "border-accent/30 bg-accent/10 text-accentb hover:bg-accent/15 hover:border-accent/50",
  cyber:
    "border-line/80 bg-raised text-ink hover:border-accent/45 hover:bg-hover/70",
};

const SIZES: Record<string, string> = {
  sm: "h-7 gap-1.5 px-2 text-[10.5px]",
  md: "h-8 gap-2 px-2.5 text-[11px]",
  lg: "h-9 gap-2 px-3 text-[11.5px]",
  grid: "h-[54px] flex-col justify-center gap-1 p-2 text-center text-[10.5px]",
};

export const ActionButton: React.FC<ActionButtonProps> = ({
  label,
  sublabel,
  icon: Icon,
  variant = "secondary",
  size = "md",
  shortcut,
  tooltip,
  onClickAction,
  onClick,
  className,
  disabled,
  ...props
}) => {
  const [loading, setLoading] = useState(false);
  const { playClick } = useAudio();
  const isGrid = size === "grid";
  const isPrimary = variant === "primary";

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || loading) return;
    playClick();
    if (onClickAction) {
      setLoading(true);
      try {
        await onClickAction();
      } finally {
        setLoading(false);
      }
    } else if (onClick) {
      onClick(e);
    }
  };

  return (
    <button
      type="button"
      title={tooltip || label}
      disabled={disabled || loading}
      onClick={handleClick}
      className={twMerge(
        clsx(
          "group relative inline-flex min-w-0 items-center rounded-control border font-sans font-normal shadow-bevel",
          "cursor-pointer select-none outline-none transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-smooth",
          "active:translate-y-[0.5px] focus-visible:ring-2 focus-visible:ring-accent/45",
          "disabled:pointer-events-none disabled:opacity-40",
          VARIANTS[variant] || VARIANTS.secondary,
          SIZES[size],
          isGrid ? "items-center justify-center" : "justify-start",
          className
        )
      )}
      {...props}
    >
      {loading ? (
        <Loader2
          className={clsx(
            "h-3.5 w-3.5 flex-shrink-0 animate-spin",
            isPrimary ? "text-[#15131f]" : "text-accentb"
          )}
        />
      ) : (
        Icon && (
          <Icon
            className={clsx(
              "h-3.5 w-3.5 flex-shrink-0 opacity-90 transition-opacity duration-100 group-hover:opacity-100",
              isPrimary && "opacity-80 group-hover:opacity-100"
            )}
            strokeWidth={1.9}
          />
        )
      )}

      <span
        className={clsx(
          "flex min-w-0 flex-col justify-center overflow-hidden",
          isGrid ? "items-center text-center" : "items-start flex-1 text-left"
        )}
      >
        <span className="w-full truncate text-[inherit] font-medium leading-tight">{label}</span>
        {sublabel && (
          <span
            className={clsx(
              "mt-0.5 w-full truncate text-[9px] leading-tight opacity-65",
              isGrid ? "text-center" : "text-left"
            )}
          >
            {sublabel}
          </span>
        )}
      </span>

      {shortcut && (
        <kbd
          className={clsx(
            "rt-kbd ml-auto hidden flex-shrink-0 group-hover:inline-flex",
            isPrimary && "border-[#15131f]/25 bg-[#15131f]/10 text-[#15131f]/70"
          )}
        >
          {shortcut}
        </kbd>
      )}
    </button>
  );
};

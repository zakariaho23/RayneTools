import React from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";
import { clsx } from "clsx";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "warning" | "info";
  text: string;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (!toasts || toasts.length === 0) return null;

  const icons = {
    success: CheckCircle2,
    error: XCircle,
    warning: AlertTriangle,
    info: Info,
  };

  const styles = {
    success: {
      icon: "text-good",
      tile: "border-good/25 bg-good/10",
      bar: "bg-good",
    },
    error: {
      icon: "text-danger",
      tile: "border-danger/25 bg-danger/10",
      bar: "bg-danger",
    },
    warning: {
      icon: "text-warn",
      tile: "border-warn/25 bg-warn/10",
      bar: "bg-warn",
    },
    info: {
      icon: "text-info",
      tile: "border-info/25 bg-info/10",
      bar: "bg-info",
    },
  };

  return (
    <div className="pointer-events-none fixed bottom-[68px] left-3 right-3 z-[60] flex flex-col gap-1.5">
      {toasts.map((toast) => {
        const Icon = icons[toast.type];
        const tone = styles[toast.type];
        return (
          <div
            key={toast.id}
            role={toast.type === "error" ? "alert" : "status"}
            className="rt-card rt-toast pointer-events-auto flex items-start gap-2 overflow-hidden px-2.5 py-2 shadow-popover"
          >
            <span
              className={clsx(
                "mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-[5px] border",
                tone.tile
              )}
            >
              <Icon className={clsx("h-3 w-3", tone.icon)} strokeWidth={2} />
            </span>
            <p className="min-w-0 flex-1 pt-0.5 text-[10.5px] font-medium leading-snug text-ink">
              {toast.text}
            </p>
            <button
              type="button"
              title="Dismiss"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(toast.id)}
              className="mt-0.5 flex-shrink-0 rounded-[4px] p-0.5 text-faint transition-colors hover:bg-hover/60 hover:text-ink"
            >
              <X className="h-3 w-3" />
            </button>
            <span
              className={clsx(
                "rt-toast-timer absolute bottom-0 left-0 h-[2px] w-full opacity-60",
                tone.bar
              )}
            />
          </div>
        );
      })}
    </div>
  );
};

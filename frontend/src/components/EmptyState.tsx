import { SearchX } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  action,
  className,
  icon,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center",
        className,
      )}
    >
      <div className="relative mb-5 flex h-24 w-24 items-center justify-center rounded-[28px] bg-soft-gradient">
        <svg
          viewBox="0 0 120 120"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <circle cx="34" cy="34" r="7" fill="#2563EB" opacity=".16" />
          <circle cx="90" cy="42" r="4" fill="#06B6D4" opacity=".35" />
          <circle cx="72" cy="90" r="5" fill="#F59E0B" opacity=".25" />
          <path
            d="M20 82c12-7 20-7 30 0s20 7 30 0 18-6 26-1"
            stroke="#06B6D4"
            strokeWidth="2"
            strokeLinecap="round"
            opacity=".45"
            fill="none"
          />
        </svg>
        <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-card shadow-soft">
          {icon || <SearchX className="h-6 w-6 text-primary" aria-hidden="true" />}
        </div>
      </div>
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

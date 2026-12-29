import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <Link
      to="/"
      className={cn("group inline-flex items-center gap-2.5 rounded-md", className)}
      aria-label="寻迹 CampusFind 首页"
    >
      <img
        src="/logo.svg"
        alt=""
        className="h-9 w-9 rounded-[12px] shadow-sm transition-transform duration-300 group-hover:rotate-3 group-hover:scale-105"
        aria-hidden="true"
      />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[17px] font-bold tracking-tight text-foreground">寻迹</span>
          <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
            CampusFind
          </span>
        </span>
      )}
    </Link>
  );
}

import { NavLink } from "react-router-dom";
import { Bell, Home, Plus, Search, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { to: "/", label: "首页", icon: Home, end: true },
  { to: "/search", label: "检索", icon: Search },
  { to: "/publish", label: "发布", icon: Plus, accent: true },
  { to: "/notifications", label: "消息", icon: Bell },
  { to: "/profile", label: "我的", icon: UserRound },
];

export function MobileNav() {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border glass pb-[env(safe-area-inset-bottom)] md:hidden"
      aria-label="移动端导航"
    >
      <div className="grid h-16 grid-cols-5 items-center px-2">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-medium transition-colors",
                  item.accent
                    ? "-mt-5"
                    : isActive
                      ? "text-primary"
                      : "text-muted-foreground hover:text-foreground",
                )
              }
            >
              {({ isActive }) =>
                item.accent ? (
                  <>
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-lifted ring-4 ring-background">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-muted-foreground">{item.label}</span>
                  </>
                ) : (
                  <>
                    <span
                      className={cn(
                        "flex h-6 w-9 items-center justify-center rounded-full transition-colors",
                        isActive && "bg-primary/10",
                      )}
                    >
                      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    <span>{item.label}</span>
                  </>
                )
              }
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Moon,
  PlusCircle,
  Sun,
  UserRound,
  UserRoundPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { NotificationBell } from "@/components/NotificationBell";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { to: "/", label: "首页", end: true },
  { to: "/search", label: "智能检索" },
  { to: "/publish", label: "发布信息" },
];

export function Header() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { resolved, toggle } = useTheme();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    toast.success("已退出登录");
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 glass">
      <div className="page-shell flex h-16 items-center justify-between gap-3">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex" aria-label="主导航">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => cn("nav-link", isActive && "nav-link-active")}
              >
                {item.label}
              </NavLink>
            ))}
            {isAdmin ? (
              <NavLink
                to="/admin"
                className={({ isActive }) => cn("nav-link", isActive && "nav-link-active")}
              >
                管理后台
              </NavLink>
            ) : null}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            onClick={toggle}
            aria-label={resolved === "dark" ? "切换到浅色模式" : "切换到深色模式"}
            title={resolved === "dark" ? "浅色模式" : "深色模式"}
          >
            {resolved === "dark" ? (
              <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
          </Button>
          <NotificationBell />

          {isAuthenticated && user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-full border border-transparent p-1 pr-2 transition-colors hover:border-border hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="打开用户菜单"
                >
                  <Avatar name={user.nickname} color={user.avatar_color} size="sm" />
                  <span className="hidden max-w-20 truncate text-sm font-medium sm:block">
                    {user.nickname}
                  </span>
                  <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:block" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <span className="block truncate">{user.nickname}</span>
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">
                    {user.student_no} · {user.role === "admin" ? "管理员" : "同学"}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/profile")}>
                  <UserRound aria-hidden="true" />
                  个人中心
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate("/publish")}>
                  <PlusCircle aria-hidden="true" />
                  发布信息
                </DropdownMenuItem>
                {isAdmin ? (
                  <DropdownMenuItem onSelect={() => navigate("/admin")}>
                    <LayoutDashboard aria-hidden="true" />
                    管理后台
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={handleLogout}
                  className="text-red-600 focus:text-red-600 dark:text-red-400"
                >
                  <LogOut aria-hidden="true" />
                  退出登录
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button asChild size="sm" className="rounded-md">
              <Link to="/login">
                <UserRoundPlus className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">登录 / 注册</span>
                <span className="sm:hidden">登录</span>
              </Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bell,
  BellRing,
  CheckCheck,
  Gavel,
  KeyRound,
  MessageSquareText,
  PackageCheck,
  Loader2,
} from "lucide-react";
import { messagesApi } from "@/api/messages";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, timeAgo } from "@/lib/utils";
import type { MessageItem } from "@/types";

const TYPE_ICON = {
  CLAIM_VERIFIED: BellRing,
  CLAIM_CODE: KeyRound,
  ITEM_RESOLVED: PackageCheck,
  REVIEW: Gavel,
  SYSTEM: MessageSquareText,
};

export function NotificationBell() {
  const { isAuthenticated } = useAuth();
  const [unread, setUnread] = useState(0);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const refreshCount = useCallback(async () => {
    if (!isAuthenticated) {
      setUnread(0);
      return;
    }
    try {
      const data = await messagesApi.unreadCount();
      setUnread(data.unread);
    } catch {
      /* 后台轮询失败时不打扰用户 */
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void refreshCount();
    if (!isAuthenticated) return;
    const timer = window.setInterval(refreshCount, 30_000);
    const onUpdated = () => void refreshCount();
    window.addEventListener("campusfind:messages-updated", onUpdated);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("campusfind:messages-updated", onUpdated);
    };
  }, [isAuthenticated, refreshCount]);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const data = await messagesApi.list(1, 5);
      setMessages(data.items);
      setUnread(data.unread);
    } catch {
      /* 弹窗内静默失败 */
    } finally {
      setLoading(false);
    }
  }, []);

  const openMessage = async (message: MessageItem) => {
    setOpen(false);
    if (!message.is_read) {
      try {
        await messagesApi.markRead(message.id);
        setUnread((current) => Math.max(0, current - 1));
        window.dispatchEvent(new Event("campusfind:messages-updated"));
      } catch {
        /* 标记已读失败不阻断跳转 */
      }
    }
    if (message.related_item_id) navigate(`/items/${message.related_item_id}`);
    else navigate("/notifications");
  };

  if (!isAuthenticated) return null;

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) void loadMessages();
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative rounded-full"
          aria-label={`站内消息${unread > 0 ? `，${unread} 条未读` : ""}`}
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
          {unread > 0 ? (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-none text-white ring-2 ring-card">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <p className="text-sm font-semibold">消息中心</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {unread > 0 ? `${unread} 条未读提醒` : "没有未读消息"}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 text-xs"
            onClick={async () => {
              try {
                await messagesApi.readAll();
                setMessages((current) => current.map((item) => ({ ...item, is_read: true })));
                setUnread(0);
                window.dispatchEvent(new Event("campusfind:messages-updated"));
              } catch {
                /* 忽略 */
              }
            }}
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            全部已读
          </Button>
        </div>
        <div className="max-h-[22rem] overflow-y-auto p-1.5">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <Bell className="h-8 w-8 text-muted-foreground/40" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">还没有站内消息</p>
            </div>
          ) : (
            messages.map((message) => {
              const Icon = TYPE_ICON[message.type as keyof typeof TYPE_ICON] || MessageSquareText;
              return (
                <button
                  key={message.id}
                  type="button"
                  onClick={() => void openMessage(message)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-muted/70 focus-visible:bg-muted",
                    !message.is_read && "bg-primary/[0.035]",
                  )}
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-foreground">
                        {message.title}
                      </span>
                      {!message.is_read ? (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-label="未读" />
                      ) : null}
                    </span>
                    <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-muted-foreground">
                      {message.content}
                    </span>
                    <span className="mt-1 block text-[11px] text-muted-foreground/70">
                      {timeAgo(message.created_at)}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
        <div className="border-t border-border p-2">
          <Button variant="ghost" size="sm" className="w-full text-xs" asChild>
            <Link to="/notifications" onClick={() => setOpen(false)}>
              查看全部消息
            </Link>
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

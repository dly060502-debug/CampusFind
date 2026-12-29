import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Gavel,
  KeyRound,
  MessageSquareText,
  PackageCheck,
} from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/api/client";
import { messagesApi } from "@/api/messages";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/usePageTitle";
import { cn, timeAgo } from "@/lib/utils";
import type { MessageItem, MessageList } from "@/types";

const TYPE_ICON = {
  CLAIM_VERIFIED: BellRing,
  CLAIM_CODE: KeyRound,
  ITEM_RESOLVED: PackageCheck,
  REVIEW: Gavel,
  SYSTEM: MessageSquareText,
};

const TYPE_LABEL = {
  CLAIM_VERIFIED: "认领核验",
  CLAIM_CODE: "认领码",
  ITEM_RESOLVED: "交接完成",
  REVIEW: "审核通知",
  SYSTEM: "系统消息",
};

export default function NotificationsPage() {
  usePageTitle("站内消息");
  const [data, setData] = useState<MessageList | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [marking, setMarking] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await messagesApi.list(page, 12, unreadOnly);
      setData(result);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (message: MessageItem) => {
    if (message.is_read) return;
    try {
      await messagesApi.markRead(message.id);
      setData((current) =>
        current
          ? {
              ...current,
              unread: Math.max(0, current.unread - 1),
              items: current.items.map((item) =>
                item.id === message.id ? { ...item, is_read: true } : item,
              ),
            }
          : current,
      );
      window.dispatchEvent(new Event("campusfind:messages-updated"));
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const markAll = async () => {
    setMarking(true);
    try {
      const result = await messagesApi.readAll();
      toast.success(`已标记 ${result.updated} 条消息为已读`);
      window.dispatchEvent(new Event("campusfind:messages-updated"));
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setMarking(false);
    }
  };

  return (
    <div className="page-shell py-8 sm:py-10">
      <PageHeader
        eyebrow="Inbox"
        title="站内消息"
        description="认领核验、认领码生成、交接确认与审核结果都会在这里通知你。"
        actions={
          <Button variant="outline" onClick={() => void markAll()} loading={marking} disabled={!data?.unread}>
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            全部已读
          </Button>
        }
      />

      <div className="mt-7 grid gap-6 lg:grid-cols-[1fr_280px]">
        <div>
          <div className="mb-4 flex items-center justify-between">
            <div className="flex rounded-md border border-border bg-card p-1">
              <button
                type="button"
                onClick={() => {
                  setUnreadOnly(false);
                  setPage(1);
                }}
                className={cn(
                  "rounded-sm px-3 py-1.5 text-xs font-medium transition-colors",
                  !unreadOnly ? "bg-primary/10 text-primary" : "text-muted-foreground",
                )}
              >
                全部消息
              </button>
              <button
                type="button"
                onClick={() => {
                  setUnreadOnly(true);
                  setPage(1);
                }}
                className={cn(
                  "rounded-sm px-3 py-1.5 text-xs font-medium transition-colors",
                  unreadOnly ? "bg-primary/10 text-primary" : "text-muted-foreground",
                )}
              >
                仅看未读 {data?.unread ? `(${data.unread})` : ""}
              </button>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {data ? `共 ${data.total} 条` : ""}
            </span>
          </div>

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-28 rounded-xl" />
              ))}
            </div>
          ) : !data || data.items.length === 0 ? (
            <EmptyState
              title={unreadOnly ? "没有未读消息" : "消息箱还是空的"}
              description="当你发起认领、通过核验或发布信息被审核时，系统会在这里提醒你。"
              action={
                <Button asChild>
                  <Link to="/search">去逛逛</Link>
                </Button>
              }
              icon={<Bell className="h-6 w-6 text-primary" />}
            />
          ) : (
            <div className="space-y-3">
              {data.items.map((message) => {
                const Icon = TYPE_ICON[message.type as keyof typeof TYPE_ICON] || MessageSquareText;
                const typeLabel = TYPE_LABEL[message.type as keyof typeof TYPE_LABEL] || "系统消息";
                return (
                  <article
                    key={message.id}
                    className={cn(
                      "surface-card p-4 transition-colors sm:p-5",
                      !message.is_read && "border-primary/25 bg-primary/[0.025]",
                    )}
                  >
                    <div className="flex gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-sm font-semibold">{message.title}</h2>
                          <Badge variant="outline" className="text-[10px]">{typeLabel}</Badge>
                          {!message.is_read ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-primary">
                              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                              未读
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1.5 text-xs leading-6 text-muted-foreground">{message.content}</p>
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <span className="text-[10px] text-muted-foreground/70">{timeAgo(message.created_at)}</span>
                          {message.related_item_id ? (
                            <Button variant="link" size="sm" className="h-auto p-0 text-[11px]" asChild>
                              <Link to={`/items/${message.related_item_id}`} onClick={() => void markRead(message)}>
                                查看相关物品
                              </Link>
                            </Button>
                          ) : null}
                          {!message.is_read ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-[11px] text-muted-foreground"
                              onClick={() => void markRead(message)}
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                              标记已读
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}

              {data.total > data.page_size ? (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((value) => value - 1)}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    上一页
                  </Button>
                  <span className="px-2 text-xs text-muted-foreground">
                    {page} / {Math.ceil(data.total / data.page_size)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= Math.ceil(data.total / data.page_size)}
                    onClick={() => setPage((value) => value + 1)}
                  >
                    下一页
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="surface-card p-5">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <BellRing className="h-4 w-4 text-primary" aria-hidden="true" />
              消息偏好
            </p>
            <div className="mt-4 space-y-3 text-[11px] text-muted-foreground">
              <div className="flex items-center justify-between gap-2">
                <span>认领核验结果</span>
                <Badge variant="success">必达</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>认领码生成</span>
                <Badge variant="success">必达</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>物品交接确认</span>
                <Badge variant="success">必达</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>审核结果</span>
                <Badge variant="primary">开启</Badge>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-muted/35 p-4 text-[11px] leading-relaxed text-muted-foreground">
            为保护双方隐私，消息中不会包含隐藏问题的答案，也不会暴露失败时的具体答题情况。
          </div>
        </aside>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Clock3,
  Flag,
  KeyRound,
  Loader2,
  MapPin,
  Pencil,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/api/client";
import { itemsApi } from "@/api/items";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/input";
import { CampusMap } from "@/components/CampusMap";
import { CategoryIcon } from "@/components/CategoryIcon";
import { EmptyState } from "@/components/EmptyState";
import { ItemStatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/hooks/useAuth";
import { useCountdown } from "@/hooks/useCountdown";
import { usePageTitle } from "@/hooks/usePageTitle";
import {
  COLOR_SWATCHES,
  ITEM_TYPE_LABEL,
  REPORT_REASONS,
} from "@/lib/constants";
import { cn, copyToClipboard, formatDateTime, formatFullDate, timeAgo } from "@/lib/utils";
import type { ItemDetail } from "@/types";

export default function DetailPage() {
  const { id } = useParams();
  const itemId = Number(id);
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [item, setItem] = useState<ItemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeImage, setActiveImage] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetail, setReportDetail] = useState("");
  const [reporting, setReporting] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"resolve" | "unpublish" | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  usePageTitle(item?.title || "物品详情");
  const cooldown = useCountdown(item?.my_claim?.cooldown_until);

  const load = useCallback(async () => {
    if (!Number.isFinite(itemId)) {
      setError("物品编号无效");
      setLoading(false);
      return;
    }
    try {
      const data = await itemsApi.detail(itemId);
      setItem(data);
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load, user?.id]);

  useEffect(() => {
    if (!item || item.embedding_status !== "pending") return;
    const timer = window.setInterval(async () => {
      try {
        const data = await itemsApi.detail(item.id);
        setItem(data);
        if (data.embedding_status !== "pending") window.clearInterval(timer);
      } catch {
        /* 静默重试 */
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [item?.id, item?.embedding_status]);

  const isOwner = Boolean(user && item && user.id === item.owner.id);
  const images = item?.images || [];

  const copyCode = async (code: string) => {
    const success = await copyToClipboard(code);
    if (success) {
      setCopied(true);
      toast.success("认领码已复制");
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      toast.error("复制失败，请手动选择复制");
    }
  };

  const goClaim = () => {
    if (!isAuthenticated) {
      navigate("/login", { state: { from: `/claim/${itemId}` } });
      return;
    }
    navigate(`/claim/${itemId}`);
  };

  const doAction = async () => {
    if (!item || !confirmAction) return;
    setActionLoading(true);
    try {
      if (confirmAction === "resolve") {
        const updated = await itemsApi.resolve(item.id);
        setItem(updated);
        toast.success("已标记为已解决");
      } else {
        const updated = await itemsApi.unpublish(item.id);
        setItem(updated);
        toast.success("已下架");
      }
      setConfirmAction(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const submitReport = async () => {
    if (!item) return;
    if (!isAuthenticated) {
      navigate("/login", { state: { from: `/items/${item.id}` } });
      return;
    }
    setReporting(true);
    try {
      await itemsApi.report(item.id, `${reportReason}${reportDetail ? `：${reportDetail}` : ""}`);
      toast.success("举报已提交，管理员会尽快处理");
      setReportOpen(false);
      setReportDetail("");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setReporting(false);
    }
  };

  if (loading) {
    return (
      <div className="page-shell py-8">
        <Skeleton className="mb-6 h-4 w-28" />
        <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
          <Skeleton className="aspect-[4/3] rounded-2xl" />
          <div className="space-y-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-4/5" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-md" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="page-shell py-16">
        <EmptyState
          title="没有找到这条信息"
          description={error || "它可能已经被删除、下架或审核中。"}
          action={
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => navigate(-1)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                返回
              </Button>
              <Button asChild>
                <Link to="/">回首页</Link>
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const typedOwner = user && item.owner.id === user.id;
  const claimAvailable = item.type === "FOUND" && item.status === "ACTIVE" && !typedOwner;
  const hasPendingClaim = item.my_claim?.status === "PENDING";
  const claimLocked = item.my_claim?.status === "LOCKED";
  const claimVerified = item.my_claim?.status === "VERIFIED";

  return (
    <div className="page-shell py-6 sm:py-8">
      <div className="mb-5 flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="-ml-2">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          返回
        </Button>
        <div className="flex items-center gap-2">
          <ItemStatusBadge status={item.status} />
          <span className="text-[11px] text-muted-foreground">编号 CF-{String(item.id).padStart(4, "0")}</span>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.08fr_0.92fr]">
        <div>
          <div className="surface-card overflow-hidden">
            <div className="relative aspect-[4/3] bg-muted">
              {images[activeImage] ? (
                <img
                  src={images[activeImage].url}
                  alt={`${item.title}的图片 ${activeImage + 1}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <CategoryIcon category={item.category} className="h-16 w-16 text-primary/30" />
                </div>
              )}
              <div className="absolute left-4 top-4 flex gap-2">
                <Badge className="border-0 bg-slate-950/60 text-white backdrop-blur">
                  <CategoryIcon category={item.category} className="h-3 w-3" />
                  {item.category}
                </Badge>
                <Badge
                  className={cn(
                    "border-0 backdrop-blur",
                    item.type === "LOST" ? "bg-warning/90 text-white" : "bg-primary/90 text-white",
                  )}
                >
                  {ITEM_TYPE_LABEL[item.type]}
                </Badge>
              </div>
              {images.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveImage((index) => (index - 1 + images.length) % images.length)}
                    className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/50 text-white backdrop-blur transition-colors hover:bg-slate-950/70"
                    aria-label="上一张图片"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveImage((index) => (index + 1) % images.length)}
                    className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/50 text-white backdrop-blur transition-colors hover:bg-slate-950/70"
                    aria-label="下一张图片"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                </>
              ) : null}
            </div>
            {images.length > 1 ? (
              <div className="flex gap-2 p-3">
                {images.map((image, index) => (
                  <button
                    key={image.id}
                    type="button"
                    onClick={() => setActiveImage(index)}
                    className={cn(
                      "h-14 w-16 overflow-hidden rounded-md border-2 transition-colors",
                      activeImage === index ? "border-primary" : "border-transparent opacity-65 hover:opacity-100",
                    )}
                    aria-label={`查看第 ${index + 1} 张图片`}
                    aria-pressed={activeImage === index}
                  >
                    <img src={image.thumb_url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <article className="mt-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight sm:text-[1.7rem]">{item.title}</h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                    {timeAgo(item.occurred_at)}发布
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.location_name}
                  </span>
                </p>
              </div>
            </div>

            <div className="mt-6 surface-card p-5">
              <h2 className="text-sm font-semibold">物品描述</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted-foreground">
                {item.description}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {item.colors.map((color) => (
                  <span
                    key={color}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-muted-foreground"
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/10 dark:border-white/20"
                      style={{ backgroundColor: COLOR_SWATCHES[color] }}
                    />
                    {color}
                  </span>
                ))}
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-muted-foreground">
                  <CategoryIcon category={item.category} className="h-3 w-3" />
                  {item.category}
                </span>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="surface-card flex items-start gap-3 p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <CalendarClock className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] text-muted-foreground">发生时间</p>
                  <p className="mt-1 text-sm font-medium">{formatFullDate(item.occurred_at)}</p>
                </div>
              </div>
              <div className="surface-card flex items-start gap-3 p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan/10 text-cyan-700 dark:text-cyan-400">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] text-muted-foreground">向量索引状态</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
                    {item.embedding_status === "ready" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                        已建立索引
                      </>
                    ) : item.embedding_status === "pending" ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-warning" aria-hidden="true" />
                        正在后台计算
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                        计算失败
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>
          </article>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="surface-card overflow-hidden">
            <div className="border-b border-border bg-muted/20 p-5">
              <div className="flex items-center gap-3">
                <Avatar name={item.owner.nickname} color={item.owner.avatar_color} size="lg" />
                <div>
                  <p className="text-sm font-semibold">{item.owner.nickname}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                    <UserRound className="h-3 w-3" aria-hidden="true" />
                    {ITEM_TYPE_LABEL[item.type]}发布者
                    {isOwner ? " · 这是你发布的信息" : ""}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4 p-5">
              {isOwner ? (
                <>
                  <div className="rounded-lg border border-primary/15 bg-primary/[0.035] p-3 text-xs leading-relaxed text-muted-foreground">
                    发布者可以编辑信息、标记已解决或下架。产生认领申请后将不能再编辑。
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <Link to={`/publish/${item.id}/edit`}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        编辑
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-danger hover:text-danger"
                      disabled={item.status === "RESOLVED" || item.status === "REJECTED"}
                      onClick={() => setConfirmAction("unpublish")}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      下架
                    </Button>
                  </div>
                  <Button
                    variant="success"
                    className="w-full"
                    disabled={item.status === "RESOLVED" || item.status === "REJECTED"}
                    onClick={() => setConfirmAction("resolve")}
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    标记为已解决
                  </Button>
                  {item.status === "RESOLVED" ? (
                    <Button variant="ghost" size="sm" className="w-full" asChild>
                      <Link to="/profile">查看我的发布</Link>
                    </Button>
                  ) : null}
                </>
              ) : claimVerified && item.my_claim_code ? (
                <div className="rounded-xl border border-success/20 bg-success/[0.055] p-4">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    你已通过匿名核验
                  </p>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                    出示下方认领码，与拾主当面核对物品后确认交接。
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2.5">
                    <span className="font-mono text-xl font-bold tracking-[0.22em] text-foreground">
                      {item.my_claim_code.code}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => void copyCode(item.my_claim_code!.code)}
                      aria-label="复制认领码"
                    >
                      {copied ? <Check className="h-4 w-4 text-success" /> : <ClipboardCopy className="h-4 w-4" />}
                    </Button>
                  </div>
                  <Button className="mt-3 w-full" size="sm" asChild>
                    <Link to="/profile">
                      前往认领码页
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              ) : claimLocked ? (
                <div className="rounded-xl border border-danger/20 bg-danger/[0.05] p-4">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-red-600 dark:text-red-400">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    核验通道已锁定
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    该物品的核验次数已用尽。为避免冒领，系统不再开放重试。
                  </p>
                </div>
              ) : hasPendingClaim ? (
                <div className="rounded-xl border border-warning/20 bg-warning/[0.06] p-4">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-700 dark:text-amber-400">
                    <Clock3 className="h-4 w-4" aria-hidden="true" />
                    等待冷却后可重试
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {cooldown.done ? "冷却已结束，可以重新核验。" : `${cooldown.label}，已答对的题数不会反馈。`}
                  </p>
                  <Button
                    className="mt-3 w-full"
                    size="sm"
                    disabled={!cooldown.done}
                    onClick={goClaim}
                  >
                    {cooldown.done ? "重新核验" : cooldown.label}
                  </Button>
                </div>
              ) : claimAvailable ? (
                <>
                  <div className="rounded-lg border border-border bg-muted/30 p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                      匿名特征核验
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                      回答 {item.secret_questions.length} 个隐藏问题，答对至少{" "}
                      {Math.ceil(item.secret_questions.length * 2 / 3)} 题即可获得认领码。
                      系统不会逐题反馈对错，答案仅以哈希保存。
                    </p>
                  </div>
                  <Button className="w-full" size="lg" onClick={goClaim}>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    申请认领
                  </Button>
                  <p className="text-center text-[10px] text-muted-foreground">
                    失败后需冷却 30 分钟，累计 3 次未通过将锁定
                  </p>
                </>
              ) : (
                <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                  {item.type === "LOST"
                    ? "这是一条失物信息。如果你捡到了相似物品，可以发布一条拾物信息。"
                    : item.status === "RESOLVED"
                      ? "这件物品已经完成交接，感谢关注。"
                      : "该物品当前暂不可申请认领。"}
                  {item.type === "LOST" ? (
                    <Button variant="outline" size="sm" className="mt-3 w-full" asChild>
                      <Link to="/publish">发布拾物信息</Link>
                    </Button>
                  ) : null}
                </div>
              )}

              {!isOwner ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-muted-foreground"
                  onClick={() => {
                    if (!isAuthenticated) {
                      navigate("/login", { state: { from: `/items/${item.id}` } });
                      return;
                    }
                    setReportOpen(true);
                  }}
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  举报这条信息
                </Button>
              ) : null}
            </div>
          </div>

          <div className="surface-card p-3">
            <CampusMap
              selected={{ lat: item.location_lat, lng: item.location_lng, name: item.location_name }}
              staticLabel={item.location_name}
              
            />
          </div>

          {item.secret_questions.length > 0 ? (
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                拾主设置了 {item.secret_questions.length} 个隐藏问题
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                这些问题只有真正了解物品细节的人才能答对。问题内容不会在公开列表展示。
              </p>
            </div>
          ) : null}
        </aside>
      </div>

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>举报这条信息</DialogTitle>
            <DialogDescription>
              请选择最符合的原因。管理员会核实并处理，举报人信息不会向对方公开。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="report-reason">举报原因</Label>
              <Select
                id="report-reason"
                value={reportReason}
                onChange={(event) => setReportReason(event.target.value)}
                className="mt-2"
              >
                {REPORT_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="report-detail">补充说明（选填）</Label>
              <Textarea
                id="report-detail"
                value={reportDetail}
                onChange={(event) => setReportDetail(event.target.value)}
                placeholder="可以补充具体问题，帮助管理员判断"
                className="mt-2"
                maxLength={160}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportOpen(false)}>
              取消
            </Button>
            <Button variant="destructive" onClick={() => void submitReport()} loading={reporting}>
              提交举报
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(confirmAction)} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmAction === "resolve" ? "标记为已解决？" : "下架这条信息？"}</DialogTitle>
            <DialogDescription>
              {confirmAction === "resolve"
                ? "确认物品已经回到主人手中。标记后仍会保留在历史记录里。"
                : "下架后其他同学将看不到这条信息。如仍有进行中的认领，系统会阻止下架。"}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmAction(null)}>
              再想想
            </Button>
            <Button
              variant={confirmAction === "resolve" ? "success" : "destructive"}
              loading={actionLoading}
              onClick={() => void doAction()}
            >
              确认{confirmAction === "resolve" ? "标记" : "下架"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

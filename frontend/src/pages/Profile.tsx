import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  ClipboardCopy,
  Clock3,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/api/client";
import { claimsApi } from "@/api/claims";
import { itemsApi } from "@/api/items";
import { EmptyState } from "@/components/EmptyState";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClaimCodeStatusBadge, ClaimStatusBadge, ItemStatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/hooks/useAuth";
import { usePageTitle } from "@/hooks/usePageTitle";
import { CATEGORIES } from "@/lib/constants";
import { cn, copyToClipboard, formatDateTime, timeAgo } from "@/lib/utils";
import type { ClaimCodeCard, ClaimBrief, Item, MyClaims } from "@/types";

export default function ProfilePage() {
  usePageTitle("个人中心");
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = ["items", "claims", "codes"].includes(searchParams.get("tab") || "")
    ? (searchParams.get("tab") as string)
    : "items";
  const [tab, setTab] = useState(initialTab);
  const [items, setItems] = useState<Item[]>([]);
  const [claims, setClaims] = useState<MyClaims | null>(null);
  const [loadingItems, setLoadingItems] = useState(true);
  const [loadingClaims, setLoadingClaims] = useState(true);
  const [itemAction, setItemAction] = useState<{ item: Item; type: "resolve" | "unpublish" } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [codeAction, setCodeAction] = useState<ClaimCodeCard | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [confirmingCode, setConfirmingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    setLoadingItems(true);
    try {
      const data = await itemsApi.list({ mine: true, page_size: 50, sort: "newest" });
      setItems(data.items);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoadingItems(false);
    }
  }, []);

  const loadClaims = useCallback(async () => {
    setLoadingClaims(true);
    try {
      const data = await claimsApi.mine(1, 50);
      setClaims(data);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoadingClaims(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
    void loadClaims();
  }, [loadClaims, loadItems]);

  const changeTab = (value: string) => {
    setTab(value);
    setSearchParams(value === "items" ? {} : { tab: value }, { replace: true });
  };

  const doItemAction = async () => {
    if (!itemAction) return;
    setActionLoading(true);
    try {
      if (itemAction.type === "resolve") {
        await itemsApi.resolve(itemAction.item.id);
        toast.success("已标记为已解决");
      } else {
        await itemsApi.unpublish(itemAction.item.id);
        toast.success("信息已下架");
      }
      setItemAction(null);
      await Promise.all([loadItems(), loadClaims()]);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const copyCode = async (code: string) => {
    const success = await copyToClipboard(code);
    if (success) {
      setCopiedCode(code);
      toast.success("认领码已复制");
      window.setTimeout(() => setCopiedCode(null), 1600);
    } else {
      toast.error("复制失败");
    }
  };

  const confirmCode = async () => {
    if (!codeAction) return;
    if (codeInput.trim().length !== 6) {
      toast.error("请输入完整的 6 位认领码");
      return;
    }
    setConfirmingCode(true);
    try {
      const result = await claimsApi.confirmCode(codeAction.claim_id, codeInput.trim().toUpperCase());
      toast.success(result.message);
      setCodeAction(null);
      setCodeInput("");
      await Promise.all([loadItems(), loadClaims()]);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setConfirmingCode(false);
    }
  };

  if (!user) return null;

  const activeItems = items.filter((item) => item.status === "ACTIVE").length;
  const verifiedClaims = claims?.claims.filter((claim) => claim.status === "VERIFIED").length || 0;
  const issuedCodes = claims?.codes.filter((code) => code.status === "ISSUED").length || 0;

  return (
    <div className="page-shell py-8 sm:py-10">
      <section className="relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-soft sm:p-8">
        <div className="pointer-events-none absolute inset-0 bg-soft-gradient" />
        <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <Avatar name={user.nickname} color={user.avatar_color} size="lg" className="h-16 w-16 text-xl" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{user.nickname}</h1>
                <Badge variant={user.role === "admin" ? "danger" : "primary"}>
                  {user.role === "admin" ? "管理员" : "校园用户"}
                </Badge>
              </div>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                  {user.student_no}
                </span>
                <span className="inline-flex items-center gap-1">
                  <BadgeCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  校园账号已登录
                </span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link to="/notifications">
                <Clock3 className="h-4 w-4" aria-hidden="true" />
                站内消息
              </Link>
            </Button>
            <Button asChild>
              <Link to="/publish">
                <Plus className="h-4 w-4" aria-hidden="true" />
                发布新信息
              </Link>
            </Button>
          </div>
        </div>

        <div className="relative mt-6 grid grid-cols-3 gap-3">
          {[
            { label: "发布总数", value: items.length, hint: `${activeItems} 条寻找中` },
            { label: "通过核验", value: verifiedClaims, hint: "我发起的认领" },
            { label: "有效认领码", value: issuedCodes, hint: "待交接" },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-border/70 bg-background/55 p-3 backdrop-blur sm:p-4">
              <p className="text-[10px] text-muted-foreground sm:text-xs">{stat.label}</p>
              <p className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">{stat.value}</p>
              <p className="mt-0.5 hidden text-[10px] text-muted-foreground sm:block">{stat.hint}</p>
            </div>
          ))}
        </div>
      </section>

      <Tabs value={tab} onValueChange={changeTab} className="mt-7">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <TabsList>
            <TabsTrigger value="items">我发布的</TabsTrigger>
            <TabsTrigger value="claims">我认领的</TabsTrigger>
            <TabsTrigger value="codes">我的认领码</TabsTrigger>
          </TabsList>
          <p className="text-[11px] text-muted-foreground">所有核验记录仅保留答案哈希与对错布尔值</p>
        </div>

        <TabsContent value="items">
          {loadingItems ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-28 rounded-xl" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title="还没有发布过信息"
              description="丢失或捡到东西时，发布一条带照片的线索，智能匹配会帮你找到它。"
              action={
                <Button asChild>
                  <Link to="/publish">发布第一条信息</Link>
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <article key={item.id} className="surface-card flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
                  <Link
                    to={`/items/${item.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg"
                  >
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {item.images[0] ? (
                        <img
                          src={item.images[0].thumb_url}
                          alt={`${item.title}的缩略图`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                          无图片
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={item.type === "FOUND" ? "primary" : "warning"}>
                          {item.type === "FOUND" ? "拾物" : "失物"}
                        </Badge>
                        <ItemStatusBadge status={item.status} />
                        <span className="text-[10px] text-muted-foreground">{item.category}</span>
                      </div>
                      <h3 className="mt-1.5 line-clamp-1 text-sm font-semibold">{item.title}</h3>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span>{item.location_name}</span>
                        <span>{timeAgo(item.created_at)}发布</span>
                        <span>向量：{item.embedding_status === "ready" ? "已就绪" : item.embedding_status === "pending" ? "计算中" : "失败"}</span>
                      </p>
                    </div>
                  </Link>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                    <Button variant="ghost" size="sm" asChild>
                      <Link to={`/items/${item.id}`}>
                        查看
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                    {item.status !== "RESOLVED" && item.status !== "REJECTED" ? (
                      <>
                        <Button variant="outline" size="sm" asChild>
                          <Link to={`/publish/${item.id}/edit`}>
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            编辑
                          </Link>
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setItemAction({ item, type: "unpublish" })}>
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          下架
                        </Button>
                        <Button variant="success" size="sm" onClick={() => setItemAction({ item, type: "resolve" })}>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          已解决
                        </Button>
                      </>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="claims">
          {loadingClaims ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-32 rounded-xl" />
              ))}
            </div>
          ) : !claims || claims.claims.length === 0 ? (
            <EmptyState
              title="还没有认领记录"
              description="在拾物详情页申请认领，并通过隐藏特征核验后，记录会出现在这里。"
              action={
                <Button asChild>
                  <Link to="/search">去寻找线索</Link>
                </Button>
              }
              icon={<KeyRound className="h-6 w-6 text-primary" />}
            />
          ) : (
            <div className="space-y-3">
              {claims.claims.map((claim) => (
                <ClaimRow key={claim.id} claim={claim} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="codes">
          {loadingClaims ? (
            <div className="space-y-3">
              {Array.from({ length: 2 }).map((_, index) => (
                <Skeleton key={index} className="h-40 rounded-xl" />
              ))}
            </div>
          ) : !claims || claims.codes.length === 0 ? (
            <EmptyState
              title="还没有认领码"
              description="核验通过后系统会生成 6 位认领码，你可以在交接时出示或核销。"
              action={
                <Button asChild>
                  <Link to="/search">去看候选线索</Link>
                </Button>
              }
              icon={<KeyRound className="h-6 w-6 text-primary" />}
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {claims.codes.map((code) => (
                <article key={code.code} className="surface-card overflow-hidden">
                  <div className="flex items-center gap-3 border-b border-border bg-muted/20 p-4">
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-md bg-muted">
                      {code.cover_url ? (
                        <img src={code.cover_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <KeyRound className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-sm font-semibold">{code.item_title}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        我是{code.role === "claimant" ? "认领方" : "拾主"} · 签发于 {formatDateTime(code.issued_at)}
                      </p>
                    </div>
                    <ClaimCodeStatusBadge status={code.status} />
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-4 py-3">
                      <span className="font-mono text-2xl font-bold tracking-[0.22em]">{code.code}</span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => void copyCode(code.code)}
                        aria-label="复制认领码"
                      >
                        {copiedCode === code.code ? (
                          <Check className="h-4 w-4 text-success" />
                        ) : (
                          <ClipboardCopy className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <Button variant="ghost" size="sm" asChild>
                        <Link to={`/items/${code.item_id}`}>
                          查看物品
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                      {code.can_confirm ? (
                        <Button
                          size="sm"
                          onClick={() => {
                            setCodeAction(code);
                            setCodeInput("");
                          }}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          确认交接
                        </Button>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">
                          {code.status === "USED" ? "已完成交接" : "认领码不可用"}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(itemAction)} onOpenChange={(open) => !open && setItemAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {itemAction?.type === "resolve" ? "标记为已解决？" : "下架这条信息？"}
            </DialogTitle>
            <DialogDescription>
              {itemAction?.type === "resolve"
                ? `确认《${itemAction?.item.title}》已经完成交接。`
                : "下架后其他同学将无法看到这条信息；如有进行中的认领，系统会阻止操作。"}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setItemAction(null)}>
              取消
            </Button>
            <Button
              variant={itemAction?.type === "resolve" ? "success" : "destructive"}
              loading={actionLoading}
              onClick={() => void doItemAction()}
            >
              确认操作
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(codeAction)} onOpenChange={(open) => !open && setCodeAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认物品交接</DialogTitle>
            <DialogDescription>
              请核对物品后输入 6 位认领码。核销后物品将标记为已解决，操作不可撤销。
              {codeAction ? `（${codeAction.item_title}）` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="confirm-code">认领码</Label>
            <Input
              id="confirm-code"
              value={codeInput}
              onChange={(event) => setCodeInput(event.target.value.toUpperCase().slice(0, 6))}
              placeholder="输入 6 位认领码"
              autoComplete="off"
              className="text-center font-mono text-xl tracking-[0.3em]"
              maxLength={6}
              autoFocus
            />
            <p className="text-[11px] text-muted-foreground">
              提示：同一认领记录的有效认领码显示在上方卡片中。
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCodeAction(null)}>
              取消
            </Button>
            <Button onClick={() => void confirmCode()} loading={confirmingCode} disabled={codeInput.length !== 6}>
              确认交接
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ClaimRow({ claim }: { claim: ClaimBrief }) {
  return (
    <article className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <Link to={`/items/${claim.item_id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
          {claim.cover_url ? (
            <img src={claim.cover_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center">
              <KeyRound className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <ClaimStatusBadge status={claim.status} />
            <Badge variant="outline">{claim.role === "claimant" ? "我是认领方" : "我是拾主"}</Badge>
          </div>
          <p className="mt-1.5 line-clamp-1 text-sm font-semibold">{claim.item_title}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            共 {claim.questions_count} 题 · 需答对 {claim.required_correct} 题 · 已尝试 {claim.attempt_count} 次
          </p>
          {claim.cooldown_until && claim.status === "PENDING" ? (
            <p className="mt-1 text-[10px] text-warning">冷却至 {formatDateTime(claim.cooldown_until)}</p>
          ) : null}
        </div>
      </Link>
      <div className="flex shrink-0 items-center gap-2">
        {claim.status === "VERIFIED" && claim.code ? (
          <div className="rounded-md border border-success/20 bg-success/5 px-3 py-1.5 text-center">
            <p className="text-[9px] text-muted-foreground">认领码</p>
            <p className="font-mono text-sm font-bold tracking-[0.16em]">{claim.code.code}</p>
          </div>
        ) : claim.status === "PENDING" ? (
          <Button variant="outline" size="sm" asChild>
            <Link to={`/claim/${claim.item_id}`}>
              <Loader2 className="h-3.5 w-3.5" aria-hidden="true" />
              继续核验
            </Link>
          </Button>
        ) : null}
        <Button variant="ghost" size="icon-sm" asChild aria-label="查看物品">
          <Link to={`/items/${claim.item_id}`}>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </article>
  );
}

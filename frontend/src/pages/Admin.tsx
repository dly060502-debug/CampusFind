import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AreaChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Check,
  Cpu,
  Gauge,
  Inbox,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { adminApi } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { systemApi } from "@/api/system";
import { CategoryIcon } from "@/components/CategoryIcon";
import { PageHeader } from "@/components/PageHeader";
import { ItemStatusBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/input";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useTheme } from "@/hooks/useTheme";
import { cn, formatDateTime, percent, timeAgo } from "@/lib/utils";
import type { AdminStats, HealthInfo, Item, ReportItem } from "@/types";

const CATEGORY_COLORS_LIGHT = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7"];
const CATEGORY_COLORS_DARK = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300", "#9085e9"];
const TREND_LIGHT = { items: "#2a78d6", claims: "#eb6834" };
const TREND_DARK = { items: "#3987e5", claims: "#d95926" };

type AdminTab = "overview" | "pending" | "reports";

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-lifted">
      <p className="text-[11px] font-medium text-foreground">{label}</p>
      {payload.map((entry: any) => (
        <p key={entry.dataKey} className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          {entry.name}：<span className="font-semibold text-foreground">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

function PieTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const entry = payload[0];
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-lifted">
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.payload.fill }} />
        {entry.name}
      </p>
      <p className="mt-1 text-sm font-semibold text-foreground">{entry.value} 条</p>
    </div>
  );
}

export default function AdminPage() {
  usePageTitle("管理后台");
  const { resolved } = useTheme();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [pending, setPending] = useState<Item[]>([]);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Item | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [reportTarget, setReportTarget] = useState<{ report: ReportItem; action: "resolve" | "dismiss" } | null>(null);

  const chartColors = resolved === "dark" ? CATEGORY_COLORS_DARK : CATEGORY_COLORS_LIGHT;
  const trendColors = resolved === "dark" ? TREND_DARK : TREND_LIGHT;
  const totalCategory = stats?.category_distribution.reduce((sum, row) => sum + row.value, 0) || 0;

  const loadStats = useCallback(async () => {
    try {
      const data = await adminApi.stats();
      setStats(data);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }, []);

  const loadPending = useCallback(async () => {
    setPendingLoading(true);
    try {
      const data = await adminApi.pending(page, 10);
      setPending(data.items);
      setPendingTotal(data.total);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPendingLoading(false);
    }
  }, [page]);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    try {
      const data = await adminApi.reports("OPEN");
      setReports(data.items);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setReportsLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    await Promise.all([loadStats(), loadPending(), loadReports()]);
    try {
      setHealth(await systemApi.health());
    } catch {
      setHealth(null);
    }
    setLoading(false);
  }, [loadPending, loadReports, loadStats]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const approve = async (item: Item) => {
    setReviewingId(item.id);
    try {
      await adminApi.review(item.id, "approve");
      toast.success(`《${item.title}》审核通过`);
      await Promise.all([loadPending(), loadStats()]);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setReviewingId(null);
    }
  };

  const reject = async () => {
    if (!rejectTarget) return;
    setReviewingId(rejectTarget.id);
    try {
      await adminApi.review(rejectTarget.id, "reject", rejectReason.trim() || undefined);
      toast.success("已驳回该条信息");
      setRejectTarget(null);
      setRejectReason("");
      await Promise.all([loadPending(), loadStats()]);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setReviewingId(null);
    }
  };

  const rebuild = async (item: Item) => {
    try {
      await adminApi.rebuildEmbedding(item.id);
      toast.success("已加入嵌入重建队列");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const handleReport = async () => {
    if (!reportTarget) return;
    try {
      await adminApi.handleReport(reportTarget.report.id, reportTarget.action);
      toast.success(reportTarget.action === "resolve" ? "举报已处理，相关物品已下架" : "举报已忽略");
      setReportTarget(null);
      await Promise.all([loadReports(), loadStats(), loadPending()]);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const NAV = [
    { key: "overview" as const, label: "数据概览", icon: BarChart3 },
    { key: "pending" as const, label: "待审核", icon: Inbox, count: pendingTotal },
    { key: "reports" as const, label: "举报处理", icon: AlertTriangle, count: reports.length },
  ];

  if (loading && !stats) {
    return (
      <div className="page-shell py-8">
        <Skeleton className="h-8 w-52" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-32 rounded-xl" />
          ))}
        </div>
        <Skeleton className="mt-5 h-[360px] rounded-xl" />
      </div>
    );
  }

  return (
    <div className="page-shell py-8 sm:py-10">
      <PageHeader
        eyebrow="Operations"
        title="管理后台"
        description="审核校园信息、处理举报，并从匹配与核验数据中观察平台运行状态。"
        actions={
          <Button variant="outline" onClick={() => void loadAll()} loading={loading}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            刷新数据
          </Button>
        }
      />

      <div className="mt-7 grid gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <nav className="surface-card p-2" aria-label="管理后台导航">
            <div className="hidden p-3 lg:block">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                Workspace
              </p>
            </div>
            <div className="flex gap-1 overflow-x-auto lg:flex-col">
              {NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={cn(
                      "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors",
                      tab === item.key
                        ? "bg-primary/[0.08] text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                    aria-current={tab === item.key ? "page" : undefined}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span className="whitespace-nowrap">{item.label}</span>
                    {item.count ? (
                      <span className="ml-auto rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                        {item.count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 hidden border-t border-border p-3 lg:block">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                System
              </p>
              <div className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
                </span>
                服务运行中
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <Cpu className="h-3 w-3" aria-hidden="true" />
                {health?.models.vector_backend || "本地向量库"}
              </p>
            </div>
          </nav>
        </aside>

        <div className="min-w-0 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: "累计发布量",
                value: stats?.total_items ?? 0,
                hint: `近 7 天新增 ${stats?.published_last_7d ?? 0} 条`,
                icon: Inbox,
                tone: "primary",
              },
              {
                label: "匹配成功率",
                value: percent(stats?.match_rate ?? 0, 1),
                hint: "产生过认领申请的物品占比",
                icon: Activity,
                tone: "cyan",
              },
              {
                label: "核验通过率",
                value: percent(stats?.verification_pass_rate ?? 0, 1),
                hint: `共 ${stats?.claim_request_count ?? 0} 条认领记录`,
                icon: ShieldCheck,
                tone: "success",
              },
              {
                label: "待处理",
                value: (stats?.pending_review ?? 0) + (stats?.pending_reports ?? 0),
                hint: `${stats?.pending_review ?? 0} 条待审核 · ${stats?.pending_reports ?? 0} 条举报`,
                icon: AlertTriangle,
                tone: "warning",
              },
            ].map((card) => {
              const Icon = card.icon;
              const toneClass =
                card.tone === "cyan"
                  ? "bg-cyan/10 text-cyan-700 dark:text-cyan-400"
                  : card.tone === "success"
                    ? "bg-success/10 text-emerald-700 dark:text-emerald-400"
                    : card.tone === "warning"
                      ? "bg-warning/10 text-amber-700 dark:text-amber-400"
                      : "bg-primary/10 text-primary";
              return (
                <div key={card.label} className="surface-card p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-muted-foreground">{card.label}</p>
                    <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", toneClass)}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-bold tracking-tight">{card.value}</p>
                  <p className="mt-1 text-[10px] text-muted-foreground">{card.hint}</p>
                </div>
              );
            })}
          </div>

          {tab === "overview" ? (
            <>
              <div className="grid gap-5 xl:grid-cols-[1.3fr_0.7fr]">
                <section className="surface-card p-5 sm:p-6" aria-labelledby="trend-title">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 id="trend-title" className="text-sm font-semibold">近 7 天趋势</h2>
                      <p className="mt-1 text-[11px] text-muted-foreground">发布量与认领申请量</p>
                    </div>
                    <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: trendColors.items }} />
                        新发布 · 最新 {stats?.trend.at(-1)?.items ?? 0}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: trendColors.claims }} />
                        认领申请 · 最新 {stats?.trend.at(-1)?.claims ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="mt-5 h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={stats?.trend || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                        <CartesianGrid stroke="hsl(var(--chart-grid))" strokeDasharray="3 5" vertical={false} />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 10, fill: "hsl(var(--chart-axis))" }}
                          axisLine={false}
                          tickLine={false}
                          dy={8}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 10, fill: "hsl(var(--chart-axis))" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip content={<ChartTooltip />} cursor={{ stroke: "hsl(var(--border))" }} />
                        <Line
                          type="monotone"
                          dataKey="items"
                          name="新发布"
                          stroke={trendColors.items}
                          strokeWidth={2}
                          dot={false}
                          activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--card))" }}
                          isAnimationActive={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="claims"
                          name="认领申请"
                          stroke={trendColors.claims}
                          strokeWidth={2}
                          dot={false}
                          activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--card))" }}
                          isAnimationActive={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <table className="sr-only">
                    <caption>近 7 天发布与认领趋势</caption>
                    <thead>
                      <tr><th>日期</th><th>新发布</th><th>认领申请</th></tr>
                    </thead>
                    <tbody>
                      {(stats?.trend || []).map((row) => (
                        <tr key={row.date}><td>{row.date}</td><td>{row.items}</td><td>{row.claims}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </section>

                <section className="surface-card p-5 sm:p-6" aria-labelledby="category-title">
                  <div>
                    <h2 id="category-title" className="text-sm font-semibold">类别分布</h2>
                    <p className="mt-1 text-[11px] text-muted-foreground">全部发布信息 · 共 {totalCategory} 条</p>
                  </div>
                  <div className="relative mt-3 h-[190px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats?.category_distribution || []}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={58}
                          outerRadius={82}
                          paddingAngle={2}
                          stroke="hsl(var(--card))"
                          strokeWidth={2}
                          isAnimationActive={false}
                        >
                          {(stats?.category_distribution || []).map((entry, index) => (
                            <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />
                          ))}
                        </Pie>
                        <Tooltip content={<PieTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-2xl font-bold">{totalCategory}</span>
                      <span className="text-[10px] text-muted-foreground">已发布</span>
                    </div>
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {(stats?.category_distribution || []).map((row, index) => (
                      <li key={row.name} className="flex items-center gap-2 text-[11px]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: chartColors[index % chartColors.length] }}
                        />
                        <span className="text-muted-foreground">{row.name}</span>
                        <span className="ml-auto font-medium">{row.value}</span>
                        <span className="w-9 text-right text-[10px] text-muted-foreground">
                          {totalCategory ? percent(row.value / totalCategory, 0) : "0%"}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <table className="sr-only">
                    <caption>物品类别分布</caption>
                    <thead><tr><th>类别</th><th>数量</th></tr></thead>
                    <tbody>
                      {(stats?.category_distribution || []).map((row) => (
                        <tr key={row.name}><td>{row.name}</td><td>{row.value}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <section className="surface-card p-5">
                  <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                    <Cpu className="h-4 w-4 text-primary" aria-hidden="true" />
                    AI 服务状态
                  </h2>
                  <div className="mt-4 space-y-3">
                    {[
                      {
                        label: "文本嵌入",
                        value: health?.models.text_model || "—",
                        ready: health?.models.text_loaded,
                      },
                      {
                        label: "图像嵌入",
                        value: health?.models.image_model || "—",
                        ready: health?.models.image_loaded,
                      },
                      {
                        label: "向量存储",
                        value: health?.models.vector_backend || "—",
                        ready: true,
                      },
                    ].map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-3 text-xs">
                        <span className="text-muted-foreground">{row.label}</span>
                        <span className="flex items-center gap-1.5 font-mono text-[10px]">
                          <span className={cn("h-1.5 w-1.5 rounded-full", row.ready ? "bg-success" : "bg-warning")} />
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                  {!health?.models.text_loaded || !health?.models.image_loaded ? (
                    <p className="mt-4 rounded-lg bg-warning/[0.07] px-3 py-2 text-[10px] leading-relaxed text-amber-700 dark:text-amber-400">
                      重型模型当前未加载，系统已自动切换到启发式降级方案，接口与演示流程不受影响。
                    </p>
                  ) : (
                    <p className="mt-4 rounded-lg bg-success/[0.06] px-3 py-2 text-[10px] leading-relaxed text-emerald-700 dark:text-emerald-400">
                      语义模型已加载，文本与图像通道均使用向量编码。
                    </p>
                  )}
                  {stats?.embedding_failed ? (
                    <p className="mt-2 flex items-center gap-1 rounded-lg bg-danger/[0.06] px-3 py-2 text-[10px] text-red-600 dark:text-red-400">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      有 {stats.embedding_failed} 条记录嵌入失败，可在待审核列表尝试重建。
                    </p>
                  ) : null}
                </section>

                <section className="surface-card p-5">
                  <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                    <Gauge className="h-4 w-4 text-primary" aria-hidden="true" />
                    数据概览
                  </h2>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    {[
                      { label: "已解决物品", value: stats?.resolved_items ?? 0 },
                      { label: "认领记录", value: stats?.claim_request_count ?? 0 },
                      { label: "待审核", value: stats?.pending_review ?? 0 },
                      { label: "待处理举报", value: stats?.pending_reports ?? 0 },
                    ].map((row) => (
                      <div key={row.label} className="rounded-lg border border-border bg-muted/20 p-3">
                        <p className="text-[10px] text-muted-foreground">{row.label}</p>
                        <p className="mt-1 text-xl font-bold">{row.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2.5 text-[11px]">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      注册用户
                    </span>
                    <span className="font-semibold">{health?.database.users ?? "—"}</span>
                  </div>
                </section>
              </div>

              <section className="surface-card p-4 sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold">快捷操作</h2>
                  <Badge variant="outline">管理员</Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setTab("pending")}>
                    <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
                    审核待发布信息
                    {stats?.pending_review ? (
                      <span className="rounded-full bg-primary/10 px-1.5 text-[10px] text-primary">
                        {stats.pending_review}
                      </span>
                    ) : null}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setTab("reports")}>
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    处理举报
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/search">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      体验智能检索
                    </Link>
                  </Button>
                </div>
              </section>
            </>
          ) : tab === "pending" ? (
            <section className="surface-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
                <div>
                  <h2 className="text-sm font-semibold">待审核物品</h2>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    共 {pendingTotal} 条 · 新发布信息默认不公开
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => void loadPending()} loading={pendingLoading}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  刷新
                </Button>
              </div>

              {pendingLoading ? (
                <div className="space-y-3 p-5">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <Skeleton key={index} className="h-20 rounded-lg" />
                  ))}
                </div>
              ) : pending.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/10">
                    <Check className="h-6 w-6 text-success" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-sm font-semibold">待审核队列已清空</p>
                  <p className="mt-1 text-xs text-muted-foreground">新发布的信息会自动出现在这里。</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/25 text-[10px] uppercase tracking-wide text-muted-foreground">
                        <th className="px-5 py-3 font-medium">物品</th>
                        <th className="px-3 py-3 font-medium">类型 / 类别</th>
                        <th className="px-3 py-3 font-medium">发布者</th>
                        <th className="px-3 py-3 font-medium">时间</th>
                        <th className="px-5 py-3 text-right font-medium">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pending.map((item) => (
                        <tr key={item.id} className="border-b border-border/70 last:border-0 hover:bg-muted/20">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              <div className="h-12 w-16 shrink-0 overflow-hidden rounded-md bg-muted">
                                {item.images[0] ? (
                                  <img src={item.images[0].thumb_url} alt="" className="h-full w-full object-cover" />
                                ) : (
                                  <div className="flex h-full items-center justify-center">
                                    <CategoryIcon category={item.category} className="h-4 w-4 text-muted-foreground" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <Link to={`/items/${item.id}`} className="line-clamp-1 font-medium hover:text-primary">
                                  {item.title}
                                </Link>
                                <p className="mt-0.5 line-clamp-1 text-[10px] text-muted-foreground">
                                  {item.location_name}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap gap-1">
                              <Badge variant={item.type === "FOUND" ? "primary" : "warning"}>
                                {item.type === "FOUND" ? "拾物" : "失物"}
                              </Badge>
                              <Badge variant="outline">{item.category}</Badge>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-[11px] text-muted-foreground">{item.owner.nickname}</td>
                          <td className="px-3 py-3 text-[11px] text-muted-foreground">
                            <p>{timeAgo(item.created_at)}</p>
                            <p className="mt-0.5 text-[10px]">{formatDateTime(item.occurred_at)}</p>
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button variant="ghost" size="sm" asChild>
                                <Link to={`/items/${item.id}`}>
                                  查看
                                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                                </Link>
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => void rebuild(item)}
                                aria-label={`重建《${item.title}》的嵌入`}
                                title="重建嵌入"
                              >
                                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => {
                                  setRejectTarget(item);
                                  setRejectReason("");
                                }}
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                驳回
                              </Button>
                              <Button
                                variant="success"
                                size="sm"
                                loading={reviewingId === item.id}
                                onClick={() => void approve(item)}
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                通过
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {pendingTotal > 10 ? (
                <div className="flex items-center justify-center gap-3 border-t border-border p-4">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                    上一页
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {page} / {Math.ceil(pendingTotal / 10)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= Math.ceil(pendingTotal / 10)}
                    onClick={() => setPage((value) => value + 1)}
                  >
                    下一页
                  </Button>
                </div>
              ) : null}
            </section>
          ) : (
            <section className="surface-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
                <div>
                  <h2 className="text-sm font-semibold">举报处理</h2>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    待处理 {reports.length} 条 · 处理后会通知发布者
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => void loadReports()} loading={reportsLoading}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  刷新
                </Button>
              </div>
              {reportsLoading ? (
                <div className="space-y-3 p-5">
                  {Array.from({ length: 2 }).map((_, index) => (
                    <Skeleton key={index} className="h-20 rounded-lg" />
                  ))}
                </div>
              ) : reports.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/10">
                    <ShieldCheck className="h-6 w-6 text-success" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-sm font-semibold">没有待处理举报</p>
                  <p className="mt-1 text-xs text-muted-foreground">社区目前看起来很友好。</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {reports.map((report) => (
                    <div key={report.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <Link to={`/items/${report.item_id}`} className="line-clamp-1 text-sm font-medium hover:text-primary">
                            {report.item_title}
                          </Link>
                          <p className="mt-1 text-xs text-muted-foreground">{report.reason}</p>
                          <p className="mt-1 text-[10px] text-muted-foreground/70">
                            举报人：{report.reporter_nickname} · {formatDateTime(report.created_at)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button variant="ghost" size="sm" onClick={() => setReportTarget({ report, action: "dismiss" })}>
                          忽略
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => setReportTarget({ report, action: "resolve" })}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          处理并下架
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>驳回发布</DialogTitle>
            <DialogDescription>
              《{rejectTarget?.title}》将不会公开展示，发布者会收到审核未通过的通知。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reject-reason">驳回原因</Label>
            <Textarea
              id="reject-reason"
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              placeholder="例如：描述过于笼统，无法帮助失主识别"
              maxLength={200}
              className="min-h-[88px]"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              取消
            </Button>
            <Button variant="destructive" loading={reviewingId === rejectTarget?.id} onClick={() => void reject()}>
              确认驳回
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(reportTarget)} onOpenChange={(open) => !open && setReportTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reportTarget?.action === "resolve" ? "处理举报并下架物品？" : "忽略这条举报？"}
            </DialogTitle>
            <DialogDescription>
              {reportTarget?.action === "resolve"
                ? `物品《${reportTarget?.report.item_title}》将被下架，发布者会收到通知。`
                : "忽略后举报将被标记为已处理，物品保持公开。"}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportTarget(null)}>
              取消
            </Button>
            <Button
              variant={reportTarget?.action === "resolve" ? "destructive" : "default"}
              onClick={() => void handleReport()}
            >
              确认
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  ClipboardCopy,
  Clock3,
  Fingerprint,
  KeyRound,
  LockKeyhole,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/api/client";
import { claimsApi } from "@/api/claims";
import { itemsApi } from "@/api/items";
import { ClaimForm } from "@/components/claim/ClaimForm";
import { CategoryIcon } from "@/components/CategoryIcon";
import { EmptyState } from "@/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { useCountdown } from "@/hooks/useCountdown";
import { usePageTitle } from "@/hooks/usePageTitle";
import { copyToClipboard, formatFullDate } from "@/lib/utils";
import type { ClaimVerifyResult, ItemDetail } from "@/types";

export default function ClaimPage() {
  const { id } = useParams();
  const itemId = Number(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const [item, setItem] = useState<ItemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ClaimVerifyResult | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [copied, setCopied] = useState(false);

  usePageTitle("匿名认领核验");
  const cooldown = useCountdown(result?.cooldown_until || item?.my_claim?.cooldown_until);
  const passed = result?.passed || (item?.my_claim?.status === "VERIFIED" && Boolean(item.my_claim_code));
  const code = result?.claim_code || item?.my_claim_code?.code;
  const locked = result?.status === "LOCKED" || item?.my_claim?.status === "LOCKED";

  const load = useCallback(async () => {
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
    void load();
  }, [load]);

  const submit = async (answers: { question_id: number; answer_hash: string }[]) => {
    setSubmitting(true);
    try {
      const data = await claimsApi.submit(itemId, answers);
      setResult(data);
      if (data.passed) {
        toast.success("核验通过，认领码已生成");
        void load();
      } else {
        toast.error(data.message);
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const copy = async () => {
    if (!code) return;
    const success = await copyToClipboard(code);
    if (success) {
      setCopied(true);
      toast.success("认领码已复制");
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  if (loading) {
    return (
      <div className="page-shell py-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <Skeleton className="h-[440px] rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="page-shell py-16">
        <EmptyState
          title="无法加载核验信息"
          description={error || "物品可能已下架或链接有误。"}
          action={<Button onClick={() => navigate(-1)}>返回上一页</Button>}
        />
      </div>
    );
  }

  const isOwner = user?.id === item.owner.id;
  const waitingForCooldown =
    item.my_claim?.status === "PENDING" && !cooldown.done && !result && !passed && !locked;
  const notEligibleReason = isOwner
    ? "这是你自己发布的拾物，不能对自己的信息发起认领。"
    : item.status !== "ACTIVE"
      ? "该物品当前已不在可认领状态。"
      : "该物品当前暂不支持发起匿名核验。";

  return (
    <div className="page-shell py-6 sm:py-8">
      <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="-ml-2 mb-5">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回物品详情
      </Button>

      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Anonymous verification</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">匿名特征核验</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          请根据你对物品的真实了解回答拾主设置的隐藏问题。系统只显示“已记录”，不会逐题反馈对错；
          通过后生成一次性认领码，双方当面核对物品后完成交接。
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_350px]">
        <section className="min-w-0">
          {passed && code ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="surface-card overflow-hidden"
            >
              <div className="relative overflow-hidden bg-brand-gradient px-6 py-10 text-center text-white">
                <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full border-[22px] border-white/20" />
                <div className="absolute -bottom-16 -left-8 h-40 w-40 rounded-full bg-white/10 blur-lg" />
                <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30 backdrop-blur">
                  <BadgeCheck className="h-9 w-9" aria-hidden="true" />
                </div>
                <h2 className="relative mt-4 text-2xl font-bold">核验通过</h2>
                <p className="relative mx-auto mt-2 max-w-sm text-sm leading-6 text-white/75">
                  你已经证明自己了解这件物品的关键特征。下面是本次认领的一次性认领码。
                </p>
              </div>
              <div className="p-6">
                <div className="rounded-xl border border-success/20 bg-success/[0.045] p-5 text-center">
                  <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-emerald-700/80 dark:text-emerald-400/80">
                    认领码
                  </p>
                  <div className="mt-3 flex items-center justify-center gap-3">
                    <span className="font-mono text-4xl font-bold tracking-[0.25em] text-foreground sm:text-5xl">
                      {code}
                    </span>
                    <Button variant="outline" size="icon" onClick={() => void copy()} aria-label="复制认领码">
                      {copied ? <Check className="h-4 w-4 text-success" /> : <ClipboardCopy className="h-4 w-4" />}
                    </Button>
                  </div>
                  <p className="mt-3 text-[11px] text-muted-foreground">
                    有效期内仅可核销一次 · 请勿将认领码转发给他人
                  </p>
                </div>

                <div className="mt-6 space-y-4">
                  <h3 className="text-sm font-semibold">接下来怎么做</h3>
                  {[
                    { step: "01", title: "联系拾主并约定时间", text: "通过站内消息或双方约定，在校园公共区域见面。" },
                    { step: "02", title: "当面核对物品细节", text: "确认外观、附件与描述一致后，出示认领码。" },
                    { step: "03", title: "任一方确认交接", text: "在“我的认领码”页核销认领码，物品状态自动变为已解决。" },
                  ].map((row) => (
                    <div key={row.step} className="flex gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[10px] font-semibold text-muted-foreground">
                        {row.step}
                      </span>
                      <div>
                        <p className="text-sm font-medium">{row.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{row.text}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                  <Button className="flex-1" asChild>
                    <Link to="/profile">
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      前往我的认领码
                    </Link>
                  </Button>
                  <Button variant="outline" className="flex-1" asChild>
                    <Link to={`/items/${item.id}`}>返回物品详情</Link>
                  </Button>
                </div>
              </div>
            </motion.div>
          ) : locked ? (
            <div className="surface-card p-8 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-danger/10">
                <LockKeyhole className="h-8 w-8 text-danger" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-xl font-bold">核验通道已锁定</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                同一用户对同一物品最多尝试 3 次。为保护拾主和失主双方，该物品暂不再向你开放认领核验。
              </p>
              <div className="mt-6 flex justify-center gap-2">
                <Button variant="outline" asChild>
                  <Link to={`/items/${item.id}`}>返回物品详情</Link>
                </Button>
                <Button asChild>
                  <Link to="/search">继续检索其他线索</Link>
                </Button>
              </div>
            </div>
          ) : result && !result.passed ? (
            <div className="surface-card p-8 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-warning/10">
                <XCircle className="h-8 w-8 text-warning" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-xl font-bold">本次核验未通过</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                特征不匹配。为了不泄露答案，我们不会告知具体答错的是哪一题。
                请补充更多细节后重试，或确认这件物品是否真的属于你。
              </p>
              <div className="mx-auto mt-5 flex max-w-xs items-center justify-between rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs">
                <span className="text-muted-foreground">剩余尝试次数</span>
                <span className="font-semibold">{result.attempts_left} 次</span>
              </div>
              <div className="mx-auto mt-3 flex max-w-xs items-center justify-between rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                  冷却状态
                </span>
                <span className="font-medium">{cooldown.done ? "可重试" : cooldown.label}</span>
              </div>
              <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
                <Button
                  disabled={!cooldown.done}
                  onClick={() => {
                    setResult(null);
                    setFormKey((value) => value + 1);
                  }}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  {cooldown.done ? "重新核验" : cooldown.label}
                </Button>
                <Button variant="outline" asChild>
                  <Link to={`/items/${item.id}`}>返回详情</Link>
                </Button>
              </div>
            </div>
          ) : waitingForCooldown ? (
            <div className="surface-card p-8 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-warning/10">
                <Clock3 className="h-8 w-8 text-warning" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-xl font-bold">核验冷却中</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                上一次核验未通过，需要等待冷却结束才能再次尝试。冷却期间不会展示任何关于正确答案的信息。
              </p>
              <div className="mx-auto mt-5 flex max-w-xs items-center justify-between rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs">
                <span className="text-muted-foreground">剩余尝试次数</span>
                <span className="font-semibold">
                  {Math.max(0, 3 - (item.my_claim?.attempt_count || 0))} 次
                </span>
              </div>
              <div className="mx-auto mt-3 flex max-w-xs items-center justify-between rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs">
                <span className="text-muted-foreground">冷却剩余</span>
                <span className="font-medium">{cooldown.label}</span>
              </div>
              <div className="mt-6 flex justify-center gap-2">
                <Button variant="outline" asChild>
                  <Link to={`/items/${item.id}`}>返回物品详情</Link>
                </Button>
                <Button disabled>{cooldown.label}</Button>
              </div>
            </div>
          ) : isOwner || !item.can_claim ? (
            <div className="surface-card p-8 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                <ShieldCheck className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-xl font-bold">当前不可发起核验</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">{notEligibleReason}</p>
              <div className="mt-6 flex justify-center gap-2">
                <Button variant="outline" asChild>
                  <Link to={`/items/${item.id}`}>返回物品详情</Link>
                </Button>
                {item.my_claim?.status === "PENDING" && cooldown.done ? (
                  <Button
                    onClick={() => {
                      setResult(null);
                      setFormKey((value) => value + 1);
                    }}
                  >
                    重新核验
                  </Button>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="surface-card p-5 sm:p-6">
              <div className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <p className="text-sm font-semibold">隐藏特征问答</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    共 {item.secret_questions.length} 题 · 答对至少{" "}
                    {Math.ceil((item.secret_questions.length * 2) / 3)} 题即可通过
                  </p>
                </div>
                <Badge variant="primary">
                  <Fingerprint className="h-3 w-3" aria-hidden="true" />
                  匿名核验
                </Badge>
              </div>
              <ClaimForm
                key={formKey}
                questions={item.secret_questions}
                loading={submitting}
                onSubmit={submit}
              />
            </div>
          )}
        </section>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="surface-card overflow-hidden">
            <div className="aspect-[16/9] bg-muted">
              {item.images[0] ? (
                <img
                  src={item.images[0].thumb_url}
                  alt={`${item.title}的图片`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <CategoryIcon category={item.category} className="h-10 w-10 text-primary/30" />
                </div>
              )}
            </div>
            <div className="p-4">
              <Badge variant="outline" className="mb-2">
                <CategoryIcon category={item.category} className="h-3 w-3" />
                {item.category}
              </Badge>
              <h2 className="line-clamp-2 text-sm font-semibold">{item.title}</h2>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                {item.description}
              </p>
              <dl className="mt-3 space-y-2 border-t border-border pt-3 text-[11px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">拾获地点</dt>
                  <dd className="text-right font-medium">{item.location_name}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">拾获时间</dt>
                  <dd className="text-right font-medium">{formatFullDate(item.occurred_at)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">拾主</dt>
                  <dd className="text-right font-medium">{item.owner.nickname}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">坐标</dt>
                  <dd className="text-right font-mono text-[10px] font-medium">
                    {item.location_lat.toFixed(4)}, {item.location_lng.toFixed(4)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              我们如何保护双方
            </p>
            <ul className="mt-3 space-y-2.5 text-[11px] leading-relaxed text-muted-foreground">
              <li className="flex gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                隐藏答案只以 SHA-256 哈希保存，服务端不存明文。
              </li>
              <li className="flex gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                失败不告知具体题目，避免通过排除法猜答案。
              </li>
              <li className="flex gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                每件物品最多尝试 3 次，失败冷却 30 分钟，超限锁定。
              </li>
              <li className="flex gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                认领码一次核销，交接后保留完整核验日志。
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-primary/15 bg-primary/[0.035] p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              温馨提示
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
              请在校园内的公共区域完成当面对接，不要向对方转账或支付任何“保管费”。
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

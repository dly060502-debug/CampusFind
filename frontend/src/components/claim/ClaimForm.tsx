import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, LockKeyhole, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { cn, sha256Answer } from "@/lib/utils";
import type { SecretQuestion } from "@/types";

interface ClaimFormProps {
  questions: SecretQuestion[];
  loading?: boolean;
  onSubmit: (answers: { question_id: number; answer_hash: string }[]) => Promise<void> | void;
}

export function ClaimForm({ questions, loading = false, onSubmit }: ClaimFormProps) {
  const ordered = useMemo(
    () => [...questions].sort((a, b) => a.order - b.order),
    [questions],
  );
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [hashes, setHashes] = useState<Record<number, string>>({});
  const [hashLoading, setHashLoading] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);

  const current = ordered[step];
  const total = ordered.length;
  const progress = total === 0 ? 0 : ((reviewMode ? total : step) / total) * 100;
  const currentAnswer = current ? answers[current.id] || "" : "";
  const recordedCount = Object.keys(hashes).length;

  const recordAnswer = async () => {
    if (!current) return;
    if (!currentAnswer.trim()) {
      toast.error("请先填写你的答案");
      return;
    }
    setHashLoading(true);
    try {
      const digest = await sha256Answer(currentAnswer);
      setHashes((prev) => ({ ...prev, [current.id]: digest }));
      if (step >= total - 1) {
        setReviewMode(true);
      } else {
        setStep((value) => value + 1);
      }
    } catch {
      toast.error("本地哈希计算失败，请刷新页面后重试");
    } finally {
      setHashLoading(false);
    }
  };

  const submit = async () => {
    if (Object.keys(hashes).length !== total) {
      toast.error("请完成全部问题");
      return;
    }
    await onSubmit(
      ordered.map((question) => ({
        question_id: question.id,
        answer_hash: hashes[question.id],
      })),
    );
  };

  if (total === 0) {
    return (
      <div className="rounded-xl border border-warning/30 bg-warning/5 p-6 text-sm text-amber-700 dark:text-amber-400">
        这条拾物没有设置隐藏问题，暂时无法进行匿名核验。
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-medium text-foreground">
            {reviewMode ? "确认并提交" : `第 ${step + 1} 题 / 共 ${total} 题`}
          </span>
          <span className="flex items-center gap-1 text-muted-foreground">
            <LockKeyhole className="h-3 w-3" aria-hidden="true" />
            已记录 {recordedCount}/{total} · 不显示对错
          </span>
        </div>
        <Progress value={progress} label="认领核验进度" />
      </div>

      {!reviewMode && current ? (
        <div className="surface-card p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
              {step + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-6 text-foreground">{current.question_text}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                尽量回答准确的关键词；提交后只会显示“已记录”，不会提示本题对错。
              </p>
            </div>
            {hashes[current.id] ? (
              <Badge variant="success">
                <Check className="h-3 w-3" aria-hidden="true" />
                已记录
              </Badge>
            ) : null}
          </div>

          <div className="mt-5">
            <Label htmlFor={`answer-${current.id}`} className="sr-only">
              {current.question_text}
            </Label>
            <Input
              id={`answer-${current.id}`}
              value={currentAnswer}
              onChange={(event) =>
                setAnswers((prev) => ({ ...prev, [current.id]: event.target.value }))
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void recordAnswer();
                }
              }}
              placeholder="输入你的答案"
              autoComplete="off"
              maxLength={80}
              autoFocus
            />
          </div>

          <div className="mt-5 flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={step === 0}
              onClick={() => setStep((value) => Math.max(0, value - 1))}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              上一题
            </Button>
            <Button type="button" onClick={() => void recordAnswer()} loading={hashLoading}>
              记录并继续
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : (
        <div className="surface-card p-5 sm:p-6">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            确认提交核验答案
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            系统将在服务端统一比对 {total} 个答案哈希，答对至少{" "}
            {Math.ceil((total * 2) / 3)} 题即可通过。提交前请确认你了解这件物品的细节。
          </p>
          <div className="mt-4 space-y-2">
            {ordered.map((question, index) => (
              <div
                key={question.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-muted/25 px-3 py-2.5"
              >
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                  {question.question_text}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                  <Check className="h-3 w-3" aria-hidden="true" />
                  已记录
                </span>
              </div>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setReviewMode(false);
                setStep(0);
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              检查答案
            </Button>
            <Button type="button" onClick={() => void submit()} loading={loading}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              提交核验
            </Button>
          </div>
        </div>
      )}

      <div className={cn("flex items-start gap-2 rounded-lg bg-muted/40 px-3 py-2.5 text-[10px] text-muted-foreground")}>
        <LockKeyhole className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
        答案在浏览器内完成 SHA-256 哈希后上传，服务端不接收也不保存明文。每次失败后需冷却 30 分钟，连续 3 次失败会锁定。
      </div>
    </div>
  );
}

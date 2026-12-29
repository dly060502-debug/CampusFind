import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  ChevronDown,
  Clock3,
  MapPin,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ScoreChart } from "@/components/ScoreChart";
import { COLOR_SWATCHES, ITEM_TYPE_LABEL } from "@/lib/constants";
import { cn, formatDistance, percent, timeAgo } from "@/lib/utils";
import type { MatchResult } from "@/types";

export function MatchCard({
  result,
  rank,
  defaultExpanded = false,
}: {
  result: MatchResult;
  rank: number;
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const { item, scores, reasons } = result;
  const cover = item.images[0];

  return (
    <article className="surface-card overflow-hidden transition-shadow hover:shadow-md">
      <button
        type="button"
        className="flex w-full items-stretch gap-3 p-3 text-left sm:gap-4 sm:p-4"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        aria-controls={`match-detail-${item.id}`}
      >
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-muted sm:h-28 sm:w-32">
          {cover ? (
            <img
              src={cover.thumb_url}
              alt={`${item.title}的物品图片`}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <CategoryIcon category={item.category} className="h-8 w-8 text-primary/40" />
            </div>
          )}
          <span className="absolute left-1.5 top-1.5 rounded-full bg-slate-950/75 px-2 py-0.5 text-[10px] font-semibold text-white">
            #{rank}
          </span>
        </div>

        <div className="min-w-0 flex-1 py-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">
              <CategoryIcon category={item.category} className="h-3 w-3" />
              {item.category}
            </Badge>
            <Badge variant={item.type === "FOUND" ? "primary" : "warning"}>
              {ITEM_TYPE_LABEL[item.type]}
            </Badge>
            {result.distance_m != null ? (
              <span className="text-[11px] text-muted-foreground">
                相距 {formatDistance(result.distance_m)}
              </span>
            ) : null}
          </div>
          <h3 className="mt-1.5 line-clamp-1 text-[15px] font-semibold text-foreground">
            {item.title}
          </h3>
          <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{item.description}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {item.location_name}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock3 className="h-3 w-3" aria-hidden="true" />
              {timeAgo(item.occurred_at)}
            </span>
            <span className="inline-flex items-center gap-1">
              {item.colors.slice(0, 2).map((color) => (
                <span
                  key={color}
                  className="h-2.5 w-2.5 rounded-full border border-black/10 dark:border-white/20"
                  style={{ backgroundColor: COLOR_SWATCHES[color] }}
                  title={color}
                />
              ))}
              {item.colors.slice(0, 2).join("、")}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end justify-between gap-2 py-0.5">
          <div className="relative flex h-14 w-14 flex-col items-center justify-center rounded-full border border-primary/15 bg-primary/[0.06] sm:h-16 sm:w-16">
            <span className="text-lg font-bold leading-none text-primary sm:text-xl">
              {Math.round(scores.total * 100)}
            </span>
            <span className="mt-0.5 text-[9px] text-muted-foreground">相似度</span>
          </div>
          <ChevronDown
            className={cn(
              "h-4 w-4 text-muted-foreground transition-transform duration-200",
              expanded && "rotate-180",
            )}
            aria-hidden="true"
          />
        </div>
      </button>

      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            id={`match-detail-${item.id}`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="border-t border-border/70 bg-muted/25 px-4 py-4 sm:px-5">
              <div className="grid gap-4 md:grid-cols-[1fr_auto]">
                <div>
                  <div className="mb-3 flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <WandSparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    匹配理由
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {reasons.map((reason) => (
                      <span
                        key={reason}
                        className="inline-flex items-center gap-1 rounded-full border border-primary/10 bg-card px-2.5 py-1 text-[11px] text-foreground/80 shadow-sm"
                      >
                        <Sparkles className="h-3 w-3 text-primary/70" aria-hidden="true" />
                        {reason}
                      </span>
                    ))}
                  </div>
                  <ScoreChart scores={scores} className="mt-4 max-w-md" />
                </div>
                <div className="flex items-end justify-end">
                  <Button asChild size="sm" className="gap-1.5">
                    <Link to={`/items/${item.id}`}>
                      查看详情
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </div>
              <p className="mt-3 text-[10px] text-muted-foreground/70">
                综合相似度 {percent(scores.total)} · 文本 {percent(scores.text)} · 图像{" "}
                {percent(scores.image)} · 结构化 {percent(scores.struct)}
              </p>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </article>
  );
}

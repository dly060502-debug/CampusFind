import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Clock3, MapPin, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ItemStatusBadge } from "@/components/StatusBadge";
import { COLOR_SWATCHES, ITEM_TYPE_LABEL } from "@/lib/constants";
import { cn, percent, timeAgo } from "@/lib/utils";
import type { Item } from "@/types";

export function ItemCard({
  item,
  score,
  index = 0,
  className,
}: {
  item: Item;
  score?: number;
  index?: number;
  className?: string;
}) {
  const cover = item.images[0];
  const isLost = item.type === "LOST";

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.4, delay: Math.min(index * 0.045, 0.3) }}
      className={cn("group h-full", className)}
    >
      <Link
        to={`/items/${item.id}`}
        className="surface-card surface-hover flex h-full flex-col overflow-hidden focus-visible:ring-2 focus-visible:ring-primary/60"
        aria-label={`${ITEM_TYPE_LABEL[item.type]}：${item.title}`}
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-muted">
          {cover ? (
            <img
              src={cover.thumb_url}
              alt={`${item.title}的物品图片`}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-soft-gradient">
              <CategoryIcon category={item.category} className="h-12 w-12 text-primary/40" />
            </div>
          )}
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-slate-950/45 to-transparent p-3">
            <div className="flex flex-wrap gap-1.5">
              <Badge
                className={cn(
                  "border-0 text-white shadow-sm backdrop-blur",
                  isLost ? "bg-warning/90" : "bg-primary/90",
                )}
              >
                {ITEM_TYPE_LABEL[item.type]}
              </Badge>
              <Badge variant="outline" className="border-white/20 bg-slate-950/35 text-white backdrop-blur">
                <CategoryIcon category={item.category} className="h-3 w-3" />
                {item.category}
              </Badge>
            </div>
            {score != null ? (
              <span className="flex items-center gap-1 rounded-full bg-white/92 px-2.5 py-1 text-xs font-bold text-primary shadow-sm backdrop-blur">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {percent(score)}
              </span>
            ) : null}
          </div>
          {!cover ? null : <span className="absolute inset-0 bg-slate-950/0 transition-colors group-hover:bg-slate-950/[0.035]" />}
        </div>

        <div className="flex flex-1 flex-col p-4">
          <div className="mb-2 flex items-start justify-between gap-3">
            <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
              {item.title}
            </h3>
            <ItemStatusBadge status={item.status} />
          </div>
          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {item.description}
          </p>

          <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-primary/70" aria-hidden="true" />
              <span className="truncate">{item.location_name}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Clock3 className="h-3.5 w-3.5 shrink-0 text-primary/70" aria-hidden="true" />
              {timeAgo(item.occurred_at)}
            </span>
          </div>

          <div className="mt-auto flex items-center justify-between border-t border-border/70 pt-3">
            <div className="flex items-center gap-1.5">
              {item.colors.slice(0, 4).map((color) => (
                <span
                  key={color}
                  className="h-3.5 w-3.5 rounded-full border border-black/10 shadow-inner dark:border-white/20"
                  style={{ backgroundColor: COLOR_SWATCHES[color] || "#CBD5E1" }}
                  title={color}
                  aria-label={color}
                />
              ))}
              <span className="ml-1 text-[11px] text-muted-foreground">
                {item.colors.slice(0, 2).join(" · ") || "未标注颜色"}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Avatar name={item.owner.nickname} color={item.owner.avatar_color} size="sm" className="h-5 w-5 text-[9px]" />
              <span className="text-[11px] text-muted-foreground">{item.owner.nickname}</span>
            </div>
          </div>
        </div>
      </Link>
    </motion.article>
  );
}

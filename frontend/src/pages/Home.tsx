import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Camera,
  ChevronRight,
  Cpu,
  Fingerprint,
  ImagePlus,
  MapPin,
  Radar,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { itemsApi } from "@/api/items";
import { systemApi } from "@/api/system";
import { CategoryIcon } from "@/components/CategoryIcon";
import { EmptyState } from "@/components/EmptyState";
import { ItemCard } from "@/components/ItemCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CATEGORIES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { usePageTitle } from "@/hooks/usePageTitle";
import type { HealthInfo, Item, ItemType } from "@/types";

type FeedFilter = "ALL" | ItemType;
const EXAMPLES = ["蓝色保温杯 图书馆", "黑色降噪耳机 右耳有划痕", "昨天在南门丢了黄色卡套学生证"];

export default function HomePage() {
  usePageTitle();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"text" | "image">("text");
  const [query, setQuery] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [typeFilter, setTypeFilter] = useState<FeedFilter>("ALL");
  const [category, setCategory] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<HealthInfo | null>(null);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const data = await itemsApi.list({
        page_size: 9,
        type: typeFilter === "ALL" ? undefined : typeFilter,
        category: category || undefined,
        sort: "newest",
      });
      setItems(data.items);
      setTotal(data.pagination.total);
    } catch {
      toast.error("加载最新信息失败，请确认后端已启动");
    } finally {
      setLoading(false);
    }
  }, [typeFilter, category]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  useEffect(() => {
    systemApi
      .health()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const submitSearch = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (mode === "text") {
      if (!query.trim()) {
        toast.error("先描述一下丢失或捡到的物品吧");
        return;
      }
      navigate(`/search?q=${encodeURIComponent(query.trim())}`);
      return;
    }
    if (!imageFile) {
      toast.error("请选择一张物品照片");
      return;
    }
    navigate("/search", { state: { imageFile, query: query.trim() } });
  };

  const useExample = (example: string) => {
    setMode("text");
    setQuery(example);
  };

  const chips = ["全部", ...CATEGORIES];
  const heroItems = items.slice(0, 3);
  const engineLabel =
    health?.models.text_loaded || health?.models.image_loaded
      ? "语义模型已就绪"
      : "本地启发式引擎";

  return (
    <div>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-soft-gradient" />
        <div className="hero-grid absolute inset-x-0 top-0 h-[620px] opacity-55" />
        <div className="pointer-events-none absolute -right-32 top-10 h-96 w-96 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-24 top-56 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />

        <div className="page-shell relative pb-16 pt-12 sm:pt-16 lg:pb-24 lg:pt-20">
          <div className="grid items-center gap-14 lg:grid-cols-[1.12fr_0.88fr]">
            <div>
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur"
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
                </span>
                校园失物招领 · 多模态语义匹配
                <span className="text-border">|</span>
                <span className="text-primary">{engineLabel}</span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06 }}
                className="mt-6 max-w-2xl text-balance text-[2.35rem] font-bold leading-[1.14] tracking-tight sm:text-5xl lg:text-[3.4rem]"
              >
                让每一件遗落的物品，
                <br />
                都有<span className="gradient-text">回家的线索</span>。
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 }}
                className="mt-5 max-w-xl text-[15px] leading-7 text-muted-foreground"
              >
                描述丢失物品的外观与地点，或直接上传一张照片。寻迹融合文本、图像与结构化特征，
                从校园拾物中找出最可能的候选，再用隐藏特征匿名核验，安心完成交接。
              </motion.p>

              <motion.form
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.18 }}
                onSubmit={submitSearch}
                className="mt-8 max-w-2xl"
              >
                <div className="surface-card overflow-hidden p-2 shadow-lifted">
                  <div className="flex items-center gap-1 px-2 pb-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setMode("text")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                        mode === "text"
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-muted",
                      )}
                      aria-pressed={mode === "text"}
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      文字描述
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("image")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                        mode === "image"
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-muted",
                      )}
                      aria-pressed={mode === "image"}
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      拍照 / 以图搜图
                    </button>
                  </div>

                  {mode === "image" ? (
                    <div className="px-1 pb-2">
                      {imagePreview ? (
                        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-2">
                          <img
                            src={imagePreview}
                            alt="待检索物品照片预览"
                            className="h-16 w-16 rounded-md object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{imageFile?.name}</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              可补充一句描述，提升匹配效果
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setImageFile(null)}
                            aria-label="移除已选图片"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={(event) => {
                            event.preventDefault();
                            const file = event.dataTransfer.files?.[0];
                            if (file) setImageFile(file);
                          }}
                          className="flex w-full items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-muted/20 px-4 py-6 text-sm text-muted-foreground transition-colors hover:border-primary/35 hover:bg-primary/[0.025] hover:text-foreground"
                        >
                          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <ImagePlus className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <span className="text-left">
                            <span className="block font-medium text-foreground">点击选择或拖入一张照片</span>
                            <span className="mt-0.5 block text-xs">我们只会用它做本次检索，不会公开展示</span>
                          </span>
                        </button>
                      )}
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        aria-label="上传检索图片"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) setImageFile(file);
                          event.target.value = "";
                        }}
                      />
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <label htmlFor="home-search" className="sr-only">
                      搜索失物或拾物
                    </label>
                    <div className="relative flex-1">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        id="home-search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder={
                          mode === "image"
                            ? "补充描述，例如：蓝色保温杯，杯身有贴纸"
                            : "试试描述：昨天在图书馆丢了一副黑色降噪耳机…"
                        }
                        className="h-12 w-full rounded-md border border-input bg-background/60 pl-11 pr-4 text-sm outline-none transition-colors placeholder:text-muted-foreground/65 focus:border-primary/45 focus:bg-card"
                      />
                    </div>
                    <Button type="submit" size="lg" className="h-12 shrink-0 px-6">
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      智能查找
                    </Button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-muted-foreground">试试：</span>
                  {EXAMPLES.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => useExample(example)}
                      className="rounded-full border border-border/80 bg-card/60 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/30 hover:text-primary"
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </motion.form>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <BadgeCheck className="h-4 w-4 text-success" aria-hidden="true" />
                  已收录 {total || 60}+ 条校园信息
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="h-4 w-4 text-primary" aria-hidden="true" />
                  纯 CPU 本地运行
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Fingerprint className="h-4 w-4 text-cyan-600" aria-hidden="true" />
                  答案不以明文存储
                </span>
              </div>
            </div>

            <div className="relative hidden h-[460px] lg:block">
              <div className="absolute right-3 top-4 h-64 w-64 rounded-full bg-cyan-400/15 blur-3xl" />
              <motion.div
                initial={{ opacity: 0, y: 24, rotate: 2 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                transition={{ delay: 0.2, duration: 0.55 }}
                className="absolute right-10 top-3 w-[320px] overflow-hidden rounded-2xl border border-white/60 bg-card shadow-lifted"
              >
                <div className="aspect-[4/3] overflow-hidden bg-muted">
                  {heroItems[0]?.images[0] ? (
                    <img
                      src={heroItems[0].images[0].url}
                      alt={`${heroItems[0].title}的图片`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full bg-soft-gradient" />
                  )}
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                      AI 候选 #1
                    </span>
                    <span className="text-[10px] text-muted-foreground">刚刚匹配</span>
                  </div>
                  <p className="mt-2 line-clamp-1 text-sm font-semibold">
                    {heroItems[0]?.title || "蓝色保温杯，杯身有小猫贴纸"}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {heroItems[0]?.location_name || "第一教学楼"}
                  </p>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.42 }}
                className="absolute bottom-9 left-0 w-[235px] rounded-2xl border border-border bg-card p-4 shadow-lifted"
              >
                <div className="flex items-center gap-2 text-xs font-medium">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-gradient text-white">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  多模态融合评分
                </div>
                <div className="mt-4 flex items-end gap-2">
                  <span className="text-4xl font-bold tracking-tight text-primary">92</span>
                  <span className="mb-1 text-xs text-muted-foreground">/ 100</span>
                </div>
                <div className="mt-3 space-y-2">
                  {[
                    ["文本语义", "88%", "#2a78d6"],
                    ["图像特征", "94%", "#1baf7a"],
                    ["结构化", "91%", "#eb6834"],
                  ].map(([label, value, color]) => (
                    <div key={label} className="grid grid-cols-[3.8rem_1fr_2rem] items-center gap-2">
                      <span className="text-[9px] text-muted-foreground">{label}</span>
                      <span className="h-1 overflow-hidden rounded-full bg-muted">
                        <span
                          className="block h-full rounded-full"
                          style={{ width: value, backgroundColor: color }}
                        />
                      </span>
                      <span className="text-right text-[9px] font-semibold">{value}</span>
                    </div>
                  ))}
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.55 }}
                className="absolute bottom-24 right-4 rounded-xl border border-border bg-card/90 px-3.5 py-2.5 shadow-soft backdrop-blur"
              >
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-success/12">
                    <BadgeCheck className="h-4 w-4 text-success" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold">匿名核验通过</p>
                    <p className="text-[9px] text-muted-foreground">认领码 · N7K2QP</p>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      <section className="page-shell">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Fresh clues</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight">最新线索</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-border bg-card p-1">
              {[
                { key: "ALL", label: "全部" },
                { key: "LOST", label: "失物" },
                { key: "FOUND", label: "拾物" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTypeFilter(tab.key as FeedFilter)}
                  className={cn(
                    "rounded-sm px-3 py-1.5 text-xs font-medium transition-colors",
                    typeFilter === tab.key
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              asChild
              className="text-muted-foreground"
            >
              <Link to="/search">
                去检索
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="no-scrollbar -mx-1 mb-6 flex gap-2 overflow-x-auto px-1 pb-1">
          {chips.map((chip) => {
            const value = chip === "全部" ? null : chip;
            const active = category === value;
            return (
              <button
                key={chip}
                type="button"
                onClick={() => setCategory(value)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
                  active
                    ? "border-primary/20 bg-primary text-white shadow-sm"
                    : "border-border bg-card text-muted-foreground hover:border-primary/25 hover:text-foreground",
                )}
                aria-pressed={active}
              >
                {value ? <CategoryIcon category={value} className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                {chip}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="surface-card overflow-hidden">
                <Skeleton className="aspect-[4/3] rounded-none" />
                <div className="space-y-3 p-4">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-2/3" />
                  <div className="flex justify-between pt-2">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-3 w-14" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="这里暂时还没有线索"
            description="换个分类看看，或者发布一条信息，让更多同学帮你留意。"
            action={
              <Button asChild>
                <Link to="/publish">发布信息</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {items.map((item, index) => (
              <ItemCard key={item.id} item={item} index={index} />
            ))}
          </div>
        )}

        <div className="mt-8 flex justify-center">
          <Button variant="outline" asChild>
            <Link to="/search">
              进入智能检索
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      <section className="page-shell mt-20">
        <div className="overflow-hidden rounded-3xl border border-border bg-card">
          <div className="grid gap-0 lg:grid-cols-[0.85fr_1.15fr]">
            <div className="relative overflow-hidden bg-slate-950 p-8 text-white sm:p-10">
              <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-cyan-400/15 blur-2xl" />
              <div className="absolute -bottom-20 left-10 h-56 w-56 rounded-full bg-primary/30 blur-3xl" />
              <div className="relative">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs">
                  <Radar className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                  AI 能力嵌入关键环节
                </span>
                <h2 className="mt-6 text-3xl font-bold leading-tight tracking-tight">
                  不是关键词撞运气，
                  <br />
                  而是三路信号一起找。
                </h2>
                <p className="mt-4 text-sm leading-7 text-white/60">
                  文本语义理解描述里的意图，图像特征识别外观与主色，结构化信息判断时间、地点和类别。
                  三者归一化融合后再生成匹配理由，让每一次推荐都能被解释。
                </p>
                <div className="mt-8 space-y-4">
                  {[
                    { icon: Radar, title: "双路召回", text: "bge-small 文本向量 + Chinese-CLIP 图像向量" },
                    { icon: Fingerprint, title: "匿名核验", text: "SHA-256 哈希比对，不暴露任何正确答案" },
                    { icon: Cpu, title: "离线可跑", text: "模型缺失自动降级为 TF-IDF + 颜色直方图" },
                  ].map((feature) => (
                    <div key={feature.title} className="flex gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.06]">
                        <feature.icon className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-medium">{feature.title}</p>
                        <p className="mt-0.5 text-xs text-white/50">{feature.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-4 p-6 sm:grid-cols-2 sm:p-8">
              {[
                {
                  step: "01",
                  title: "描述或拍照",
                  text: "尽量包含类别、颜色、地点、时间等细节，也支持以图搜图。",
                },
                {
                  step: "02",
                  title: "查看候选与理由",
                  text: "每张候选卡片都展示分项相似度，告诉你为什么它值得关注。",
                },
                {
                  step: "03",
                  title: "匿名特征核验",
                  text: "回答拾主设置的隐藏问题，答对比例达标即可认领。",
                },
                {
                  step: "04",
                  title: "凭码当面交接",
                  text: "双方核对物品与 6 位认领码，确认后完成闭环。",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-border bg-background/50 p-5 transition-colors hover:border-primary/20 hover:bg-primary/[0.02]"
                >
                  <span className="font-mono text-xs font-semibold text-primary/60">{item.step}</span>
                  <h3 className="mt-3 text-sm font-semibold">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="page-shell mt-16">
        <div className="relative overflow-hidden rounded-3xl bg-brand-gradient px-6 py-12 text-center text-white shadow-glow sm:px-10">
          <div className="absolute inset-0 opacity-20">
            <div className="absolute -left-10 top-0 h-40 w-40 rounded-full border-[24px] border-white/40" />
            <div className="absolute right-10 bottom-0 h-48 w-48 rounded-full border-[32px] border-white/25" />
          </div>
          <div className="relative mx-auto max-w-2xl">
            <h2 className="text-2xl font-bold sm:text-3xl">捡到东西，或丢了东西？</h2>
            <p className="mt-3 text-sm leading-6 text-white/75">
              用一分钟发布一条清晰的线索，让下一位路过的人有机会帮你把它带回来。
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" className="bg-white text-primary hover:bg-white/90">
                <Link to="/publish">
                  发布失物 / 拾物
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/25 bg-white/10 text-white hover:bg-white/15 hover:text-white"
              >
                <Link to="/search">先去看看线索</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

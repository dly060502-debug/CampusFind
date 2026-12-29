import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeftRight,
  Camera,
  ChevronDown,
  Filter,
  ImageIcon,
  Loader2,
  MapPin,
  RotateCcw,
  Search as SearchIcon,
  SlidersHorizontal,
  Sparkles,
  WandSparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/api/client";
import { matchApi } from "@/api/match";
import { EmptyState } from "@/components/EmptyState";
import { MatchCard } from "@/components/MatchCard";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/hooks/usePageTitle";
import {
  CAMPUS_POIS,
  CATEGORIES,
  COLOR_SWATCHES,
  COLORS,
  TIME_WINDOWS,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { ItemType, MatchFilters, MatchResponse } from "@/types";

const CHANNEL_LABEL = { text: "文本", image: "图像", struct: "结构化" } as const;

interface SearchLocationState {
  imageFile?: File;
  query?: string;
}

export default function SearchPage() {
  usePageTitle("智能检索");
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const initialImage = (location.state as SearchLocationState | null)?.imageFile;
  const initialQuery = searchParams.get("q") || (location.state as SearchLocationState | null)?.query || "";

  const [query, setQuery] = useState(initialQuery);
  const [imageFile, setImageFile] = useState<File | null>(initialImage || null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [results, setResults] = useState<MatchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const seqRef = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const [itemType, setItemType] = useState<ItemType>(
    searchParams.get("type") === "LOST" ? "LOST" : "FOUND",
  );
  const [category, setCategory] = useState(searchParams.get("category") || "");
  const [colors, setColors] = useState<string[]>([]);
  const [timeWindow, setTimeWindow] = useState<number | null>(null);
  const [poiName, setPoiName] = useState("");
  const [radius, setRadius] = useState(500);

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const buildFilters = useCallback((): MatchFilters => {
    const poi = CAMPUS_POIS.find((item) => item.name === poiName);
    return {
      item_type: itemType,
      category: category || null,
      colors,
      time_window_hours: timeWindow,
      lat: poi?.lat ?? null,
      lng: poi?.lng ?? null,
      radius_m: poi ? radius : null,
    };
  }, [category, colors, itemType, poiName, radius, timeWindow]);

  const runSearch = useCallback(
    async (options?: {
      query?: string;
      image?: File | null;
      itemType?: ItemType;
      category?: string;
      colors?: string[];
      timeWindow?: number | null;
      poi?: string;
      radius?: number;
    }) => {
      const effectiveQuery = (options?.query ?? query).trim();
      const effectiveImage = options?.image !== undefined ? options.image : imageFile;
      if (!effectiveQuery && !effectiveImage) {
        toast.error("请先输入描述或上传一张照片");
        return;
      }
      const effectiveType = options?.itemType ?? itemType;
      const effectiveCategory = options?.category ?? category;
      const effectiveColors = options?.colors ?? colors;
      const effectiveWindow = options?.timeWindow !== undefined ? options.timeWindow : timeWindow;
      const effectivePoiName = options?.poi ?? poiName;
      const effectiveRadius = options?.radius ?? radius;
      const poi = CAMPUS_POIS.find((item) => item.name === effectivePoiName);

      const filters: MatchFilters = {
        item_type: effectiveType,
        category: effectiveCategory || null,
        colors: effectiveColors,
        time_window_hours: effectiveWindow,
        lat: poi?.lat ?? null,
        lng: poi?.lng ?? null,
        radius_m: poi ? effectiveRadius : null,
      };

      const seq = ++seqRef.current;
      setLoading(true);
      setError("");
      setSearched(true);
      try {
        const data = effectiveImage
          ? await matchApi.image(effectiveImage, effectiveQuery, filters, 10)
          : await matchApi.text(effectiveQuery, filters, 10);
        if (seq !== seqRef.current) return;
        setResults(data);
        if (effectiveQuery && !effectiveImage) {
          setSearchParams({ q: effectiveQuery }, { replace: true });
        }
      } catch (err) {
        if (seq !== seqRef.current) return;
        setResults(null);
        setError(errorMessage(err));
      } finally {
        if (seq === seqRef.current) setLoading(false);
      }
    },
    [category, colors, imageFile, itemType, poiName, query, radius, setSearchParams, timeWindow],
  );

  useEffect(() => {
    if (initialQuery || initialImage) {
      void runSearch({ query: initialQuery, image: initialImage || null });
    }
    // 仅在首次进入时自动检索，后续筛选由按钮显式触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateType = (next: ItemType) => {
    setItemType(next);
    void runSearch({ itemType: next });
  };

  const resetFilters = () => {
    setCategory("");
    setColors([]);
    setTimeWindow(null);
    setPoiName("");
    setRadius(500);
    void runSearch({ category: "", colors: [], timeWindow: null, poi: "", radius: 500 });
  };

  const removeImage = () => {
    setImageFile(null);
    if (!query.trim()) {
      setSearched(false);
      setResults(null);
    }
  };

  const suggestions = [
    {
      label: "时间窗放宽到 7 天",
      action: () => {
        setTimeWindow(168);
        void runSearch({ timeWindow: 168 });
      },
    },
    {
      label: "扩大地点范围到 1 公里",
      action: () => {
        setRadius(1000);
        void runSearch({ radius: 1000 });
      },
    },
    {
      label: "不限类别",
      action: () => {
        setCategory("");
        void runSearch({ category: "" });
      },
    },
  ];

  const degradedText = (results?.degraded_channels || [])
    .map((channel) => `${CHANNEL_LABEL[channel as keyof typeof CHANNEL_LABEL] || channel}通道降级`)
    .join(" · ");

  return (
    <div className="page-shell py-8 sm:py-10">
      <PageHeader
        eyebrow="Multimodal retrieval"
        title="智能检索"
        description="描述你丢失或捡到的物品，寻迹会综合文本语义、图像视觉与结构化特征，给出可解释的候选排序。"
        actions={
          <Button variant="outline" asChild>
            <Link to="/publish">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              发布线索
            </Link>
          </Button>
        }
      />

      <div className="mt-6 surface-card p-3 sm:p-4">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            void runSearch();
          }}
        >
          <div className="relative flex-1">
            <SearchIcon
              className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="例如：昨天下午在图书馆丢了一副黑色降噪耳机，右耳有划痕"
              className="h-11 pl-11"
              aria-label="检索描述"
              maxLength={500}
            />
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 shrink-0"
              onClick={() => fileRef.current?.click()}
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">上传照片</span>
            </Button>
            <Button type="submit" className="h-11 shrink-0" loading={loading}>
              <WandSparkles className="h-4 w-4" aria-hidden="true" />
              开始匹配
            </Button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="上传检索图片"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                setImageFile(file);
                toast.success("已添加检索图片，将同时进行以图搜图");
              }
              event.target.value = "";
            }}
          />
        </form>

        {imagePreview ? (
          <div className="mt-3 flex items-center gap-3 rounded-lg border border-primary/15 bg-primary/[0.03] p-2.5">
            <img src={imagePreview} alt="检索图片预览" className="h-14 w-14 rounded-md object-cover" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-xs font-medium">
                <ImageIcon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                以图搜图已启用
              </p>
              <p className="mt-1 truncate text-[11px] text-muted-foreground">
                {imageFile?.name} · 可继续补充文字描述提高准确率
              </p>
            </div>
            <Button type="button" variant="ghost" size="icon-sm" onClick={removeImage} aria-label="移除检索图片">
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[270px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="surface-card overflow-hidden">
            <button
              type="button"
              className="flex w-full items-center justify-between p-4 text-left lg:cursor-default"
              onClick={() => setShowFilters((value) => !value)}
              aria-expanded={showFilters}
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
                筛选条件
              </span>
              <ChevronDown
                className={cn("h-4 w-4 text-muted-foreground transition-transform lg:hidden", showFilters && "rotate-180")}
                aria-hidden="true"
              />
            </button>

            <div className={cn("space-y-5 border-t border-border p-4", !showFilters && "hidden lg:block")}>
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                  检索目标
                </p>
                <div className="grid grid-cols-2 gap-1.5 rounded-md bg-muted p-1">
                  {(
                    [
                      { value: "FOUND", label: "拾物" },
                      { value: "LOST", label: "失物" },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => updateType(option.value)}
                      className={cn(
                        "rounded-sm px-2 py-1.5 text-xs font-medium transition-colors",
                        itemType === option.value
                          ? "bg-card text-primary shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                      aria-pressed={itemType === option.value}
                    >
                      找{option.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[10px] text-muted-foreground">
                  我丢了东西 → 找拾物；我捡到东西 → 找失物
                </p>
              </div>

              <div>
                <Label htmlFor="filter-category" className="mb-2 block text-xs font-medium text-muted-foreground">
                  类别
                </Label>
                <Select
                  id="filter-category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="">全部类别</option>
                  {CATEGORIES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">颜色</p>
                <div className="flex flex-wrap gap-1.5">
                  {COLORS.map((color) => {
                    const active = colors.includes(color);
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() =>
                          setColors((current) =>
                            current.includes(color)
                              ? current.filter((value) => value !== color)
                              : [...current, color],
                          )
                        }
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] transition-all",
                          active
                            ? "border-primary/30 bg-primary/5 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:border-primary/20",
                        )}
                        aria-pressed={active}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/10 dark:border-white/20"
                          style={{ backgroundColor: COLOR_SWATCHES[color] }}
                        />
                        {color}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">时间范围</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTimeWindow(null)}
                    className={cn(
                      "rounded-md border px-2 py-1.5 text-[11px] transition-colors",
                      timeWindow === null
                        ? "border-primary/30 bg-primary/5 text-primary"
                        : "border-border text-muted-foreground hover:text-foreground",
                    )}
                  >
                    不限时间
                  </button>
                  {TIME_WINDOWS.map((window) => (
                    <button
                      key={window.value}
                      type="button"
                      onClick={() => setTimeWindow(window.value)}
                      className={cn(
                        "rounded-md border px-2 py-1.5 text-[11px] transition-colors",
                        timeWindow === window.value
                          ? "border-primary/30 bg-primary/5 text-primary"
                          : "border-border text-muted-foreground hover:text-foreground",
                      )}
                    >
                      近 {window.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <Label htmlFor="filter-poi" className="mb-2 block text-xs font-medium text-muted-foreground">
                  地点
                </Label>
                <Select
                  id="filter-poi"
                  value={poiName}
                  onChange={(event) => setPoiName(event.target.value)}
                >
                  <option value="">不限地点</option>
                  {CAMPUS_POIS.map((poi) => (
                    <option key={poi.name} value={poi.name}>
                      {poi.name}
                    </option>
                  ))}
                </Select>
                {poiName ? (
                  <div className="mt-2">
                    <Label htmlFor="filter-radius" className="mb-1.5 block text-[10px] text-muted-foreground">
                      地点范围
                    </Label>
                    <Select
                      id="filter-radius"
                      value={String(radius)}
                      onChange={(event) => setRadius(Number(event.target.value))}
                    >
                      <option value="200">200 米内</option>
                      <option value="500">500 米内</option>
                      <option value="1000">1 公里内</option>
                      <option value="2000">2 公里内</option>
                    </Select>
                  </div>
                ) : null}
              </div>

              <div className="flex gap-2 border-t border-border pt-4">
                <Button className="flex-1" size="sm" onClick={() => void runSearch()}>
                  <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                  应用筛选
                </Button>
                <Button variant="ghost" size="icon-sm" onClick={resetFilters} aria-label="重置筛选">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-border bg-muted/35 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
              <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              检索小提示
            </p>
            <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">
              描述中带上颜色、类别、地点与大致时间，结构化通道就能参与打分，结果通常更准。
            </p>
          </div>
        </aside>

        <section aria-live="polite" aria-busy={loading}>
          {loading ? (
            <div className="space-y-3.5">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                正在计算多模态相似度…
              </div>
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="surface-card flex gap-4 p-4">
                  <Skeleton className="h-28 w-32 shrink-0 rounded-lg" />
                  <div className="flex-1 space-y-3 py-1">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                  <Skeleton className="h-16 w-16 rounded-full" />
                </div>
              ))}
            </div>
          ) : error ? (
            <EmptyState
              title="检索没有完成"
              description={error}
              action={
                <Button onClick={() => void runSearch()}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  重试
                </Button>
              }
            />
          ) : !searched ? (
            <div className="surface-card flex min-h-[430px] flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-lifted">
                <WandSparkles className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="mt-5 text-lg font-semibold">从一句描述开始</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                在上方输入物品的外观、地点或时间，或上传一张照片。三路信号会一起帮你找最可能的线索。
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {["黑色降噪耳机 图书馆", "蓝色保温杯 小猫贴纸", "灰色连帽卫衣 体育馆"].map((example) => (
                  <Button
                    key={example}
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setQuery(example);
                      void runSearch({ query: example });
                    }}
                  >
                    {example}
                  </Button>
                ))}
              </div>
            </div>
          ) : results ? (
            <>
              <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold">
                    {results.total > 0 ? (
                      <>
                        找到 <span className="text-primary">{results.total}</span> 条候选线索
                      </>
                    ) : (
                      "暂未找到足够相似的线索"
                    )}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    {results.query_type === "IMAGE" ? "以图搜图" : "文字检索"}
                    {results.query_text ? ` · ${results.query_text}` : ""}
                    {degradedText ? (
                      <Badge variant="warning" className="text-[10px]">
                        {degradedText}
                      </Badge>
                    ) : (
                      <Badge variant="success" className="text-[10px]">
                        三路模型就绪
                      </Badge>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                  {Object.entries(results.weights).map(([channel, weight]) => (
                    <span key={channel} className="rounded-full border border-border bg-card px-2 py-1">
                      {CHANNEL_LABEL[channel as keyof typeof CHANNEL_LABEL] || channel}{" "}
                      {Math.round(weight * 100)}%
                    </span>
                  ))}
                  {results.unavailable_channels.map((channel) => (
                    <span key={channel} className="rounded-full border border-dashed border-border px-2 py-1 opacity-70">
                      {CHANNEL_LABEL[channel as keyof typeof CHANNEL_LABEL] || channel}未参与
                    </span>
                  ))}
                </div>
              </div>

              {results.matches.length === 0 ? (
                <EmptyState
                  title="还没有足够相似的线索"
                  description="试试放宽时间或地点范围，也可以补充颜色、类别等更具体的外观描述。"
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      {suggestions.map((suggestion) => (
                        <Button key={suggestion.label} variant="outline" size="sm" onClick={suggestion.action}>
                          {suggestion.label}
                        </Button>
                      ))}
                      <Button size="sm" asChild>
                        <Link to="/publish">发布一条线索</Link>
                      </Button>
                    </div>
                  }
                />
              ) : (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="space-y-3.5"
                >
                  {results.matches.map((match, index) => (
                    <MatchCard key={match.item.id} result={match} rank={index + 1} defaultExpanded={index === 0} />
                  ))}
                </motion.div>
              )}

              {results.matches.length > 0 && results.suggestions.length > 0 ? (
                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border bg-card/60 p-3.5">
                  <span className="text-[11px] font-medium text-muted-foreground">想要更多线索？</span>
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion.label}
                      type="button"
                      onClick={suggestion.action}
                      className="rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/25 hover:text-primary"
                    >
                      {suggestion.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  CircleHelp,
  ImageIcon,
  Loader2,
  MapPin,
  PackageCheck,
  PackageSearch,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/api/client";
import { itemsApi } from "@/api/items";
import { CampusMap } from "@/components/CampusMap";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ImageUploader } from "@/components/ImageUploader";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { usePageTitle } from "@/hooks/usePageTitle";
import {
  CAMPUS_POIS,
  CATEGORIES,
  COLOR_SWATCHES,
  COLORS,
  ITEM_TYPE_LABEL,
} from "@/lib/constants";
import { cn, sha256Answer } from "@/lib/utils";
import type { ItemType } from "@/types";

interface QuestionDraft {
  question_text: string;
  answer: string;
}

const STEPS = ["选择类型", "基本信息", "添加图片", "核验与发布"];
const QUESTION_HINTS = ["颜色", "贴纸 / 挂件", "划痕 / 磨损", "刻字 / 编号", "内部物品"];

function toLocalInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function PublishPage() {
  const { id } = useParams();
  const editId = id ? Number(id) : null;
  const isEdit = Boolean(editId);
  usePageTitle(isEdit ? "编辑信息" : "发布信息");

  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(isEdit ? 1 : 0);
  const [itemType, setItemType] = useState<ItemType | "">("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [colors, setColors] = useState<string[]>([]);
  const [locationName, setLocationName] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [occurredAt, setOccurredAt] = useState(() => toLocalInputValue(new Date(Date.now() - 3600_000)));
  const [images, setImages] = useState<File[]>([]);
  const [questions, setQuestions] = useState<QuestionDraft[]>([{ question_text: "", answer: "" }]);
  const [loadingEdit, setLoadingEdit] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [loadedImages, setLoadedImages] = useState<{ id: number; url: string; thumb_url: string }[]>([]);
  const [existingStatus, setExistingStatus] = useState("");
  const [firstImagePreview, setFirstImagePreview] = useState<string | null>(null);

  useEffect(() => {
    if (!images[0]) {
      setFirstImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(images[0]);
    setFirstImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [images]);

  useEffect(() => {
    if (!editId) return;
    let cancelled = false;
    setLoadingEdit(true);
    itemsApi
      .detail(editId)
      .then((item) => {
        if (cancelled) return;
        if (!user || item.owner.id !== user.id) {
          toast.error("只能编辑自己发布的信息");
          navigate(`/items/${editId}`, { replace: true });
          return;
        }
        setItemType(item.type);
        setTitle(item.title);
        setDescription(item.description);
        setCategory(item.category);
        setColors(item.colors);
        setLocationName(item.location_name);
        setLocation({ lat: item.location_lat, lng: item.location_lng });
        setOccurredAt(toLocalInputValue(new Date(item.occurred_at)));
        setLoadedImages(item.images);
        setExistingStatus(item.status);
      })
      .catch((err) => {
        toast.error(errorMessage(err));
        navigate(`/items/${editId}`, { replace: true });
      })
      .finally(() => !cancelled && setLoadingEdit(false));
    return () => {
      cancelled = true;
    };
  }, [editId, navigate, user]);

  const progress = useMemo(() => ((step + 1) / STEPS.length) * 100, [step]);
  const isFound = itemType === "FOUND";

  const validateStep = (): string | null => {
    if (step === 0 && !itemType) return "请选择发布的是失物还是拾物";
    if (step === 1) {
      if (title.trim().length < 2) return "标题至少需要 2 个字";
      if (description.trim().length < 4) return "描述至少需要 4 个字";
      if (!category) return "请选择物品类别";
      if (!colors.length) return "请至少选择一种颜色";
      if (!locationName.trim()) return "请填写地点名称";
      if (!location) return "请在地图上点选位置";
      if (!occurredAt) return "请选择发生时间";
      if (new Date(occurredAt).getTime() > Date.now() + 86_400_000) return "发生时间不能晚于明天";
    }
    if (step === 2 && !isEdit) {
      if (images.length === 0) return "请至少上传一张图片";
    }
    if (step === 3 && isFound && !isEdit) {
      const valid = questions.filter((question) => question.question_text.trim() && question.answer.trim());
      if (valid.length < 1) return "拾物至少需要设置 1 个隐藏特征问题";
      if (questions.some((question) => !question.question_text.trim() || !question.answer.trim())) {
        return "请填写完整的隐藏问题与答案";
      }
    }
    return null;
  };

  const goNext = () => {
    const error = validateStep();
    if (error) {
      toast.error(error);
      return;
    }
    setStep((value) => Math.min(STEPS.length - 1, value + 1));
  };

  const validateAll = (): { step: number; message: string } | null => {
    if (!itemType) return { step: 0, message: "请选择发布的是失物还是拾物" };
    if (title.trim().length < 2) return { step: 1, message: "标题至少需要 2 个字" };
    if (description.trim().length < 4) return { step: 1, message: "描述至少需要 4 个字" };
    if (!category) return { step: 1, message: "请选择物品类别" };
    if (!colors.length) return { step: 1, message: "请至少选择一种颜色" };
    if (!locationName.trim() || !location) return { step: 1, message: "请选择地点并在图上选点" };
    if (!occurredAt) return { step: 1, message: "请选择发生时间" };
    if (!isEdit && images.length === 0) return { step: 2, message: "请至少上传一张图片" };
    if (isFound && !isEdit) {
      if (questions.length < 1) return { step: 3, message: "拾物至少需要设置 1 个隐藏问题" };
      if (questions.some((question) => !question.question_text.trim() || !question.answer.trim())) {
        return { step: 3, message: "请填写完整的隐藏问题与答案" };
      }
    }
    return null;
  };

  const submit = async () => {
    const problem = validateAll();
    if (problem) {
      setStep(problem.step);
      toast.error(problem.message);
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit && editId) {
        const updated = await itemsApi.update(editId, {
          title: title.trim(),
          description: description.trim(),
          category,
          colors,
          location_name: locationName.trim(),
          location_lat: location?.lat,
          location_lng: location?.lng,
          occurred_at: new Date(occurredAt).toISOString(),
        });
        toast.success("修改已保存");
        navigate(`/items/${updated.id}`);
        return;
      }

      if (!itemType || !location) throw new Error("信息不完整");
      const hashedQuestions = isFound
        ? await Promise.all(
            questions.map(async (question) => ({
              question_text: question.question_text.trim(),
              answer_hash: await sha256Answer(question.answer),
            })),
          )
        : [];
      const form = new FormData();
      form.append("type", itemType);
      form.append("title", title.trim());
      form.append("description", description.trim());
      form.append("category", category);
      form.append("colors", JSON.stringify(colors));
      form.append("location_name", locationName.trim());
      form.append("location_lat", String(location.lat));
      form.append("location_lng", String(location.lng));
      form.append("occurred_at", new Date(occurredAt).toISOString());
      if (isFound) form.append("secret_questions", JSON.stringify(hashedQuestions));
      images.forEach((image) => form.append("images", image));
      const created = await itemsApi.create(form);
      toast.success("发布成功，等待管理员审核", {
        description: "审核通过后，这条线索会在首页公开展示。",
      });
      navigate(`/items/${created.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const updateQuestion = (index: number, field: keyof QuestionDraft, value: string) => {
    setQuestions((current) =>
      current.map((question, currentIndex) =>
        currentIndex === index ? { ...question, [field]: value } : question,
      ),
    );
  };

  if (loadingEdit) {
    return (
      <div className="page-shell py-8">
        <Skeleton className="mb-6 h-8 w-48" />
        <Skeleton className="h-[520px] rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="page-shell py-8 sm:py-10">
      <PageHeader
        eyebrow={isEdit ? "Edit listing" : "Share a clue"}
        title={isEdit ? "编辑信息" : "发布失物 / 拾物"}
        description={
          isEdit
            ? "完善物品信息，让匹配更准确。已有认领申请后不能再编辑。"
            : "清晰的描述与照片，会显著提高智能匹配和认领核验的成功率。"
        }
        actions={
          <Button variant="ghost" asChild>
            <Link to={isEdit && editId ? `/items/${editId}` : "/"}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              返回
            </Link>
          </Button>
        }
      />

      <div className="mt-7 grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="surface-card p-4">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-semibold">发布进度</span>
              <span className="text-muted-foreground">
                {step + 1} / {STEPS.length}
              </span>
            </div>
            <Progress value={progress} label="发布进度" />
            <ol className="mt-5 space-y-1">
              {STEPS.map((label, index) => {
                const done = index < step;
                const active = index === step;
                return (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => {
                        if (index < step) setStep(index);
                      }}
                      disabled={index > step}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left text-xs transition-colors",
                        active && "bg-primary/[0.055] text-primary",
                        done && "text-foreground",
                        !active && !done && "text-muted-foreground",
                        index < step && "hover:bg-muted",
                      )}
                      aria-current={active ? "step" : undefined}
                    >
                      <span
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold",
                          active && "border-primary bg-primary text-white",
                          done && "border-success/30 bg-success/10 text-success",
                          !active && !done && "border-border bg-card",
                        )}
                      >
                        {done ? <Check className="h-3 w-3" aria-hidden="true" /> : index + 1}
                      </span>
                      {label}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="mt-3 rounded-xl border border-border bg-muted/35 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              隐私提示
            </p>
            <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">
              隐藏问题的答案会在浏览器内完成 SHA-256 哈希，服务端只收到不可逆的哈希值。
              请勿在公开描述里写出答案。
            </p>
          </div>
        </aside>

        <section className="min-w-0">
          <div className="surface-card p-5 sm:p-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.22 }}
              >
                {step === 0 ? (
                  <div>
                    <h2 className="text-lg font-semibold">你要发布哪一种信息？</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      选择后，表单会根据失物或拾物的特点调整。
                    </p>
                    <div className="mt-6 grid gap-4 sm:grid-cols-2">
                      {[
                        {
                          value: "LOST" as const,
                          icon: PackageSearch,
                          title: "我丢了东西",
                          subtitle: "发布失物信息",
                          description: "让捡到物品的同学能通过描述或照片找到你。",
                          accent: "amber",
                        },
                        {
                          value: "FOUND" as const,
                          icon: PackageCheck,
                          title: "我捡到东西",
                          subtitle: "发布拾物信息",
                          description: "设置隐藏特征问题，只有真正的失主才能通过核验。",
                          accent: "primary",
                        },
                      ].map((option) => {
                        const selected = itemType === option.value;
                        const Icon = option.icon;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => setItemType(option.value)}
                            className={cn(
                              "relative rounded-xl border-2 p-5 text-left transition-all",
                              selected
                                ? "border-primary bg-primary/[0.035] shadow-soft"
                                : "border-border bg-card hover:border-primary/25 hover:bg-muted/25",
                            )}
                            aria-pressed={selected}
                          >
                            {selected ? (
                              <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white">
                                <Check className="h-3 w-3" aria-hidden="true" />
                              </span>
                            ) : null}
                            <span
                              className={cn(
                                "flex h-11 w-11 items-center justify-center rounded-xl",
                                option.accent === "amber"
                                  ? "bg-warning/12 text-amber-600 dark:text-amber-400"
                                  : "bg-primary/10 text-primary",
                              )}
                            >
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <span className="mt-4 block text-base font-semibold">{option.title}</span>
                            <span className="mt-1 block text-xs font-medium text-primary">{option.subtitle}</span>
                            <span className="mt-2 block text-xs leading-5 text-muted-foreground">
                              {option.description}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {isEdit ? (
                      <p className="mt-4 rounded-lg bg-muted/50 px-3 py-2 text-[11px] text-muted-foreground">
                        当前编辑的是「{itemType ? ITEM_TYPE_LABEL[itemType] : ""}」信息，类型不可修改。
                      </p>
                    ) : null}
                  </div>
                ) : step === 1 ? (
                  <div className="space-y-5">
                    <div>
                      <h2 className="text-lg font-semibold">告诉我物品的细节</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        信息越具体，文本与结构化通道越能准确找到候选。
                      </p>
                    </div>
                    <div>
                      <Label htmlFor="item-title">标题 <span className="text-danger">*</span></Label>
                      <Input
                        id="item-title"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        placeholder={isFound ? "例如：图书馆捡到蓝色保温杯" : "例如：蓝色保温杯落在教学楼"}
                        className="mt-2"
                        maxLength={120}
                      />
                    </div>
                    <div>
                      <Label htmlFor="item-description">详细描述 <span className="text-danger">*</span></Label>
                      <Textarea
                        id="item-description"
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        placeholder="写下外观、品牌、磨损、内部物品等细节；但要保留只有真正失主知道的隐藏特征。"
                        className="mt-2 min-h-[120px]"
                        maxLength={2000}
                      />
                      <p className="mt-1 text-right text-[10px] text-muted-foreground">
                        {description.length}/2000
                      </p>
                    </div>
                    <div>
                      <Label>类别 <span className="text-danger">*</span></Label>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {CATEGORIES.map((value) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setCategory(value)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-all",
                              category === value
                                ? "border-primary/30 bg-primary/10 text-primary"
                                : "border-border bg-card text-muted-foreground hover:border-primary/20 hover:text-foreground",
                            )}
                            aria-pressed={category === value}
                          >
                            <CategoryIcon category={value} className="h-3.5 w-3.5" />
                            {value}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <Label>颜色 <span className="text-danger">*</span> <span className="font-normal text-muted-foreground">（可多选）</span></Label>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {COLORS.map((color) => {
                          const selected = colors.includes(color);
                          return (
                            <button
                              key={color}
                              type="button"
                              onClick={() =>
                                setColors((current) =>
                                  current.includes(color)
                                    ? current.filter((item) => item !== color)
                                    : [...current, color],
                                )
                              }
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs transition-all",
                                selected
                                  ? "border-primary/35 bg-primary/[0.06] text-foreground"
                                  : "border-border bg-card text-muted-foreground hover:border-primary/20",
                              )}
                              aria-pressed={selected}
                            >
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-black/10 dark:border-white/20"
                                style={{ backgroundColor: COLOR_SWATCHES[color] }}
                              />
                              {color}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="occurred-at">
                          {isFound ? "拾获时间" : "丢失时间"} <span className="text-danger">*</span>
                        </Label>
                        <Input
                          id="occurred-at"
                          type="datetime-local"
                          value={occurredAt}
                          onChange={(event) => setOccurredAt(event.target.value)}
                          className="mt-2"
                        />
                      </div>
                      <div>
                        <Label htmlFor="location-name">地点补充 <span className="text-danger">*</span></Label>
                        <Input
                          id="location-name"
                          value={locationName}
                          onChange={(event) => setLocationName(event.target.value)}
                          placeholder="例如：图书馆三楼靠窗自习区"
                          className="mt-2"
                          maxLength={80}
                        />
                      </div>
                    </div>
                    <div>
                      <Label className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        地图选点 <span className="text-danger">*</span>
                      </Label>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {CAMPUS_POIS.slice(0, 8).map((poi) => (
                          <button
                            key={poi.name}
                            type="button"
                            onClick={() => {
                              setLocation({ lat: poi.lat, lng: poi.lng });
                              if (!locationName.trim() || CAMPUS_POIS.some((item) => item.name === locationName)) {
                                setLocationName(poi.name);
                              }
                            }}
                            className={cn(
                              "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                              location?.lat === poi.lat && location?.lng === poi.lng
                                ? "border-primary/30 bg-primary/10 text-primary"
                                : "border-border bg-card text-muted-foreground hover:border-primary/20",
                            )}
                          >
                            {poi.name}
                          </button>
                        ))}
                      </div>
                      <div className="mt-2">
                        <CampusMap
                          picker
                          selected={
                            location
                              ? { lat: location.lat, lng: location.lng, name: locationName }
                              : undefined
                          }
                          onSelect={(lat, lng, name) => {
                            setLocation({ lat, lng });
                            if (name && name !== "地图自选位置") setLocationName(name);
                          }}
                          
                        />
                      </div>
                    </div>
                  </div>
                ) : step === 2 ? (
                  <div>
                    <h2 className="text-lg font-semibold">添加物品图片</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      建议上传清晰、光线充足的照片。首张图会用于图像通道检索。
                    </p>
                    {isEdit ? (
                      <div className="mt-6">
                        <div className="grid gap-3 sm:grid-cols-3">
                          {loadedImages.map((image) => (
                            <div key={image.id} className="aspect-[4/3] overflow-hidden rounded-lg border border-border">
                              <img src={image.thumb_url} alt="已上传的物品图片" className="h-full w-full object-cover" />
                            </div>
                          ))}
                        </div>
                        <p className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-[11px] text-muted-foreground">
                          编辑模式下暂不支持替换图片。如需更换，请下架后重新发布。
                        </p>
                      </div>
                    ) : (
                      <div className="mt-6">
                        <ImageUploader files={images} onChange={setImages} max={3} />
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    {isFound && !isEdit ? (
                      <>
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <h2 className="text-lg font-semibold">设置隐藏特征问题</h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                              只有真正的失主能回答。最多 3 题，答对 2/3 即可通过。
                            </p>
                          </div>
                          <Badge variant="primary">
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            匿名核验
                          </Badge>
                        </div>

                        <div className="mt-6 space-y-4">
                          {questions.map((question, index) => (
                            <div key={index} className="rounded-xl border border-border bg-muted/20 p-4">
                              <div className="mb-3 flex items-center justify-between">
                                <p className="text-xs font-semibold text-muted-foreground">
                                  问题 {index + 1}
                                </p>
                                {questions.length > 1 ? (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    onClick={() =>
                                      setQuestions((current) => current.filter((_, i) => i !== index))
                                    }
                                    aria-label={`删除问题 ${index + 1}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Button>
                                ) : null}
                              </div>
                              <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                  <Label htmlFor={`question-${index}`}>隐藏问题</Label>
                                  <Input
                                    id={`question-${index}`}
                                    value={question.question_text}
                                    onChange={(event) => updateQuestion(index, "question_text", event.target.value)}
                                    placeholder="例如：杯身贴纸是什么图案？"
                                    className="mt-2"
                                    maxLength={160}
                                  />
                                </div>
                                <div>
                                  <Label htmlFor={`answer-${index}`}>正确答案</Label>
                                  <Input
                                    id={`answer-${index}`}
                                    value={question.answer}
                                    onChange={(event) => updateQuestion(index, "answer", event.target.value)}
                                    placeholder="例如：小猫"
                                    className="mt-2"
                                    maxLength={80}
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-1.5">
                            {QUESTION_HINTS.map((hint) => (
                              <span
                                key={hint}
                                className="rounded-full bg-muted px-2 py-1 text-[10px] text-muted-foreground"
                              >
                                建议问：{hint}
                              </span>
                            ))}
                          </div>
                          {questions.length < 3 ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setQuestions((current) => [...current, { question_text: "", answer: "" }])
                              }
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              再加一题
                            </Button>
                          ) : null}
                        </div>
                        <div className="mt-4 flex items-start gap-2 rounded-lg bg-primary/[0.045] px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                          点击发布后，答案会立即在浏览器内哈希，服务端无法还原。请确保拾主本人能准确记住答案。
                        </div>
                      </>
                    ) : (
                      <div>
                        <h2 className="text-lg font-semibold">发布前确认</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          提交后信息将进入管理员审核队列，通过后公开展示。
                        </p>
                        <div className="mt-6 rounded-xl border border-border bg-muted/25 p-4">
                          <div className="flex items-start gap-3">
                            {firstImagePreview ? (
                              <img
                                src={firstImagePreview}
                                alt="待发布物品图片预览"
                                className="h-20 w-24 rounded-lg object-cover"
                              />
                            ) : loadedImages[0] ? (
                              <img
                                src={loadedImages[0].thumb_url}
                                alt="待发布物品图片预览"
                                className="h-20 w-24 rounded-lg object-cover"
                              />
                            ) : (
                              <div className="flex h-20 w-24 items-center justify-center rounded-lg bg-muted">
                                <ImageIcon className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap gap-1.5">
                                <Badge variant={isFound ? "primary" : "warning"}>
                                  {itemType ? ITEM_TYPE_LABEL[itemType] : "未选择"}
                                </Badge>
                                <Badge variant="outline">{category || "未选类别"}</Badge>
                              </div>
                              <p className="mt-2 line-clamp-1 text-sm font-semibold">{title || "未填写标题"}</p>
                              <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                                <MapPin className="h-3 w-3" aria-hidden="true" />
                                {locationName || "未选择地点"}
                              </p>
                            </div>
                          </div>
                          <div className="mt-4 grid gap-2 border-t border-border pt-3 text-[11px] sm:grid-cols-2">
                            <div className="flex justify-between gap-2">
                              <span className="text-muted-foreground">颜色</span>
                              <span>{colors.join("、") || "未选择"}</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-muted-foreground">时间</span>
                              <span className="truncate">{occurredAt.replace("T", " ") || "未选择"}</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-muted-foreground">图片</span>
                              <span>{isEdit ? `${loadedImages.length} 张` : `${images.length} 张`}</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-muted-foreground">隐藏问题</span>
                              <span>{isFound && !isEdit ? `${questions.length} 个` : "—"}</span>
                            </div>
                          </div>
                        </div>
                        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
                          提交即表示你确认信息真实、图片拥有使用权，并同意管理员按社区规范审核。
                          模拟演示数据不会用于任何商业用途。
                        </p>
                        {existingStatus === "REJECTED" ? (
                          <p className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-[11px] text-red-600 dark:text-red-400">
                            该信息当前为下架状态，保存修改不会自动恢复公开。
                          </p>
                        ) : null}
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            <div className="mt-8 flex items-center justify-between border-t border-border pt-5">
              <Button
                type="button"
                variant="ghost"
                onClick={() => (step === 0 ? navigate(-1) : setStep((value) => value - 1))}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                {step === 0 ? "取消" : "上一步"}
              </Button>
              {step < STEPS.length - 1 ? (
                <Button type="button" onClick={goNext}>
                  下一步
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              ) : (
                <Button type="button" onClick={() => void submit()} loading={submitting}>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  {isEdit ? "保存修改" : "提交审核"}
                </Button>
              )}
            </div>
          </div>

          {isFound && !isEdit ? (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-warning/25 bg-warning/[0.05] p-4">
              <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                隐藏问题不要包含答案本身。例如问“杯盖内侧刻了什么字母？”是合适的；
                问“杯盖内侧是不是刻着 LX？”就不合适。
              </p>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

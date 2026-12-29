import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { cn, formatFileSize } from "@/lib/utils";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_BYTES = 8 * 1024 * 1024;

interface ImageUploaderProps {
  files: File[];
  onChange: (files: File[]) => void;
  max?: number;
  className?: string;
  hint?: string;
}

export function ImageUploader({
  files,
  onChange,
  max = 3,
  className,
  hint = "支持 JPG / PNG / WebP，单张不超过 8MB",
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const previews = useMemo(
    () => files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [files],
  );

  useEffect(() => {
    return () => {
      previews.forEach((preview) => URL.revokeObjectURL(preview.url));
    };
  }, [previews]);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const pasted = Array.from(event.clipboardData?.files || []).filter((file) =>
        ACCEPTED.includes(file.type),
      );
      if (!pasted.length) return;
      event.preventDefault();
      addFiles(pasted);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, max]);

  const addFiles = (incoming: File[]) => {
    const remaining = max - files.length;
    if (remaining <= 0) {
      toast.error(`最多上传 ${max} 张图片`);
      return;
    }
    const valid: File[] = [];
    for (const file of incoming) {
      if (!ACCEPTED.includes(file.type)) {
        toast.error(`${file.name} 格式不支持`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        toast.error(`${file.name} 超过 8MB`);
        continue;
      }
      if (
        [...files, ...valid].some(
          (existing) =>
            existing.name === file.name &&
            existing.size === file.size &&
            existing.lastModified === file.lastModified,
        )
      ) {
        continue;
      }
      valid.push(file);
    }
    if (valid.length) onChange([...files, ...valid].slice(0, max));
  };

  const removeAt = (index: number) => {
    onChange(files.filter((_, current) => current !== index));
  };

  return (
    <div className={cn("space-y-3", className)}>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          addFiles(Array.from(event.dataTransfer.files));
        }}
        className={cn(
          "rounded-xl border-2 border-dashed p-4 transition-colors",
          dragging ? "border-primary bg-primary/5" : "border-border bg-muted/25",
        )}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {previews.map((preview, index) => (
            <div
              key={`${preview.file.name}-${preview.file.lastModified}`}
              className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-border bg-card"
            >
              <img
                src={preview.url}
                alt={`待上传图片 ${index + 1}：${preview.file.name}`}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 to-transparent p-2 text-[10px] text-white">
                <p className="truncate">{preview.file.name}</p>
                <p className="text-white/65">{formatFileSize(preview.file.size)}</p>
              </div>
              <button
                type="button"
                onClick={() => removeAt(index)}
                className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-slate-950/65 text-white backdrop-blur transition-colors hover:bg-danger"
                aria-label={`删除图片 ${preview.file.name}`}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
          {files.length < max ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card/70 px-3 text-center transition-colors hover:border-primary/40 hover:bg-primary/[0.025]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                {dragging ? (
                  <UploadCloud className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              <span className="text-xs font-medium text-foreground">拖拽 / 粘贴 / 选择</span>
              <span className="text-[10px] text-muted-foreground">已选 {files.length}/{max}</span>
            </button>
          ) : null}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(",")}
          multiple={max > 1}
          className="sr-only"
          onChange={(event) => {
            addFiles(Array.from(event.target.files || []));
            event.target.value = "";
          }}
          aria-label="选择物品图片"
        />
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

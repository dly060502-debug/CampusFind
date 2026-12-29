import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "@/hooks/useTheme";
import { cn, percent } from "@/lib/utils";
import type { MatchScores } from "@/types";

const LIGHT_COLORS = { text: "#2a78d6", image: "#1baf7a", struct: "#eb6834" };
const DARK_COLORS = { text: "#3987e5", image: "#199e70", struct: "#d95926" };
const LABELS = { text: "文本语义", image: "图像视觉", struct: "结构化特征" };

function ScoreTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-lifted">
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: row.color }} />
        {row.label}
      </p>
      <p className="mt-1 text-sm font-semibold text-foreground">{row.display}</p>
    </div>
  );
}

export function ScoreChart({
  scores,
  className,
}: {
  scores: MatchScores;
  className?: string;
}) {
  const { resolved } = useTheme();
  const palette = resolved === "dark" ? DARK_COLORS : LIGHT_COLORS;
  const rows = (["text", "image", "struct"] as const).map((key) => ({
    key,
    label: LABELS[key],
    value: scores[key],
    display: scores[key] == null ? "未参与" : percent(scores[key]),
    color: palette[key],
  }));
  const chartData = rows.map((row) => ({
    ...row,
    shortName: row.label.replace("语义", "").replace("视觉", "").replace("特征", ""),
    chartValue: row.value == null ? 0 : row.value,
  }));

  return (
    <div className={cn("", className)}>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-[10px] font-medium text-muted-foreground">分项相似度分布</p>
        <p className="text-[9px] text-muted-foreground/70">悬停查看数值</p>
      </div>
      <div className="h-[118px] w-full" role="img" aria-label="文本、图像、结构化通道的相似度条形图">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 42, bottom: 0, left: 0 }}
            barCategoryGap={5}
          >
            <XAxis type="number" domain={[0, 1]} hide />
            <YAxis
              type="category"
              dataKey="shortName"
              width={48}
              tick={{ fontSize: 9, fill: "hsl(var(--chart-axis))" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip cursor={{ fill: "hsl(var(--muted) / .5)" }} content={<ScoreTooltip />} />
            <Bar
              dataKey="chartValue"
              barSize={9}
              radius={[0, 4, 4, 0]}
              background={{ fill: "hsl(var(--muted))", radius: 4 }}
              isAnimationActive={false}
            >
              {chartData.map((row) => (
                <Cell key={row.key} fill={row.color} />
              ))}
              <LabelList
                dataKey="display"
                position="right"
                style={{ fontSize: 9, fontWeight: 600, fill: "hsl(var(--chart-ink))" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 grid grid-cols-3 gap-1 text-[9px] text-muted-foreground">
        {rows.map((row) => (
          <span key={row.key} className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: row.color }} />
            {row.label}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>分项相似度</caption>
        <thead>
          <tr><th>通道</th><th>相似度</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}><td>{row.label}</td><td>{row.display}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

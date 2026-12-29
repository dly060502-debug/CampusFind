import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { MatchCard } from "@/components/MatchCard";
import { ThemeProvider } from "@/hooks/useTheme";
import type { MatchResult } from "@/types";

const result: MatchResult = {
  item: {
    id: 4,
    type: "FOUND",
    title: "蓝色保温杯，杯身有小猫贴纸",
    description: "第一教学楼捡到一只蓝色保温杯，杯身贴着小猫贴纸。",
    category: "水杯",
    colors: ["蓝色"],
    location_name: "第一教学楼",
    location_lat: 30.2759,
    location_lng: 120.1276,
    occurred_at: new Date().toISOString(),
    status: "ACTIVE",
    embedding_status: "ready",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    owner: { id: 9, nickname: "唐可乐", avatar_color: "#F59E0B" },
    images: [],
  },
  scores: { total: 0.92, text: 0.88, image: null, struct: 0.91 },
  breakdown: { category: 1, color: 0.8, location: 1, time: 0.7 },
  reasons: ["类别一致（水杯）", "地点相距约 12 米"],
  distance_m: 12,
  time_delta_hours: 3,
};

function renderCard() {
  return render(
    <ThemeProvider>
      <MemoryRouter>
        <MatchCard result={result} rank={1} defaultExpanded />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe("MatchCard", () => {
  it("展示物品信息、总分和匹配理由", () => {
    renderCard();
    expect(screen.getByText("蓝色保温杯，杯身有小猫贴纸")).toBeInTheDocument();
    expect(screen.getByText("92")).toBeInTheDocument();
    expect(screen.getByText("类别一致（水杯）")).toBeInTheDocument();
    expect(screen.getByText("地点相距约 12 米")).toBeInTheDocument();
    expect(screen.getAllByText("文本语义").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("link", { name: /查看详情/ })).toHaveAttribute("href", "/items/4");
  });

  it("可以折叠和展开分项详情", async () => {
    const user = userEvent.setup();
    renderCard();
    const toggle = screen.getByRole("button", { expanded: true });
    expect(screen.getByText("匹配理由")).toBeVisible();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("对缺失的图像通道显示占位符", () => {
    renderCard();
    expect(screen.getAllByText("图像视觉").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("未参与").length).toBeGreaterThanOrEqual(1);
  });
});

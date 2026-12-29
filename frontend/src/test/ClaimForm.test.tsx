import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ClaimForm } from "@/components/claim/ClaimForm";
import type { SecretQuestion } from "@/types";

const questions: SecretQuestion[] = [
  { id: 11, question_text: "杯身主色是什么？", order: 0 },
  { id: 12, question_text: "贴纸是什么图案？", order: 1 },
  { id: 13, question_text: "杯盖内侧刻了什么字母？", order: 2 },
];

describe("ClaimForm", () => {
  it("逐题记录答案并在提交时只传递 SHA-256 哈希", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ClaimForm questions={questions} onSubmit={onSubmit} />);

    expect(screen.getByText("第 1 题 / 共 3 题")).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText("输入你的答案"), "蓝色");
    await user.click(screen.getByRole("button", { name: /记录并继续/ }));

    expect(screen.getByText("第 2 题 / 共 3 题")).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText("输入你的答案"), "小猫");
    await user.click(screen.getByRole("button", { name: /记录并继续/ }));

    await user.type(screen.getByPlaceholderText("输入你的答案"), "LX");
    await user.click(screen.getByRole("button", { name: /记录并继续/ }));

    expect(screen.getByText("确认提交核验答案")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /提交核验/ }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const answers = onSubmit.mock.calls[0][0];
    expect(answers).toHaveLength(3);
    for (const answer of answers) {
      expect(answer.answer_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(answer.question_id).toBeGreaterThan(0);
    }
    // 明文答案不会出现在提交载荷中
    expect(JSON.stringify(answers)).not.toContain("蓝色");
    expect(JSON.stringify(answers)).not.toContain("小猫");
  });

  it("不显示逐题对错，只显示已记录", async () => {
    const user = userEvent.setup();
    render(<ClaimForm questions={questions} onSubmit={vi.fn()} />);
    await user.type(screen.getByPlaceholderText("输入你的答案"), "蓝色");
    await user.click(screen.getByRole("button", { name: /记录并继续/ }));
    expect(screen.queryByText("回答正确")).not.toBeInTheDocument();
    expect(screen.queryByText("回答错误")).not.toBeInTheDocument();
    expect(screen.getByText(/已记录 1\/3/)).toBeInTheDocument();
  });

  it("空答案不会进入下一题", async () => {
    const user = userEvent.setup();
    render(<ClaimForm questions={questions} onSubmit={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: /记录并继续/ }));
    expect(screen.getByText("第 1 题 / 共 3 题")).toBeInTheDocument();
  });
});

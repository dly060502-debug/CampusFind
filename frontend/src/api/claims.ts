import { request } from "@/api/client";
import type { ClaimVerifyResult, MyClaims } from "@/types";

export const claimsApi = {
  submit(itemId: number, answers: { question_id: number; answer_hash: string }[]) {
    return request<ClaimVerifyResult>({
      url: `/items/${itemId}/claim`,
      method: "POST",
      data: { answers },
    });
  },
  mine(page = 1, page_size = 20) {
    return request<MyClaims>({
      url: "/claims/mine",
      method: "GET",
      params: { page, page_size },
    });
  },
  confirmCode(claimId: number, code: string) {
    return request<{
      success: boolean;
      item_id: number;
      claim_id: number;
      item_status: string;
      code_status: string;
      used_at: string;
      message: string;
    }>({
      url: `/claims/${claimId}/code/confirm`,
      method: "POST",
      data: { code },
    });
  },
};

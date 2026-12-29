import { request } from "@/api/client";
import type { MatchFilters, MatchResponse } from "@/types";

export const matchApi = {
  text(query: string, filters: MatchFilters = {}, page_size = 10) {
    return request<MatchResponse>({
      url: "/match/text",
      method: "POST",
      data: { query, filters, page_size },
      timeout: 45_000,
    });
  },
  image(image: File, query?: string, filters: MatchFilters = {}, page_size = 10) {
    const form = new FormData();
    form.append("image", image);
    if (query?.trim()) form.append("query", query.trim());
    form.append("filters", JSON.stringify(filters));
    form.append("page_size", String(page_size));
    return request<MatchResponse>({
      url: "/match/image",
      method: "POST",
      data: form,
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 60_000,
    });
  },
};

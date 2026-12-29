import { request } from "@/api/client";
import type { AdminStats, Item, ItemDetail, ReportItem } from "@/types";

export const adminApi = {
  pending(page = 1, page_size = 12) {
    return request<{
      items: Item[];
      total: number;
      page: number;
      page_size: number;
      total_pages: number;
    }>({
      url: "/admin/items/pending",
      method: "GET",
      params: { page, page_size },
    });
  },
  review(id: number, action: "approve" | "reject" | "unpublish", reason?: string) {
    return request<ItemDetail>({
      url: `/admin/items/${id}/review`,
      method: "POST",
      data: { action, reason },
    });
  },
  rebuildEmbedding(id: number) {
    return request<{ item_id: number; embedding_status: string }>({
      url: `/admin/items/${id}/rebuild-embedding`,
      method: "POST",
    });
  },
  stats() {
    return request<AdminStats>({ url: "/admin/stats", method: "GET" });
  },
  reports(status = "OPEN") {
    return request<{ items: ReportItem[] }>({
      url: "/admin/reports",
      method: "GET",
      params: { status },
    });
  },
  handleReport(id: number, action: "resolve" | "dismiss") {
    return request<{ id: number; status: string; action: string }>({
      url: `/admin/reports/${id}/handle`,
      method: "POST",
      data: { action },
    });
  },
};

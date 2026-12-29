import { request } from "@/api/client";
import type { ItemDetail, ItemList, ItemType } from "@/types";

export interface ItemListParams {
  page?: number;
  page_size?: number;
  type?: ItemType;
  category?: string;
  keyword?: string;
  sort?: "newest" | "oldest" | "occurred";
  mine?: boolean;
  status?: string;
}

export const itemsApi = {
  list(params: ItemListParams = {}) {
    return request<ItemList>({ url: "/items", method: "GET", params });
  },
  detail(id: number) {
    return request<ItemDetail>({ url: `/items/${id}`, method: "GET" });
  },
  create(form: FormData) {
    return request<ItemDetail>({
      url: "/items",
      method: "POST",
      data: form,
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  update(id: number, payload: Record<string, unknown>) {
    return request<ItemDetail>({ url: `/items/${id}`, method: "PATCH", data: payload });
  },
  resolve(id: number, note?: string) {
    return request<ItemDetail>({
      url: `/items/${id}/resolve`,
      method: "POST",
      data: note ? { note } : {},
    });
  },
  unpublish(id: number) {
    return request<ItemDetail>({ url: `/items/${id}/unpublish`, method: "POST" });
  },
  report(id: number, reason: string) {
    return request<{ id: number; status: string }>({
      url: `/items/${id}/report`,
      method: "POST",
      data: { reason },
    });
  },
};

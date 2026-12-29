import { request } from "@/api/client";
import type { MessageList } from "@/types";

export const messagesApi = {
  list(page = 1, page_size = 10, unread_only = false) {
    return request<MessageList>({
      url: "/messages",
      method: "GET",
      params: { page, page_size, unread_only },
    });
  },
  unreadCount() {
    return request<{ unread: number }>({ url: "/messages/unread-count", method: "GET" });
  },
  markRead(id: number) {
    return request<{ id: number; is_read: boolean }>({
      url: `/messages/${id}/read`,
      method: "POST",
    });
  },
  readAll() {
    return request<{ updated: number }>({ url: "/messages/read-all", method: "POST" });
  },
};

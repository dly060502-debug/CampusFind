import { request } from "@/api/client";
import type { HealthInfo } from "@/types";

export const systemApi = {
  health() {
    return request<HealthInfo>({ url: "/health", method: "GET" });
  },
};

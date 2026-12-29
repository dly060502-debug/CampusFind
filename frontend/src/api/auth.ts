import { request } from "@/api/client";
import type { AuthPayload, User } from "@/types";

export const authApi = {
  login(student_no: string, password: string) {
    return request<AuthPayload>({
      url: "/auth/login",
      method: "POST",
      data: { student_no, password },
    });
  },
  register(student_no: string, nickname: string, password: string) {
    return request<AuthPayload>({
      url: "/auth/register",
      method: "POST",
      data: { student_no, nickname, password },
    });
  },
  me() {
    return request<User>({ url: "/auth/me", method: "GET" });
  },
};

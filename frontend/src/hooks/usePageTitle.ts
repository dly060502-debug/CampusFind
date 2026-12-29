import { useEffect } from "react";

export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · 寻迹 CampusFind` : "寻迹 · CampusFind";
    return () => {
      document.title = "寻迹 · CampusFind";
    };
  }, [title]);
}

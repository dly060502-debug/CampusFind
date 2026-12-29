import { useEffect, useState } from "react";

export function useCountdown(target: string | null | undefined) {
  const compute = () => {
    if (!target) return 0;
    return Math.max(0, Math.floor((new Date(target).getTime() - Date.now()) / 1000));
  };
  const [seconds, setSeconds] = useState(compute);

  useEffect(() => {
    setSeconds(compute());
    if (!target) return;
    const timer = window.setInterval(() => setSeconds(compute()), 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return {
    seconds,
    done: seconds <= 0,
    label: seconds <= 0 ? "可以重试" : `${minutes} 分 ${remainder.toString().padStart(2, "0")} 秒后重试`,
  };
}

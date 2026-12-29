import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Loader2,
  LockKeyhole,
  Radar,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/api/client";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { usePageTitle } from "@/hooks/usePageTitle";
import { DEMO_ACCOUNTS } from "@/lib/constants";

export default function LoginPage() {
  usePageTitle("登录");
  const { login, register, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || "/";

  const [tab, setTab] = useState("login");
  const [studentNo, setStudentNo] = useState("");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isAuthenticated) navigate(from, { replace: true });
  }, [isAuthenticated, from, navigate]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!studentNo.trim() || !password) {
      setError("请填写学号/工号与密码");
      return;
    }
    if (tab === "register") {
      if (!nickname.trim()) {
        setError("请填写昵称");
        return;
      }
      if (password.length < 8) {
        setError("密码至少 8 位");
        return;
      }
      if (password !== confirm) {
        setError("两次输入的密码不一致");
        return;
      }
    }
    setLoading(true);
    try {
      if (tab === "login") {
        const user = await login(studentNo, password);
        toast.success(`欢迎回来，${user.nickname}`);
        navigate(user.role === "admin" && from === "/" ? "/admin" : from, { replace: true });
      } else {
        const user = await register(studentNo, nickname, password);
        toast.success(`注册成功，欢迎你，${user.nickname}`);
        navigate(from, { replace: true });
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setTab("login");
    setStudentNo(account.student_no);
    setPassword(account.password);
    setError("");
  };

  return (
    <div className="page-shell py-8 lg:py-14">
      <div className="grid overflow-hidden rounded-3xl border border-border bg-card shadow-lifted lg:min-h-[640px] lg:grid-cols-[1.05fr_0.95fr]">
        <div className="relative hidden overflow-hidden bg-brand-gradient p-12 text-white lg:flex lg:flex-col">
          <div className="absolute inset-0 opacity-25">
            <div className="absolute -left-20 -top-24 h-80 w-80 rounded-full border-[56px] border-white/40" />
            <div className="absolute -bottom-36 -right-20 h-96 w-96 rounded-full bg-cyan-200/30 blur-2xl" />
            <div className="absolute left-1/3 top-1/3 h-2 w-2 animate-pulse-soft rounded-full bg-white" />
            <div className="absolute right-24 top-24 h-1.5 w-1.5 rounded-full bg-white/70" />
          </div>

          <div className="relative z-10 flex h-full flex-col">
            <div className="flex items-center gap-3">
              <img src="/logo.svg" alt="" className="h-11 w-11 rounded-xl ring-1 ring-white/30" />
              <div>
                <p className="text-lg font-bold">寻迹 CampusFind</p>
                <p className="text-[10px] uppercase tracking-[0.25em] text-white/65">Find what matters</p>
              </div>
            </div>

            <div className="my-auto max-w-md py-16">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium backdrop-blur">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                多模态匹配 × 匿名核验
              </span>
              <h1 className="mt-6 text-4xl font-bold leading-[1.16] tracking-tight">
                丢了东西，
                <br />
                不必只靠运气。
              </h1>
              <p className="mt-5 text-sm leading-7 text-white/72">
                用一句话或一张照片描述失物，寻迹会把分散在校园里的拾物线索排成一张清晰的候选清单。
                通过隐藏特征核验后，双方凭认领码完成安心交接。
              </p>

              <div className="mt-10 space-y-3">
                {[
                  { icon: Radar, title: "三路信号融合", text: "文本语义 · 图像视觉 · 结构化特征" },
                  { icon: Fingerprint, title: "匿名特征核验", text: "答案只以哈希形式存储，杜绝冒领" },
                  { icon: ShieldCheck, title: "本地优先", text: "模型可降级，数据不出本机" },
                ].map((feature) => (
                  <div
                    key={feature.title}
                    className="flex items-start gap-3 rounded-xl border border-white/12 bg-white/[0.07] p-3.5 backdrop-blur"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/12">
                      <feature.icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{feature.title}</p>
                      <p className="mt-0.5 text-xs text-white/60">{feature.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-white/55">
              <LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />
              演示数据全部为本地模拟，不包含真实个人隐私
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-center p-6 sm:p-10 lg:p-12">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <div className="mx-auto w-full max-w-sm">
            <div className="mb-7">
              <h2 className="text-2xl font-bold tracking-tight">欢迎使用寻迹</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                登录后可以发布信息、申请认领并管理认领码。
              </p>
            </div>

            <Tabs value={tab} onValueChange={(value) => { setTab(value); setError(""); }}>
              <TabsList className="mb-6 grid w-full grid-cols-2">
                <TabsTrigger value="login">登录</TabsTrigger>
                <TabsTrigger value="register">注册</TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="mt-0">
                <form onSubmit={submit} className="space-y-4" noValidate>
                  <div className="space-y-2">
                    <Label htmlFor="student-no">学号 / 工号</Label>
                    <div className="relative">
                      <UserRound
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        id="student-no"
                        value={studentNo}
                        onChange={(event) => setStudentNo(event.target.value)}
                        placeholder="例如 2024001"
                        autoComplete="username"
                        className="pl-9"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">密码</Label>
                      <span className="text-[11px] text-muted-foreground">演示密码见下方</span>
                    </div>
                    <div className="relative">
                      <KeyRound
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="请输入密码"
                        autoComplete="current-password"
                        className="pl-9 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((value) => !value)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        aria-label={showPassword ? "隐藏密码" : "显示密码"}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                  {error ? (
                    <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                      {error}
                    </p>
                  ) : null}
                  <Button type="submit" className="w-full" loading={loading}>
                    {loading ? "正在登录" : "登录寻迹"}
                    {!loading ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
                  </Button>
                </form>

                <div className="mt-6">
                  <div className="mb-3 flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="h-px flex-1 bg-border" />
                    一键填入演示账号
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <div className="grid gap-2">
                    {DEMO_ACCOUNTS.map((account) => (
                      <button
                        key={account.student_no}
                        type="button"
                        onClick={() => fillDemo(account)}
                        className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-left transition-colors hover:border-primary/25 hover:bg-primary/[0.03]"
                      >
                        <span>
                          <span className="block text-xs font-medium">{account.label}</span>
                          <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground">
                            {account.student_no} / {account.password}
                          </span>
                        </span>
                        <CheckCircle2 className="h-4 w-4 text-muted-foreground/50" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="register" className="mt-0">
                <form onSubmit={submit} className="space-y-4" noValidate>
                  <div className="space-y-2">
                    <Label htmlFor="register-no">学号 / 工号</Label>
                    <Input
                      id="register-no"
                      value={studentNo}
                      onChange={(event) => setStudentNo(event.target.value)}
                      placeholder="4–24 位字母或数字"
                      autoComplete="username"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="register-nickname">昵称</Label>
                    <Input
                      id="register-nickname"
                      value={nickname}
                      onChange={(event) => setNickname(event.target.value)}
                      placeholder="同学们会看到这个昵称"
                      autoComplete="nickname"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="register-password">密码</Label>
                    <Input
                      id="register-password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="至少 8 位"
                      autoComplete="new-password"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="register-confirm">确认密码</Label>
                    <Input
                      id="register-confirm"
                      type={showPassword ? "text" : "password"}
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      placeholder="再次输入密码"
                      autoComplete="new-password"
                    />
                  </div>
                  {error ? (
                    <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                      {error}
                    </p>
                  ) : null}
                  <Button type="submit" className="w-full" loading={loading}>
                    创建账号
                  </Button>
                  <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                    注册即表示你会如实填写信息，并尊重其他同学的隐私。
                  </p>
                </form>
              </TabsContent>
            </Tabs>

            <p className="mt-8 text-center text-xs text-muted-foreground">
              返回 <Link to="/" className="font-medium text-primary hover:underline">首页</Link>
            </p>
            {loading ? (
              <Loader2 className="sr-only" aria-hidden="true" />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

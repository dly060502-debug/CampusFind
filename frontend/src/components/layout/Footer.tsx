import { Link } from "react-router-dom";
import { Cpu, Fingerprint, Radar } from "lucide-react";
import { Logo } from "@/components/Logo";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-border bg-card/50">
      <div className="page-shell grid gap-10 py-12 md:grid-cols-[1.2fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
            让每一件遗落的物品都有回家的线索。多模态语义匹配与匿名特征核验，
            帮助校园里的失主与拾主更快、更安心地完成交接。
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <span className="label-chip">
              <Fingerprint className="h-3.5 w-3.5" aria-hidden="true" /> 匿名核验
            </span>
            <span className="label-chip">
              <Radar className="h-3.5 w-3.5" aria-hidden="true" /> 多模态召回
            </span>
            <span className="label-chip">
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" /> CPU 本地推理
            </span>
          </div>
        </div>
        <div>
          <h3 className="text-sm font-semibold">快速入口</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
            <li><Link className="transition-colors hover:text-foreground" to="/search">智能检索</Link></li>
            <li><Link className="transition-colors hover:text-foreground" to="/publish">发布失物 / 拾物</Link></li>
            <li><Link className="transition-colors hover:text-foreground" to="/profile">我的认领码</Link></li>
            <li><Link className="transition-colors hover:text-foreground" to="/notifications">站内消息</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold">演示说明</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
            <li>学生演示账号：2024001 / Test@1234</li>
            <li>管理员账号：admin / Admin@123</li>
            <li>演示数据均为本地生成，不含真实个人信息</li>
            <li>模型不可用时自动降级，功能不受影响</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border pb-24 pt-5 md:pb-5">
        <div className="page-shell flex flex-col items-center justify-between gap-2 text-xs text-muted-foreground sm:flex-row">
          <span>© 2026 寻迹 CampusFind · 软件工程课程设计</span>
          <span>React · FastAPI · SQLite · ChromaDB</span>
        </div>
      </div>
    </footer>
  );
}

import { Link } from "react-router-dom";
import { Compass, Home, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/hooks/usePageTitle";

export default function NotFoundPage() {
  usePageTitle("页面不存在");
  return (
    <div className="page-shell flex min-h-[65vh] flex-col items-center justify-center py-16 text-center">
      <div className="relative flex h-28 w-28 items-center justify-center rounded-[32px] bg-soft-gradient">
        <Compass className="h-12 w-12 text-primary/70" aria-hidden="true" />
        <span className="absolute -right-3 -top-2 rounded-full bg-warning px-2 py-1 text-[10px] font-bold text-white shadow-sm">
          404
        </span>
      </div>
      <h1 className="mt-6 text-2xl font-bold tracking-tight">这条线索走丢了</h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
        你访问的页面不存在，或者已经被移动。试试回到首页，或者用智能检索找找看。
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link to="/">
            <Home className="h-4 w-4" aria-hidden="true" />
            回到首页
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/search">
            <Search className="h-4 w-4" aria-hidden="true" />
            智能检索
          </Link>
        </Button>
      </div>
    </div>
  );
}

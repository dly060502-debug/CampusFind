import {
  BookOpen,
  CupSoda,
  IdCard,
  KeyRound,
  Laptop,
  Package,
  Shirt,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  证件: IdCard,
  电子产品: Laptop,
  书籍: BookOpen,
  水杯: CupSoda,
  钥匙: KeyRound,
  衣物: Shirt,
  其他: Package,
};

export function CategoryIcon({
  category,
  className,
}: {
  category: string;
  className?: string;
}) {
  const Icon = ICONS[category] || Package;
  return <Icon className={cn("h-4 w-4", className)} aria-hidden="true" />;
}

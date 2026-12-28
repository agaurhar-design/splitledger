import {
  Car,
  Clapperboard,
  HeartPulse,
  Home,
  Plane,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Utensils,
  Zap,
} from "lucide-react";
import type { ExpenseCategory } from "@/lib/types";

export const CATEGORY_OPTIONS: Array<{ value: ExpenseCategory; label: string }> = [
  { value: "general", label: "General" },
  { value: "dining", label: "Dining" },
  { value: "groceries", label: "Groceries" },
  { value: "rent", label: "Rent" },
  { value: "utilities", label: "Utilities" },
  { value: "travel", label: "Travel" },
  { value: "transport", label: "Transport" },
  { value: "entertainment", label: "Entertainment" },
  { value: "shopping", label: "Shopping" },
  { value: "health", label: "Health" },
];

export function CategoryIcon({
  category,
  className = "h-4 w-4",
}: {
  category: ExpenseCategory;
  className?: string;
}) {
  switch (category) {
    case "dining":
      return <Utensils className={className} strokeWidth={1.6} />;
    case "groceries":
      return <ShoppingCart className={className} strokeWidth={1.6} />;
    case "rent":
      return <Home className={className} strokeWidth={1.6} />;
    case "utilities":
      return <Zap className={className} strokeWidth={1.6} />;
    case "travel":
      return <Plane className={className} strokeWidth={1.6} />;
    case "transport":
      return <Car className={className} strokeWidth={1.6} />;
    case "entertainment":
      return <Clapperboard className={className} strokeWidth={1.6} />;
    case "shopping":
      return <ShoppingBag className={className} strokeWidth={1.6} />;
    case "health":
      return <HeartPulse className={className} strokeWidth={1.6} />;
    default:
      return <Receipt className={className} strokeWidth={1.6} />;
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

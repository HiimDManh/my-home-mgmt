import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { addMonths, monthLabel, type MonthString } from "@/lib/domain/dates";

/** Chuyển tháng bằng link để giữ được nút Quay lại và chia sẻ được địa chỉ. */
export function MonthNav({ path, month, current }: { path: "/chi-tieu" | "/chi-tieu/bao-cao" | "/chi-tieu/cua-toi"; month: MonthString; current: MonthString }) {
  const className = buttonVariants({ variant: "outline", size: "icon", className: "size-11" });
  return (
    <nav aria-label="Chọn tháng" className="flex items-center justify-between gap-2">
      <Link href={{ pathname: path, query: { thang: addMonths(month, -1) } }} aria-label="Tháng trước" className={className}>
        <ChevronLeft aria-hidden />
      </Link>
      <h2 className="font-medium">{monthLabel(month)}</h2>
      {month < current ? (
        <Link href={{ pathname: path, query: { thang: addMonths(month, 1) } }} aria-label="Tháng sau" className={className}>
          <ChevronRight aria-hidden />
        </Link>
      ) : (
        <span className="size-11" />
      )}
    </nav>
  );
}

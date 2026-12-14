import { useLocation } from "react-router-dom";
import HeaderTitle from "@/components/HeaderTitle";
import { NAV_ITEMS } from "@/components/layout/nav-items";

export default function ComingSoonScreen() {
  const { pathname } = useLocation();
  const title = NAV_ITEMS.find((i) => i.to === pathname)?.label ?? "";
  return (
    <div>
      <div className="mb-8">
        <HeaderTitle title={title} />
      </div>
      <p className="text-muted-foreground">Tính năng đang được phát triển.</p>
    </div>
  );
}

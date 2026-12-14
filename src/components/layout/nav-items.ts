import {
  CalendarDays,
  FileText,
  LayoutDashboard,
  Link2,
  MessageCircle,
  Rocket,
  ScrollText,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: "/dashboard", label: "Tổng quan", icon: LayoutDashboard },
  { to: "/accounts", label: "Tài khoản", icon: Users },
  { to: "/groups", label: "Nhóm", icon: UsersRound },
  { to: "/content", label: "Nội dung", icon: FileText },
  { to: "/campaigns", label: "Chiến dịch đăng", icon: Rocket },
  { to: "/posts", label: "Bài đã đăng", icon: Link2 },
  { to: "/comment-campaigns", label: "Chiến dịch comment", icon: MessageCircle },
  { to: "/schedule", label: "Lịch hẹn", icon: CalendarDays },
  { to: "/logs", label: "Nhật ký", icon: ScrollText },
];

export const DEFAULT_ROUTE = "/accounts";

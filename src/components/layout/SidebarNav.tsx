import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { memo } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { NAV_ITEMS } from "./nav-items";

function SidebarNav() {
  const { pathname } = useLocation();
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu className="gap-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <SidebarMenuItem key={to}>
              <SidebarMenuButton
                size="lg"
                isActive={pathname === to}
                tooltip={label}
                render={<NavLink to={to} />}
                className="px-3 font-medium data-active:bg-[#e6f4ff] data-active:text-primary dark:data-active:bg-primary dark:data-active:text-primary-foreground"
              >
                <Icon />
                <span>{label}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export default memo(SidebarNav);

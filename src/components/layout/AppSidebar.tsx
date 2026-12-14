import { memo } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";
import SidebarBrand from "./SidebarBrand";
import SidebarFooterControls from "./SidebarFooterControls";
import SidebarNav from "./SidebarNav";

function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b p-3">
        <SidebarBrand />
      </SidebarHeader>
      <SidebarContent className="p-2">
        <SidebarNav />
      </SidebarContent>
      <SidebarFooter className="border-t">
        <SidebarFooterControls />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

export default memo(AppSidebar);

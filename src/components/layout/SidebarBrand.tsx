import { memo } from "react";

function SidebarBrand() {
  return (
    <div className="flex items-center gap-3 px-2 py-2">
      <div className="flex size-11 items-center justify-center rounded-xl bg-linear-to-br from-primary to-sky-400 text-xl font-bold text-white italic shadow-lg shadow-primary/25">
        f
      </div>
      <div className="leading-tight">
        <div className="gradient-text text-base font-extrabold tracking-wide">
          AUTOPOST
        </div>
        <div className="text-xs tracking-wider text-muted-foreground uppercase">
          Facebook Groups
        </div>
      </div>
    </div>
  );
}

export default memo(SidebarBrand);

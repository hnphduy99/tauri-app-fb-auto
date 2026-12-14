import { memo } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { cn } from "cn";

interface Props {
  path: string;
  className?: string;
}

/** Local file rendered through Tauri's asset protocol. */
function ImageThumb({ path, className }: Props) {
  return (
    <img
      src={convertFileSrc(path)}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn("size-full object-cover", className)}
    />
  );
}

export default memo(ImageThumb);

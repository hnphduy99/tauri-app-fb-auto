import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { LogLevel } from "@/lib/logs-api";
import { Copy } from "lucide-react";
import { memo } from "react";
import { LEVELS, levelLabel } from "./LevelBadge";

interface Props {
  level: LogLevel | undefined;
  onCopyAll: () => void;
  autoScroll: boolean;
  onAutoScrollChange: (value: boolean) => void;
  onChange: (level: LogLevel | undefined) => void;
}

function LogsToolbar({
  level,
  onChange,
  onCopyAll,
  autoScroll,
  onAutoScrollChange,
}: Props) {
  return (
    <div className="mb-4 flex shrink-0 items-center gap-2">
      <Button
        size="sm"
        variant={level ? "outline" : "default"}
        onClick={() => onChange(undefined)}
      >
        Tất cả
      </Button>
      {LEVELS.map((l) => (
        <Button
          key={l}
          size="sm"
          variant={level === l ? "default" : "outline"}
          onClick={() => onChange(l)}
        >
          {levelLabel(l)}
        </Button>
      ))}
      <Label className="ml-auto cursor-pointer font-normal">
        <Checkbox checked={autoScroll} onCheckedChange={onAutoScrollChange} />
        Tự động cuộn
      </Label>
      <Button size="sm" variant="outline" onClick={onCopyAll}>
        <Copy />
        Sao chép tất cả
      </Button>
    </div>
  );
}

export default memo(LogsToolbar);

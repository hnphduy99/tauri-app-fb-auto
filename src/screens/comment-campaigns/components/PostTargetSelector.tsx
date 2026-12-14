import { Calendar, Pin } from "lucide-react";
import { cn } from "cn";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatUtc } from "@/lib/format";
import { parsePostUrls } from "../schema";
import type { PostedPost, PostSourceMode } from "../types";

interface Props {
  mode: PostSourceMode;
  onModeChange: (mode: PostSourceMode) => void;
  postedPosts: PostedPost[];
  selectedUrls: string[];
  onSelectedChange: (urls: string[]) => void;
  manualText: string;
  onManualTextChange: (text: string) => void;
  selectedError?: string;
  manualError?: string;
}

const MODES: { value: PostSourceMode; label: string }[] = [
  { value: "existing", label: "Có sẵn" },
  { value: "manual", label: "Nhập URL" },
  { value: "both", label: "Cả hai" },
];

export default function PostTargetSelector({
  mode,
  onModeChange,
  postedPosts,
  selectedUrls,
  onSelectedChange,
  manualText,
  onManualTextChange,
  selectedError,
  manualError,
}: Props) {
  const showExisting = mode === "existing" || mode === "both";
  const showManual = mode === "manual" || mode === "both";
  const allUrls = postedPosts.map((p) => p.postUrl);
  const allSelected =
    allUrls.length > 0 && allUrls.every((u) => selectedUrls.includes(u));

  const toggleOne = (url: string) => {
    if (selectedUrls.includes(url)) {
      onSelectedChange(selectedUrls.filter((u) => u !== url));
    } else {
      onSelectedChange([...selectedUrls, url]);
    }
  };

  const toggleAll = () => {
    onSelectedChange(allSelected ? [] : [...new Set(allUrls)]);
  };

  const manualCount = parsePostUrls(manualText).length;

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="font-medium">
          Bài đăng <span className="text-red-500">*</span>
        </Label>
        <div className="inline-flex overflow-hidden rounded-lg border bg-muted/40 p-0.5 text-xs">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => onModeChange(m.value)}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium transition-colors",
                mode === m.value
                  ? "bg-violet-500 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {showExisting && (
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {selectedUrls.length} / {postedPosts.length} bài đã chọn
            </span>
            {postedPosts.length > 0 && (
              <button
                type="button"
                className="font-medium text-violet-500 hover:underline"
                onClick={toggleAll}
              >
                {allSelected ? "Bỏ chọn tất cả" : "Chọn tất cả"}
              </button>
            )}
          </div>

          <div className="max-h-52 divide-y overflow-y-auto rounded-lg border bg-background/40">
            {postedPosts.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                Chưa có bài nào được đăng từ các chiến dịch đăng.
              </p>
            ) : (
              postedPosts.map((p) => {
                const checked = selectedUrls.includes(p.postUrl);
                return (
                  <label
                    key={p.id}
                    className="flex cursor-pointer items-start gap-2.5 px-3 py-2 text-xs hover:bg-muted/40"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 shrink-0 accent-violet-500"
                      checked={checked}
                      onChange={() => toggleOne(p.postUrl)}
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate font-medium text-violet-400">
                        {p.postUrl}
                      </p>
                      <p className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Pin className="size-3 text-rose-400" />
                          {p.campaignName}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="size-3" />
                          {formatUtc(p.createdAt)}
                        </span>
                      </p>
                      <p className="truncate italic text-muted-foreground">
                        "{p.contentTitle}"
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </div>
          {selectedError && (
            <p role="alert" className="text-xs text-destructive">
              {selectedError}
            </p>
          )}
        </div>
      )}

      {showManual && (
        <div className="grid gap-1.5">
          <span className="text-xs text-muted-foreground">
            Nhập link bài viết, mỗi link một dòng · {manualCount} link
          </span>
          <Textarea
            rows={4}
            className="font-mono text-xs"
            placeholder={
              "https://www.facebook.com/groups/123456/permalink/789012\nhttps://www.facebook.com/groups/ten-nhom/posts/112233"
            }
            value={manualText}
            aria-invalid={!!manualError}
            onChange={(e) => onManualTextChange(e.target.value)}
          />
          {manualError && (
            <p role="alert" className="text-xs text-destructive">
              {manualError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

import HeaderTitle from "@/components/HeaderTitle";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/clipboard";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { formatLogLine } from "./components/LogRow";
import LogsTable from "./components/LogsTable";
import LogsToolbar from "./components/LogsToolbar";
import { useLogs } from "./hooks/useLogs";

export default function LogsScreen() {
  const { logs, level, setLevel, clear } = useLogs();
  const [autoScroll, setAutoScroll] = useState(true);

  const handleCopyAll = () =>
    void copyText(
      logs.map(formatLogLine).join("\n"),
      "Đã sao chép toàn bộ log",
    );

  return (
    <div className="flex h-full flex-col">
      <div className="mb-8 flex items-center justify-between">
        <HeaderTitle title={"Nhật ký hoạt động"} />
        <Button variant="destructive" onClick={clear}>
          <Trash2 size={16} />
          Xoá nhật ký
        </Button>
      </div>
      <LogsToolbar
        level={level}
        onChange={setLevel}
        onCopyAll={handleCopyAll}
        autoScroll={autoScroll}
        onAutoScrollChange={setAutoScroll}
      />
      <LogsTable
        logs={logs}
        autoScroll={autoScroll}
        onUserScrollUp={() => setAutoScroll(false)}
      />
    </div>
  );
}

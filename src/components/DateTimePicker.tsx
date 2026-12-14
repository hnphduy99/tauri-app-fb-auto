import { useState } from "react";
import { format, startOfToday } from "date-fns";
import { vi } from "date-fns/locale";
import { CalendarIcon, Clock } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface DateTimePickerProps {
  id?: string;
  value: Date | undefined;
  onChange: (date: Date | undefined) => void;
  invalid?: boolean;
  disablePast?: boolean;
}

/** Converts a local Date to SQLite UTC "YYYY-MM-DD HH:MM:SS". */
export function dateToUtcString(d: Date): string {
  return d.toISOString().slice(0, 19).replace("T", " ");
}

/** Parses SQLite UTC "YYYY-MM-DD HH:MM:SS" into a local Date. */
export function utcStringToDate(utc: string): Date {
  return new Date(utc.replace(" ", "T") + "Z");
}

function defaultTimeForDate(selected: Date): { hours: number; minutes: number } {
  const now = new Date();
  const isToday =
    selected.getFullYear() === now.getFullYear() &&
    selected.getMonth() === now.getMonth() &&
    selected.getDate() === now.getDate();
  if (isToday) {
    const next = new Date(now.getTime() + 15 * 60 * 1000);
    return { hours: next.getHours(), minutes: next.getMinutes() };
  }
  return { hours: 9, minutes: 0 };
}

export default function DateTimePicker({
  id,
  value,
  onChange,
  invalid,
  disablePast = true,
}: DateTimePickerProps) {
  const [open, setOpen] = useState(false);

  const timeValue = value ? format(value, "HH:mm") : "";

  const handleDateSelect = (picked: Date | undefined) => {
    if (!picked) {
      onChange(undefined);
      return;
    }
    const next = new Date(picked);
    if (value) {
      next.setHours(value.getHours(), value.getMinutes(), 0, 0);
    } else {
      const def = defaultTimeForDate(picked);
      next.setHours(def.hours, def.minutes, 0, 0);
    }
    onChange(next);
    setOpen(false);
  };

  const handleTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!raw) return;
    const [h, m] = raw.split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return;
    const base = value ? new Date(value) : new Date();
    base.setHours(h, m, 0, 0);
    onChange(base);
  };

  return (
    <div className="flex items-center gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              type="button"
              variant="outline"
              aria-invalid={invalid}
              className={cn(
                "flex-1 justify-start text-left font-normal",
                !value && "text-muted-foreground",
              )}
            />
          }
        >
          <CalendarIcon className="size-4 shrink-0" />
          {value ? format(value, "dd/MM/yyyy", { locale: vi }) : "Chọn ngày"}
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={value}
            onSelect={handleDateSelect}
            locale={vi}
            disabled={disablePast ? { before: startOfToday() } : undefined}
            autoFocus
          />
        </PopoverContent>
      </Popover>

      <div className="relative w-32 shrink-0">
        <Clock className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="time"
          aria-label="Giờ chạy"
          aria-invalid={invalid}
          value={timeValue}
          onChange={handleTimeChange}
          className="pl-8 tabular-nums [&::-webkit-calendar-picker-indicator]:hidden"
        />
      </div>
    </div>
  );
}

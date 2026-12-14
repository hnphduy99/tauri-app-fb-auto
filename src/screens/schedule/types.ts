export type ScheduleKind = "post" | "comment";
export type ScheduleFilter = "all" | ScheduleKind;

export interface ScheduleItem {
  id: number;
  kind: ScheduleKind;
  name: string;
  accountName: string | null;
  accountContact: string;
  pageName: string | null;
  targetSummary: string;
  status: string;
  scheduledAt: string;
}

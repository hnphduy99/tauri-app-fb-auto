import { toast } from "sonner";

export async function copyText(text: string, successMessage = "Đã sao chép") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(successMessage);
  } catch {
    toast.error("Không thể sao chép");
  }
}

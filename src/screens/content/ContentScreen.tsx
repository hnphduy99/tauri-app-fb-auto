import { useCallback, useState } from "react";
import HeaderTitle from "@/components/HeaderTitle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus } from "lucide-react";
import ContentFormDialog from "./components/ContentFormDialog";
import ContentList from "./components/ContentList";
import { useContents } from "./hooks/useContents";
import type { ContentFormValues } from "./schema";
import type { PostContent } from "./types";

export default function ContentScreen() {
  const { contents, loading, save, remove } = useContents();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PostContent | null>(null);

  const openAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const handleEdit = useCallback((content: PostContent) => {
    setEditing(content);
    setDialogOpen(true);
  }, []);

  const handleSubmit = useCallback(
    (values: ContentFormValues) => save(values, editing?.id),
    [save, editing],
  );

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <HeaderTitle title={"Nội dung bài viết"} />
        <Button onClick={openAdd}>
          <Plus size={16} />
          Tạo nội dung
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <ContentList contents={contents} onEdit={handleEdit} onDelete={remove} />
      )}

      <ContentFormDialog
        open={dialogOpen}
        content={editing}
        onOpenChange={setDialogOpen}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

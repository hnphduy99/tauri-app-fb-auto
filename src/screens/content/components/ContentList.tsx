import type { PostContent } from "../types";
import ContentCard from "./ContentCard";

interface Props {
  contents: PostContent[];
  onEdit: (content: PostContent) => void;
  onDelete: (content: PostContent) => void;
}

export default function ContentList({ contents, ...actions }: Props) {
  if (contents.length === 0) {
    return (
      <div className="rounded-lg border p-10 text-center text-muted-foreground">
        Chưa có nội dung nào
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      {contents.map((c) => (
        <ContentCard key={c.id} content={c} {...actions} />
      ))}
    </div>
  );
}

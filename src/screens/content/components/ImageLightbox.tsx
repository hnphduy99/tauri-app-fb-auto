import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import ImageThumb from "./ImageThumb";

interface Props {
  path: string | null;
  onClose: () => void;
}

export default function ImageLightbox({ path, onClose }: Props) {
  return (
    <Dialog open={!!path} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogTitle className="sr-only">Xem ảnh</DialogTitle>
        {path && (
          <div className="flex max-h-[80vh] justify-center overflow-hidden rounded-lg">
            <ImageThumb path={path} className="size-auto max-h-[80vh] object-contain" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

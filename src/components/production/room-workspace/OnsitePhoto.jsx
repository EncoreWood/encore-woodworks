import { ImageOff, Loader2 } from "lucide-react";
import useOnsitePhotoBlob from "./useOnsitePhotoBlob";
import { photoErrorMessage } from "@/lib/onsiteImage";

/**
 * Renders a privately stored onsite photo by record id. The signed link is
 * minted by the roomOnsiteImages function, which re-checks staff access; HEIC
 * photos are converted locally so they also show on Windows browsers.
 */
export default function OnsitePhoto({ photoId, fileName = "", alt = "", className = "" }) {
  const { data: url, isLoading, isError, error } = useOnsitePhotoBlob(photoId, fileName);

  if (isLoading) {
    return (
      <div className={`flex items-center justify-center bg-slate-100 ${className}`}>
        <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
      </div>
    );
  }

  if (isError || !url) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 text-slate-400 ${className}`}
        title={photoErrorMessage(error)}
      >
        <ImageOff className="w-4 h-4" />
      </div>
    );
  }

  return <img src={url} alt={alt} className={className} loading="lazy" />;
}
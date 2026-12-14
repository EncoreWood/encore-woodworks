import { ImageOff, Loader2 } from "lucide-react";
import useOnsitePhotoUrl from "./useOnsitePhotoUrl";

/**
 * Renders a privately stored onsite photo by record id. The signed link is
 * minted by the roomOnsiteImages function, which re-checks staff access.
 */
export default function OnsitePhoto({ photoId, alt = "", className = "" }) {
  const { data: url, isLoading, isError } = useOnsitePhotoUrl(photoId);

  if (isLoading) {
    return (
      <div className={`flex items-center justify-center bg-slate-100 ${className}`}>
        <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
      </div>
    );
  }

  if (isError || !url) {
    return (
      <div className={`flex items-center justify-center bg-slate-100 text-slate-400 ${className}`} title="Photo unavailable">
        <ImageOff className="w-4 h-4" />
      </div>
    );
  }

  return <img src={url} alt={alt} className={className} loading="lazy" />;
}
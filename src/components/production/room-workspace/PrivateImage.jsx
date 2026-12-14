import { ImageOff, Loader2 } from "lucide-react";
import useSignedFileUrl from "./useSignedFileUrl";

/**
 * Renders a privately stored photo (file_uri) through a short-lived signed URL.
 */
export default function PrivateImage({ fileUri, alt = "", className = "" }) {
  const { data: url, isLoading, isError } = useSignedFileUrl(fileUri);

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
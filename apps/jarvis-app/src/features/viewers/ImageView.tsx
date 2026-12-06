import { useEffect, useState } from "react";
import { cx } from "../../shared/lib/cx";
import { imageMime } from "./kind";

/** A picture on a checkerboard so transparency shows: fitted to the pane, or actual size on click. */
export default function ImageView({ data, path }: { data: ArrayBuffer; path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [actual, setActual] = useState(false);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([data], { type: imageMime(path) }));
    setUrl(u);
    setBroken(false);
    return () => URL.revokeObjectURL(u);
  }, [data, path]);
  const name = path.slice(path.lastIndexOf("/") + 1);
  if (broken) return <p className="p-6 text-sm text-danger-text">Couldn't show this picture: the file may be damaged or in a format this browser can't draw.</p>;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line px-3 text-xs text-muted">
        <span className="flex-1 font-mono tabular-nums">{size ? `${size.w} × ${size.h}` : ""}</span>
        <button type="button" aria-pressed={actual} onClick={() => setActual((a) => !a)} className="pressable rounded px-2 py-1 hover:bg-surface-2 hover:text-fg">
          {actual ? "Fit" : "Actual size"}
        </button>
      </div>
      <div className={cx("min-h-0 flex-1 overflow-auto bg-[repeating-conic-gradient(var(--surface-2)_0_25%,transparent_0_50%)] bg-[length:16px_16px] p-6", !actual && "flex items-center justify-center")}>
        {url ? (
          <img
            src={url}
            alt={name}
            onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            onError={() => setBroken(true)}
            onClick={() => setActual((a) => !a)}
            className={cx("shadow-float", actual ? "max-w-none cursor-zoom-out" : "max-h-full max-w-full cursor-zoom-in object-contain")}
          />
        ) : null}
      </div>
    </div>
  );
}

import type { Artifact } from "@superskill/protocol";
import { useArtifactHtml, withCsp } from "../hooks/useArtifactHtml";

/** Rendered at this width, then scaled down to the card: a real page, in miniature. */
const PAGE_W = 1024;
const SCALE = 0.25;

/**
 * A live thumbnail of an HTML report: the same sandbox as the viewer (scripts, no origin, no
 * network), inert and hidden from assistive tech since the card's title says what it is.
 */
export function ArtifactPreview({ artifact, page }: { artifact: Artifact; page?: { width: number; height: number } }) {
  const html = useArtifactHtml(artifact);
  // A fixed-size page (the chat card's thumbnail) scales the whole width into it; the list's card is 128px tall.
  const scale = page ? page.width / PAGE_W : SCALE;
  const boxH = page ? page.height : 128;
  return (
    <span aria-hidden="true" className="relative block overflow-hidden rounded-md bg-surface-2 ring-1 ring-line/60" style={page ? { width: page.width, height: page.height } : { height: 128 }}>
      {html.data ? (
        <iframe
          title=""
          tabIndex={-1}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          loading="lazy"
          srcDoc={withCsp(html.data)}
          className="pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-white [color-scheme:light]"
          style={{ width: PAGE_W, height: boxH / scale, transform: `scale(${scale})` }}
        />
      ) : (
        <span className="absolute inset-0 animate-pulse bg-surface-2" />
      )}
    </span>
  );
}

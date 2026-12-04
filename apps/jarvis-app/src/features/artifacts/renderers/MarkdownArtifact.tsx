import { Markdown } from "../../../shared/ui/Markdown";
import { InvalidContent } from "./InvalidContent";
import type { ArtifactRendererProps } from "./types";

export default function MarkdownArtifact({ content }: ArtifactRendererProps) {
  if (typeof content !== "string") return <InvalidContent kind="markdown" />;
  return <Markdown source={content} wikilinks className="mx-auto max-w-[68ch] px-5 py-5 wide:px-8 wide:py-6" />;
}

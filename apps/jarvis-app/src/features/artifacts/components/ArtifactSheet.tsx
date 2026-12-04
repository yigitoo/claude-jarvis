import { DESKTOP_QUERY, useMediaQuery } from "../../../shared/hooks/useMediaQuery";
import { closeArtifact, openArtifactId } from "../uiStore";
import { OpenArtifact } from "./OpenArtifact";
import { FullscreenDialog } from "../../../shared/ui/FullscreenDialog";

/** Phones: the open artifact takes the whole screen. Desktop uses split panes instead. */
export function ArtifactSheet() {
  const id = openArtifactId.use();
  const desktop = useMediaQuery(DESKTOP_QUERY);
  if (desktop || !id) return null;
  return (
    <FullscreenDialog label="Artifact" onClose={closeArtifact}>
      <OpenArtifact id={id} onClose={closeArtifact} />
    </FullscreenDialog>
  );
}

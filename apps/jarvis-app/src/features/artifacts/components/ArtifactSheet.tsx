import { useLocation } from "wouter";
import { useIsWide } from "../../../shared/hooks/useMediaQuery";
import { FULL_HUD_ROUTE } from "../../hud/fullscreen";
import { useModalDialog } from "../../../shared/hooks/useModalDialog";
import { closeArtifact, openArtifactId } from "../uiStore";
import { OpenArtifact } from "./OpenArtifact";
import { FullscreenDialog } from "../../../shared/ui/FullscreenDialog";

/** Phones: the open artifact takes the whole screen. Desktop: a large centred popup over the page. The HUD: its stage. */
export function ArtifactSheet() {
  const id = openArtifactId.use();
  const desktop = useIsWide();
  const [location] = useLocation();
  // The full-screen HUD shows artifacts on its own stage.
  if (!id || location === FULL_HUD_ROUTE) return null;
  if (desktop) return <ArtifactPopup id={id} />;
  return (
    <FullscreenDialog label="Artifact" onClose={closeArtifact}>
      <OpenArtifact id={id} onClose={closeArtifact} />
    </FullscreenDialog>
  );
}

function ArtifactPopup({ id }: { id: string }) {
  const { ref, onCancel } = useModalDialog(true, closeArtifact);
  return (
    <dialog ref={ref} aria-label="Artifact" onCancel={onCancel} className="jv-sheet bg-transparent">
      {/* A click on the dimmed area around the panel closes it, like Escape. */}
      <div className="flex h-full items-center justify-center p-6" onClick={(e) => e.target === e.currentTarget && closeArtifact()}>
        <div className="jv-sheet-panel flex h-[min(56rem,90vh)] w-[min(76rem,92vw)] flex-col overflow-hidden rounded-xl bg-surface shadow-float ring-1 ring-line-strong/60 [&_header]:min-h-14">
          <OpenArtifact id={id} onClose={closeArtifact} />
        </div>
      </div>
    </dialog>
  );
}

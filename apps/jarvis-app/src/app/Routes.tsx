import { Route, Switch } from "wouter";
import { TaskDetailScreen } from "../features/tasks/components/TaskDetailScreen";
import { SettingsScreen } from "../features/settings/components/SettingsScreen";
import { BrainScreen } from "../features/brain/components/BrainScreen";
import { BrainPageScreen } from "../features/brain/components/BrainPageScreen";
import { ArtifactsScreen } from "../features/artifacts/components/ArtifactsScreen";
import { ActionsScreen } from "../features/actions/components/ActionsScreen";
import { GestureScreen } from "../features/vision/components/GestureScreen";
import { safeDecode } from "../shared/lib/safeDecode";
import { DesktopEmpty } from "./DesktopEmpty";

/** Main-pane routes (the home column is always the sidebar on desktop). */
export function Routes() {
  return (
    <Switch>
      <Route path="/t/:id">{(p) => <TaskDetailScreen key={p.id} id={p.id} />}</Route>
      <Route path="/artifacts" component={ArtifactsScreen} />
      <Route path="/actions" component={ActionsScreen} />
      <Route path="/gestures" component={GestureScreen} />
      <Route path="/brain" component={BrainScreen} />
      <Route path="/brain/:slug">{(p) => <BrainPageScreen key={p.slug} slug={safeDecode(p.slug)} />}</Route>
      <Route path="/settings" component={SettingsScreen} />
      <Route component={DesktopEmpty} />
    </Switch>
  );
}

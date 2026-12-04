import { lazy, Suspense, type ComponentType } from "react";
import { Route, Switch, useLocation } from "wouter";
import { ScreenErrorBoundary } from "./ScreenErrorBoundary";
import { TaskDetailScreen } from "../features/tasks/components/TaskDetailScreen";
import { safeDecode } from "../shared/lib/safeDecode";
import { HomeScreen } from "../features/home/components/HomeScreen";

// Secondary screens are code-split; the home + task path stays in the main chunk.
const named = <K extends string>(load: () => Promise<Record<K, ComponentType>>, key: K) => lazy(() => load().then((m) => ({ default: m[key] })));
const ProjectsScreen = named(() => import("../features/projects/components/ProjectsScreen"), "ProjectsScreen");
const ArtifactsScreen = named(() => import("../features/artifacts/components/ArtifactsScreen"), "ArtifactsScreen");
const ActionsScreen = named(() => import("../features/actions/components/ActionsScreen"), "ActionsScreen");
const GestureScreen = named(() => import("../features/vision/components/GestureScreen"), "GestureScreen");
const BrainScreen = named(() => import("../features/brain/components/BrainScreen"), "BrainScreen");
const SettingsScreen = named(() => import("../features/settings/components/SettingsScreen"), "SettingsScreen");
const BrainPageScreen = lazy(() =>
  import("../features/brain/components/BrainPageScreen").then((m) => ({
    default: m.BrainPageScreen,
  })),
);

/** Main-pane routes. */
export function Routes() {
  const [location] = useLocation();
  return (
    <ScreenErrorBoundary resetKey={location}>
      <Suspense fallback={null}>
        <Switch>
          <Route path="/t/:id">{(p) => <TaskDetailScreen key={p.id} id={p.id} />}</Route>
          <Route path="/projects" component={ProjectsScreen} />
          <Route path="/artifacts" component={ArtifactsScreen} />
          <Route path="/actions" component={ActionsScreen} />
          <Route path="/gestures" component={GestureScreen} />
          <Route path="/brain" component={BrainScreen} />
          <Route path="/brain/:slug">{(p) => <BrainPageScreen key={p.slug} slug={safeDecode(p.slug)} />}</Route>
          <Route path="/settings" component={SettingsScreen} />
          <Route component={HomeScreen} />
        </Switch>
      </Suspense>
    </ScreenErrorBoundary>
  );
}

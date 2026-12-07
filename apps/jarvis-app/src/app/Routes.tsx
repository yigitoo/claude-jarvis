import { lazy, Suspense, type ComponentType } from "react";
import { Redirect, Route, Switch, useLocation } from "wouter";
import { RouteLoader } from "./RouteLoader";
import { ScreenErrorBoundary } from "./ScreenErrorBoundary";
import { TaskDetailScreen } from "../features/tasks/components/TaskDetailScreen";
import { safeDecode } from "../shared/lib/safeDecode";
import { HomeScreen } from "../features/home/components/HomeScreen";
import { OpenApprovalsRoute } from "../features/approvals/components/OpenApprovalsRoute";

// Secondary screens are code-split; the home + task path stays in the main chunk.
const named = <K extends string>(load: () => Promise<Record<K, ComponentType>>, key: K) => lazy(() => load().then((m) => ({ default: m[key] })));
const ProjectsScreen = named(() => import("../features/projects/components/ProjectsScreen"), "ProjectsScreen");
const ArtifactsScreen = named(() => import("../features/artifacts/components/ArtifactsScreen"), "ArtifactsScreen");
const ActionsScreen = named(() => import("../features/actions/components/ActionsScreen"), "ActionsScreen");
const GestureScreen = named(() => import("../features/vision/components/GestureScreen"), "GestureScreen");
const SchedulesScreen = named(() => import("../features/schedules/components/SchedulesScreen"), "SchedulesScreen");
const IssuesScreen = named(() => import("../features/issues/components/IssuesScreen"), "IssuesScreen");
const LibraryScreen = named(() => import("../features/library/components/LibraryScreen"), "LibraryScreen");
const HubScreen = named(() => import("../features/hub/components/HubScreen"), "HubScreen");
const DatabasesScreen = named(() => import("../features/databases/components/DatabasesScreen"), "DatabasesScreen");
const EmailScreen = named(() => import("../features/email/components/EmailScreen"), "EmailScreen");
const CodeScreen = lazy(() => import("../features/code/components/CodeScreen").then((m) => ({ default: m.CodeScreen })));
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
      <Suspense fallback={<RouteLoader />}>
        <Switch>
          <Route path="/t/:id">{(p) => <TaskDetailScreen key={p.id} id={p.id} />}</Route>
          <Route path="/projects" component={ProjectsScreen} />
          <Route path="/artifacts" component={ArtifactsScreen} />
          <Route path="/scheduled" component={SchedulesScreen} />
          <Route path="/issues" component={IssuesScreen} />
          <Route path="/email" component={EmailScreen} />
          <Route path="/library" component={LibraryScreen} />
          <Route path="/hub" component={HubScreen} />
          <Route path="/databases" component={DatabasesScreen} />
          <Route path="/actions" component={ActionsScreen} />
          <Route path="/gestures" component={GestureScreen} />
          <Route path="/brain"><Redirect to="/settings/memory" replace /></Route>
          <Route path="/brain/:slug">{(p) => <BrainPageScreen key={p.slug} slug={safeDecode(p.slug)} />}</Route>
          <Route path="/code">{() => <CodeScreen />}</Route>
          <Route path="/code/:id">{(p) => <CodeScreen id={safeDecode(p.id)} />}</Route>
          <Route path="/settings/:section?">
            <HomeScreen />
            <SettingsScreen />
          </Route>
          <Route path="/approvals" component={OpenApprovalsRoute} />
          <Route component={HomeScreen} />
        </Switch>
      </Suspense>
    </ScreenErrorBoundary>
  );
}

import { useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Route, Router, Switch } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { credentials } from "../shared/auth/credentials";
import { LiveProvider } from "../features/live/LiveProvider";
import { pendingPairCode } from "../features/auth/pairHash";
import { PairScreen } from "../features/auth/components/PairScreen";
import { HudScreen } from "../features/hud/components/HudScreen";
import { isVoicePillRoute, VoicePillScreen } from "../features/voice/pill/VoicePillScreen";
import { OrbScreen } from "../features/orb/OrbScreen";
import { isOrbRoute } from "../features/orb/orbMode";
import { eventHandlers, resyncHandlers } from "./eventHandlers";
import { makeQueryClient } from "./queryClient";
import { clearSavedCaches, persistCache, restoreCache } from "./persistCache";
import { Shell } from "./Shell";
import { SettingsSync } from "../features/settings/SettingsSync";
import { writeSyncState } from "../features/settings/sync";

export function App() {
  const cred = credentials.use();
  // What this device last saw, so lists open at once and stay readable offline.
  const [qc] = useState(() => {
    const client = makeQueryClient();
    const id = credentials.get()?.deviceId;
    if (id) restoreCache(client, id);
    return client;
  });
  const deviceId = cred?.deviceId ?? null;
  useEffect(() => {
    if (!deviceId) {
      clearSavedCaches();
      return;
    }
    return persistCache(qc, deviceId);
  }, [qc, deviceId]);
  const [repair, setRepair] = useState(() => pendingPairCode() !== null);
  const [pillOnly] = useState(isVoicePillRoute);
  const [orbOnly] = useState(isOrbRoute);

  // The desktop pill window: no pairing screen, no event stream, just the pill (the query client
  // serves the speech engine's status for the talk key). It is created before the computer is
  // paired; once the main window pairs, it starts over with the new credential (keyed below).
  if (pillOnly)
    return (
      <QueryClientProvider client={qc}>
        <VoicePillScreen key={cred?.deviceId ?? "unpaired"} />
      </QueryClientProvider>
    );

  // The desktop corner orb window: the live core alone, fed over the bridge.
  if (orbOnly) return <OrbScreen />;

  if (!cred || repair) {
    return (
      <QueryClientProvider client={qc}>
        <PairScreen
          initialCode={pendingPairCode() ?? ""}
          alreadyPairedWith={cred?.computerName ?? null}
          onPaired={() => {
            qc.clear();
            clearSavedCaches();
            // Maybe someone else's hub or account now: take its settings, don't overwrite them.
            writeSyncState({ at: null, dirty: false });
            setRepair(false);
          }}
          onCancel={cred ? () => setRepair(false) : undefined}
        />
      </QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={qc}>
      <Router hook={useHashLocation}>
        <LiveProvider key={cred.deviceId} handlers={eventHandlers} onResync={resyncHandlers}>
          <SettingsSync />
          <Switch>
            <Route path="/hud" component={HudScreen} />
            <Route component={Shell} />
          </Switch>
        </LiveProvider>
      </Router>
    </QueryClientProvider>
  );
}

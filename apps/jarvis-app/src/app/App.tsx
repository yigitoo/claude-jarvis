import { useState, useSyncExternalStore } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { credentials } from "./lib/auth";
import { makeQueryClient } from "./lib/queries";
import { LiveProvider } from "./lib/live";
import { pendingPairCode } from "./lib/pairHash";
import { PairScreen } from "./screens/Pair";
import { Shell } from "./screens/Shell";

export function App() {
  const [qc] = useState(makeQueryClient);
  const cred = useSyncExternalStore(credentials.subscribe, credentials.get);
  const [repair, setRepair] = useState(() => pendingPairCode() !== null);

  return (
    <QueryClientProvider client={qc}>
      {!cred || repair ? (
        <PairScreen
          initialCode={pendingPairCode() ?? ""}
          alreadyPairedWith={cred?.computerName ?? null}
          onPaired={() => {
            qc.clear();
            setRepair(false);
          }}
          onCancel={cred ? () => setRepair(false) : undefined}
        />
      ) : (
        <Router hook={useHashLocation}>
          <LiveProvider key={cred.deviceId}>
            <Shell />
          </LiveProvider>
        </Router>
      )}
    </QueryClientProvider>
  );
}

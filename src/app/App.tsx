import { useEffect } from "react";
import { HomeScreen } from "../features/home/HomeScreen";
import { ResultsScreen } from "../features/results/ResultsScreen";
import { SetupScreen, defaultScenario } from "../features/scenario-setup/SetupScreen";
import { GameScreen } from "../features/standard-game/GameScreen";
import { useSession } from "../features/standard-game/store/sessionStore";

function startup() {
  const { packs, startSession, state, tryRestore } = useSession.getState();
  // Dev shortcut: ?quickstart jumps straight into a default session.
  if (import.meta.env.DEV && new URLSearchParams(location.search).has("quickstart")) {
    const pack = packs[0];
    if (!state) startSession({ ...defaultScenario(pack.id, (pack.champions[24] ?? pack.champions[0]).id), seed: 7, ...(new URLSearchParams(location.search).has("copies") ? { objective: "MULTIPLE" as const, targetCopies: Number(new URLSearchParams(location.search).get("copies")) } : {}) });
    return;
  }
  if (import.meta.env.DEV && new URLSearchParams(location.search).has("results")) {
    // Dev preview: a short scripted session so the results screen has data.
    const pack = packs[0];
    startSession({ ...defaultScenario(pack.id, (pack.champions[24] ?? pack.champions[0]).id), seed: 7, endOnObjective: false }, { countdownMs: 0 });
    const { dispatch } = useSession.getState();
    let i = 0;
    const tick = () => {
      if (i++ >= 12) return void dispatch({ type: "END" });
      dispatch({ type: "BUY_CHAMPION", slotIndex: i % 5 });
      dispatch({ type: "ROLL_SHOP" });
      setTimeout(tick, 150 + ((i * 397) % 900));
    };
    setTimeout(tick, 400);
    return;
  }
  if (import.meta.env.DEV && new URLSearchParams(location.search).has("setup")) {
    useSession.getState().go("setup");
    return;
  }
  tryRestore();
}

export function App() {
  const screen = useSession((s) => s.screen);
  const initPacks = useSession((s) => s.initPacks);
  const packsReady = useSession((s) => s.packsReady);

  useEffect(() => {
    // Packs (incl. those in public/packs) must be loaded before restoring or starting a session.
    let cancelled = false;
    initPacks().then(() => {
      if (!cancelled) startup();
    });
    return () => {
      cancelled = true;
    };
  }, [initPacks]);

  if (!packsReady) return <div className="loading">Loading champion data…</div>;

  switch (screen) {
    case "setup":
      return <SetupScreen />;
    case "game":
      return <GameScreen />;
    case "results":
      return <ResultsScreen />;
    default:
      return <HomeScreen />;
  }
}

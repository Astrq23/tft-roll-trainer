import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { installGameSounds } from "./features/standard-game/gameSounds";
import { App } from "./app/App";
import { ErrorBoundary } from "./app/ErrorBoundary";
import "./styles.css";

installGameSounds();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

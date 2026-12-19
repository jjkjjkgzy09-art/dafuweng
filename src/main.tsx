import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { unlockAudio } from "./audio";
import "./styles.css";

const unlock = () => unlockAudio();
window.addEventListener("pointerdown", unlock, { passive: true });
window.addEventListener("touchstart", unlock, { passive: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

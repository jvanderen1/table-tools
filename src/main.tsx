import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import "@fontsource-variable/inter";
import "@fontsource-variable/cinzel";
import App from "./App";
import { UpdatePrompt } from "./UpdatePrompt";
import { requestPersistentStorage } from "./lib/backup";
import "./styles.css";

void requestPersistentStorage();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      {/* Register the offline worker once, including direct Table display launches. */}
      <UpdatePrompt>
        <App />
      </UpdatePrompt>
    </HashRouter>
  </StrictMode>,
);

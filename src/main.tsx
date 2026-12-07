import "@fontsource-variable/inter";
import "./globals.css";
import { createRoot } from "react-dom/client";
import App from "./App";
import { startServiceWorker } from "./serviceWorker";
import { startData } from "./store";

startData();
void startServiceWorker();
// A dialog that was open before a reload is gone, but its step in the history is not.
if (history.state?.layer) history.replaceState(null, "");

createRoot(document.getElementById("root")!).render(<App />);

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import App from "./App";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { initSessionGuard } from "./utils/sessionGuard";
import "./styles/index.css";
import "./styles/feature-tour.css";

initSessionGuard();

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error('Could not find the application root element "#root".');
}

const isVercelHost =
  typeof window !== "undefined" &&
  window.location.hostname.endsWith(".vercel.app");

createRoot(rootElement).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      {isVercelHost && <Analytics />}
      {isVercelHost && <SpeedInsights />}
    </ErrorBoundary>
  </StrictMode>,
);

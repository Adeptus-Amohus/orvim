import React, { useState, type ReactNode } from "react";
import ReactDOM from "react-dom/client";
import StartupLoader from "./app/StartupLoader";
import { interfaceLanguage } from "./features/workspace/interface-language.js";
import { startAppearance } from "./features/workspace/start-appearance.js";
import "./styles/application.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("The application root element is missing.");
}

const appearance = startAppearance();
document.documentElement.dataset.startup = appearance;
document.documentElement.style.colorScheme = appearance;

const application = ReactDOM.createRoot(root);
// One loading screen stays mounted until the workspace is ready: mounting it
// again would restart the turn of the mark.
function Root({
  children,
}: {
  children?: (onLoading: (loading: boolean) => void) => ReactNode;
}) {
  const [loading, setLoading] = useState(true);
  return (
    <>
      {loading && <StartupLoader />}
      {children?.(setLoading)}
    </>
  );
}

application.render(<Root />);
// Paint the small loading shell before parsing and mounting the workspace.
void import("./app/FullApp").then(
  ({ default: App }) =>
    application.render(
      <Root>
        {(onLoading) => (
          <React.StrictMode>
            <App onLoading={onLoading} />
          </React.StrictMode>
        )}
      </Root>,
    ),
  () =>
    application.render(
      <div className="startup">
        <p>
          {interfaceLanguage() === "en"
            ? "Could not open Orvim."
            : "Не удалось открыть Orvim."}
        </p>
        <button onClick={() => location.reload()}>
          {interfaceLanguage() === "en" ? "Retry" : "Повторить"}
        </button>
      </div>,
    ),
);

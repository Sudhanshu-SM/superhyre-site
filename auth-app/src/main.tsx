import "./styles";
import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { applyKeyFrom } from "./applyKey";
import { reviewTokenFrom } from "./reviewKey";
import { stylesReady } from "./stylesReady";
import { Loader } from "./components/Loader";
import { recoverFromMissingChunks } from "./chunkRecovery";
import { startTheme } from "./theme";
import { movedTo } from "./consoleMap";

/* A deploy can remove the file a screen needs while a page is open or cached: reload once onto the current build. */
recoverFromMissingChunks();

/* The candidate's page is a file of its own: nobody opening the console or the sign-in carries it. */
const ApplyPage = lazy(() => import("./ApplyPage").then((m) => ({ default: m.ApplyPage })));
/* So is the client's review page (#/review/<token>): no sign-in, no console. */
const ReviewPage = lazy(() => import("./ReviewPage").then((m) => ({ default: m.ReviewPage })));
const AgentPreview = lazy(() => import("./agentCards/Preview").then((m) => ({ default: m.AgentPreview })));
/* The arrival scene (joining a team, opening a new one) sits over whatever the app is showing, so it is mounted
   here, once, where no screen's own render can restart it. It draws nothing until a flight begins. */
const FlightHost = lazy(() => import("./screens/FlightScene").then((m) => ({ default: m.FlightHost })));

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing from index.html");

/** The candidate page (#/apply/…) and the client's review page (#/review/…) render on their own, with no console
    and no sign-in: they are what a form link and a client link open. Everything else is the app. */
function Root() {
  const [key, setKey] = useState(() => applyKeyFrom(window.location.hash, window.location.pathname));
  const [review, setReview] = useState(() => reviewTokenFrom(window.location.hash, window.location.pathname));
  const [, bump] = useState(0);
  useEffect(() => {
    const on = () => {
      setKey(applyKeyFrom(window.location.hash, window.location.pathname));
      setReview(reviewTokenFrom(window.location.hash, window.location.pathname));
      bump((n) => n + 1);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  // The chat's narration and cards, scripted, for looking at them without a server.
  if (window.location.hash.startsWith("#/agent-preview")) {
    return (
      <Suspense fallback={null}>
        <AgentPreview />
      </Suspense>
    );
  }
  if (review) {
    return (
      <Suspense fallback={<div className="boot"><Loader size="lg" label="Loading" /></div>}>
        <ReviewPage key={review} token={review} />
      </Suspense>
    );
  }
  return key ? (
    <Suspense fallback={<div className="boot"><Loader size="lg" label="Loading" /></div>}>
      <ApplyPage key={key} formKey={key} />
    </Suspense>
  ) : <Themed><App /><Suspense fallback={null}><FlightHost /></Suspense></Themed>;
}

/** Light or dark for the whole app, the sign-in included. The candidate's page is its own, always light. */
function Themed({ children }: { children: ReactNode }) {
  useEffect(() => startTheme(), []);
  return <>{children}</>;
}

/* index.html does not wait for the stylesheet to paint its loader (src/build/asyncCss.ts); the app does, so it is never
   seen unstyled. */
/* A page that has moved into the app opens there instead (consoleMap.ts). Anything else, or no answer, opens here. */
void Promise.all([stylesReady(), movedTo(window.location.hash)]).then(([, to]) => {
  if (to) {
    window.location.replace(to);
    return;
  }
  createRoot(root).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  );
});

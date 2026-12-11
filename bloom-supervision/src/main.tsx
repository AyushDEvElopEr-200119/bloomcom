import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { store } from "@/app/store";
import { signedIn, signedOut } from "@/app/authSlice";
import { Toaster } from "@/components/ui";
import App from "./App";
import "./index.css";

/* Restore the session from the httpOnly refresh cookie before the first render.
   "sv:session" only remembers that a session may exist (no token), so signed-out
   visits skip the refresh call instead of logging a 401. */
const HINT = "sv:session";
store.subscribe(() => { const signed = !!store.getState().auth.user; if (signed !== !!localStorage.getItem(HINT)) signed ? localStorage.setItem(HINT, "1") : localStorage.removeItem(HINT); });
async function restore() {
  if (!localStorage.getItem(HINT)) { store.dispatch(signedOut()); return; }
  try {
    const r = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" });
    if (r.ok) { store.dispatch(signedIn(await r.json())); return; }
  } catch { /* API offline: the login page explains */ }
  store.dispatch(signedOut());
}

restore().finally(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <Provider store={store}>
        <BrowserRouter>
          <App />
          <Toaster />
        </BrowserRouter>
      </Provider>
    </StrictMode>,
  );
});

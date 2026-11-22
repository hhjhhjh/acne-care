const SESSION_KEY = "acne-care:welcome-seen";

export function shouldShowWelcome(search, hasStarted) {
  const params = new URLSearchParams(search);
  const directLink = ["analysis", "record", "previous", "current"].some(key => params.has(key))
    || ["history", "comparison", "report"].includes(params.get("view"));
  return !hasStarted && !directLink;
}

export function createWelcome({ onStart }) {
  const screen = document.getElementById("welcome-screen");
  let hasStarted = false;
  try { hasStarted = window.sessionStorage.getItem(SESSION_KEY) === "true"; }
  catch { /* The app remains usable when browser storage is unavailable. */ }
  function remember() {
    try { window.sessionStorage.setItem(SESSION_KEY, "true"); }
    catch { /* Dismissing this screen must not depend on browser storage. */ }
  }
  if (!shouldShowWelcome(window.location.search, hasStarted)) {
    remember();
    return;
  }
  screen.hidden = false;
  document.body.classList.add("welcome-open");
  document.getElementById("welcome-title").focus({ preventScroll: true });
  document.getElementById("welcome-start").addEventListener("click", () => {
    remember();
    screen.hidden = true;
    document.body.classList.remove("welcome-open");
    onStart();
  }, { once: true });
}

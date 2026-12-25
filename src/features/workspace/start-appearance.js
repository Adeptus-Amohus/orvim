// The start and error screens appear before the encrypted workspace is open.
// The chosen light or dark look is kept beside it, like the language, so that
// a dark workspace does not begin with a bright screen.
const appearanceKey = "orvim-interface-appearance";
export function rememberAppearance(mode) {
  try {
    localStorage.setItem(appearanceKey, mode);
  } catch {
    /* Restricted storage. */
  }
}
export function startAppearance() {
  let mode;
  try {
    mode = localStorage.getItem(appearanceKey);
  } catch {
    /* Use system. */
  }
  if (mode === "light" || mode === "dark") return mode;
  return window.matchMedia("(prefers-color-scheme:dark)").matches
    ? "dark"
    : "light";
}

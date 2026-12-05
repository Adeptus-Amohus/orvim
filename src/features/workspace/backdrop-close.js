const backdropCloseNodes = new WeakSet();

// A click can be retargeted to the backdrop when text selection starts inside
// a dialog and the mouse is released outside. Close only a backdrop-origin click.
export function installBackdropClose(overlay, close, listen) {
  if (backdropCloseNodes.has(overlay)) return;
  backdropCloseNodes.add(overlay);
  let pressedBackdrop = false;
  listen(
    overlay,
    "pointerdown",
    (event) => {
      pressedBackdrop = event.target === overlay && event.isPrimary !== false;
    },
    true,
  );
  listen(overlay, "pointercancel", () => {
    pressedBackdrop = false;
  });
  listen(overlay, "click", (event) => {
    const outside = pressedBackdrop;
    pressedBackdrop = false;
    if (event.target === overlay && (outside || event.detail === 0)) close();
  });
}

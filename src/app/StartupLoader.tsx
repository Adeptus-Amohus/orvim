import { useEffect, useState } from "react";
import first from "../assets/branding/orvim-spin-first.webp";
import sheet from "../assets/branding/orvim-spin-sheet.webp";
import smallSheet from "../assets/branding/orvim-spin-sheet-small.webp";
import { interfaceLanguage } from "../features/workspace/interface-language.js";
import "../styles/startup-spin.css";

// A PC loads in a tenth of a second, so it gets a sheet that decodes faster.
const sheets = `${smallSheet} 1.5x, ${sheet} 2.57x`;
// Start loading the turn at once; the first frame is on screen meanwhile.
const frames = new Image();
frames.srcset = sheets;

export default function StartupLoader() {
  const english = interfaceLanguage() === "en";
  const [turning, setTurning] = useState(false);

  useEffect(() => {
    let frame = 0;
    // Let the first frame reach the screen before the sheet is decoded.
    const start = () => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => setTurning(true));
      });
    };
    if (frames.complete) start();
    else frames.addEventListener("load", start);
    return () => {
      frames.removeEventListener("load", start);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      className="startup startup-loading"
      role="status"
      aria-label={english ? "Loading Orvim" : "Загрузка Orvim"}
    >
      {/* A sheet of rendered frames of the 3D mark behind a one-frame window.
          The compositor shifts it, so the turn goes on while the page is busy;
          an animated picture stops there. Decoding the sheet takes a while and
          must not hold back the screen, hence the separate first frame. */}
      <div className="startup-emblem">
        {turning ? (
          <img
            className="startup-turn"
            srcSet={sheets}
            width="1008"
            height="896"
            alt=""
            decoding="sync"
          />
        ) : (
          <img src={first} width="112" height="112" alt="" decoding="sync" />
        )}
      </div>
      <div className="startup-progress" aria-hidden="true">
        <span />
      </div>
    </div>
  );
}

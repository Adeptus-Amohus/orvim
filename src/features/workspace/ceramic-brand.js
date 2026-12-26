// Shared ceramic B geometry for the desktop sidebar, mobile header and SVG exports.
// Gradients describe glaze; no raster textures, filters or vertex knobs.
const palettes = {
  sun: {
    light: [
      "#fff0c7",
      "#ecd18b",
      "#fff2ca",
      "#c9a754",
      "#af8d46",
      "#ae985a",
      "#342d1d",
      "#fff9e8",
    ],
    dark: [
      "#fff0c7",
      "#ebd197",
      "#fff4d6",
      "#cbaa63",
      "#b59c6b",
      "#ae9760",
      "#27231d",
      "#fffbea",
    ],
  },
  pine: {
    light: [
      "#e1f0d5",
      "#a9d1bb",
      "#def1dc",
      "#669988",
      "#5f8e7c",
      "#72a18e",
      "#19322a",
      "#f3fff1",
    ],
    dark: [
      "#e4f4e1",
      "#aed9c1",
      "#def4e3",
      "#75aa96",
      "#6d9d8b",
      "#79ae96",
      "#172e25",
      "#f5fff6",
    ],
  },
  scarlet: {
    light: [
      "#fbd9d2",
      "#e6aca9",
      "#fce2d8",
      "#c87475",
      "#b26569",
      "#b97976",
      "#431e23",
      "#fff3ee",
    ],
    dark: [
      "#ffded8",
      "#eab2ae",
      "#ffe5de",
      "#cc8080",
      "#ba7275",
      "#c48580",
      "#3e1d22",
      "#fff6f2",
    ],
  },
  winter: {
    light: [
      "#dff0f8",
      "#acd2e3",
      "#e4f4fb",
      "#6ca0ba",
      "#5b8aa3",
      "#6b9fb5",
      "#17323f",
      "#f4fdff",
    ],
    dark: [
      "#e1f3fc",
      "#b0d8eb",
      "#e7f8ff",
      "#79acc6",
      "#699cb5",
      "#76abc2",
      "#152f3c",
      "#f7feff",
    ],
  },
};
const names = [
  "top",
  "front",
  "left",
  "right",
  "bottom",
  "rim",
  "hole",
  "glaze",
];

function blend(a, b, fraction) {
  return (
    "#" +
    [1, 3, 5]
      .map((offset) =>
        Math.round(
          parseInt(a.slice(offset, offset + 2), 16) * (1 - fraction) +
            parseInt(b.slice(offset, offset + 2), 16) * fraction,
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

export function ceramicColors(
  palette = "sun",
  appearance = "light",
  customColor = "#d99c00",
) {
  const dark = appearance === "dark";
  const values =
    palette === "custom" && /^#[a-f0-9]{6}$/i.test(customColor)
      ? [
          blend(customColor, "#fff7ed", 0.8),
          blend(customColor, "#f2e7d7", 0.6),
          blend(customColor, "#fff9ef", 0.83),
          blend(customColor, "#baa99a", 0.36),
          blend(customColor, "#776759", 0.42),
          blend(customColor, "#8d7a68", 0.48),
          blend(customColor, dark ? "#181c21" : "#20242b", 0.84),
          blend(customColor, "#ffffff", 0.95),
        ]
      : (palettes[palette] || palettes.sun)[dark ? "dark" : "light"];
  return Object.fromEntries(names.map((name, index) => [name, values[index]]));
}

export function ceramicMarkup(colors, prefix = "ceramic") {
  // Regular dodecahedron at the angle of the app icon. The points are calculated, not drawn: see src/assets/branding/README.md.
  // Namespace IDs because desktop and mobile SVGs share a document.
  const id = prefix.replace(/[^a-z0-9_-]/gi, "");
  const fill = (name) => `url(#${id}-${name})`;
  const gradient = (name, from, to, x1 = 0, y1 = 0, x2 = 1, y2 = 1) =>
    `<linearGradient id="${id}-${name}" x1="${x1 * 100}%" y1="${y1 * 100}%" x2="${x2 * 100}%" y2="${y2 * 100}%"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
  const envelope =
    "M24.3 157.8Q20.1 152.2 21.6 145.3L34.8 84.6Q36.2 77.8 40.9 72.6L72.5 37.7Q77.2 32.5 84 31L145.1 18Q152 16.5 158 20.1L205 48.6Q210.9 52.3 214.7 58.1L244.1 103.7Q247.9 109.6 246.6 116.5L235.7 178.2Q234.5 185.1 229.4 189.9L195 222Q189.9 226.8 183.1 228.5L123.2 243.8Q116.4 245.5 110.7 241.5L66 210.5Q60.3 206.5 56.1 200.9Z";
  return `<defs>
    <clipPath id="${id}-body"><path d="${envelope}"/></clipPath>
    <clipPath id="${id}-hole-lowLeft"><ellipse cx="72" cy="195.3" rx="26.5" ry="6.2" transform="rotate(44 72 195.3)"/></clipPath>
    <clipPath id="${id}-hole-lowRight"><ellipse cx="168.4" cy="210.2" rx="26.6" ry="9.2" transform="rotate(-23.3 168.4 210.2)"/></clipPath>
    <clipPath id="${id}-hole-left"><ellipse cx="54.3" cy="99.5" rx="26.6" ry="9.6" transform="rotate(-68.6 54.3 99.5)"/></clipPath>
    <clipPath id="${id}-hole-right"><ellipse cx="211.1" cy="123.2" rx="26.8" ry="14.6" transform="rotate(84.4 211.1 123.2)"/></clipPath>
    <clipPath id="${id}-hole-top"><ellipse cx="140.1" cy="54.3" rx="26.8" ry="14.8" transform="rotate(4.4 140.1 54.3)"/></clipPath>
    <clipPath id="${id}-hole-front"><ellipse cx="122.3" cy="144.2" rx="27.3" ry="26.7" transform="rotate(41.6 122.3 144.2)"/></clipPath>
    ${gradient("top", blend(colors.top, colors.glaze, 0.14), colors.top)}
    ${gradient("front", blend(colors.front, colors.glaze, 0.1), colors.front)}
    ${gradient("left", colors.left, blend(colors.left, colors.front, 0.16))}
    ${gradient("right", colors.right, blend(colors.right, colors.front, 0.12))}
    ${gradient("lowLeft", blend(colors.bottom, colors.front, 0.3), blend(colors.bottom, colors.front, 0.12))}
    ${gradient("lowRight", colors.bottom, blend(colors.bottom, colors.hole, 0.16))}
    ${gradient("wall", colors.rim, blend(colors.rim, colors.front, 0.35), 0, 0, 0, 1)}
    ${gradient("inside", colors.hole, blend(colors.hole, colors.rim, 0.12), 0, 0, 0, 1)}
  </defs>
  <g clip-path="url(#${id}-body)">
    <path d="M22.3 151.7L38.1 78.7L78.2 34.3L151.6 18.6L209.5 53.7L245.8 110L232.7 184.1L188.9 224.9L116.8 243.3L61.7 205.1Z" fill="${colors.bottom}"/>
    <path d="M112.7 215.5L51.2 155.9L20.1 152.2L60.3 206.5L116.4 245.5Z" fill="${fill("lowLeft")}"/>
    <path d="M116.4 245.5L189.9 226.8L234.5 185.1L187.9 176.9L112.7 215.5Z" fill="${fill("lowRight")}"/>
    <path d="M51.2 155.9L87.7 79.7L77.2 32.5L36.2 77.8L20.1 152.2Z" fill="${fill("left")}"/>
    <path d="M172.7 92.5L187.9 176.9L234.5 185.1L247.9 109.6L210.9 52.3Z" fill="${fill("right")}"/>
    <path d="M112.7 215.5L187.9 176.9L172.7 92.5L87.7 79.7L51.2 155.9Z" fill="${fill("front")}"/>
    <path d="M210.9 52.3L152 16.5L77.2 32.5L87.7 79.7L172.7 92.5Z" fill="${fill("top")}"/>
    <g fill="none" stroke="${colors.glaze}" stroke-linecap="round" stroke-linejoin="round">
      <path d="M77.2 32.5L87.7 79.7L172.7 92.5L210.9 52.3" stroke-width="2.4"/>
      <path d="M87.7 79.7L51.2 155.9L112.7 215.5L187.9 176.9L172.7 92.5" stroke-width="1.6" opacity=".7"/>
      <path d="M20.1 152.2L51.2 155.9M112.7 215.5L116.4 245.5M187.9 176.9L234.5 185.1" stroke-width="1.2" opacity=".4"/>
    </g>
    <ellipse cx="72" cy="195.3" rx="26.5" ry="6.2" transform="rotate(44 72 195.3)" fill="${fill("wall")}"/>
    <g clip-path="url(#${id}-hole-lowLeft)"><ellipse cx="75.2" cy="192" rx="26.5" ry="6.3" transform="rotate(44 75.2 192)" fill="${fill("inside")}"/></g>
    <path d="M87.7 213.9A26.5 6.2 44 0 1 52.9 180.3" fill="none" stroke="${colors.glaze}" stroke-width="1" stroke-linecap="round" opacity=".5"/>
    <ellipse cx="168.4" cy="210.2" rx="26.6" ry="9.2" transform="rotate(-23.3 168.4 210.2)" fill="${fill("wall")}"/>
    <g clip-path="url(#${id}-hole-lowRight)"><ellipse cx="166.7" cy="206.2" rx="26.6" ry="9.2" transform="rotate(-23.3 166.7 206.2)" fill="${fill("inside")}"/></g>
    <path d="M192.2 204A26.6 9.2 -23.3 0 1 147.6 223.2" fill="none" stroke="${colors.glaze}" stroke-width="1" stroke-linecap="round" opacity=".5"/>
    <ellipse cx="54.3" cy="99.5" rx="26.6" ry="9.6" transform="rotate(-68.6 54.3 99.5)" fill="${fill("wall")}"/>
    <g clip-path="url(#${id}-hole-left)"><ellipse cx="64" cy="103.3" rx="26.6" ry="9.7" transform="rotate(-68.6 64 103.3)" fill="${fill("inside")}"/></g>
    <path d="M41.7 120.7A26.6 9.6 -68.6 0 1 59.5 75.5" fill="none" stroke="${colors.glaze}" stroke-width="1.6" stroke-linecap="round"/>
    <ellipse cx="211.1" cy="123.2" rx="26.8" ry="14.6" transform="rotate(84.4 211.1 123.2)" fill="${fill("wall")}"/>
    <g clip-path="url(#${id}-hole-right)"><ellipse cx="201.7" cy="124.2" rx="26.7" ry="14.6" transform="rotate(84.4 201.7 124.2)" fill="${fill("inside")}"/></g>
    <path d="M214.6 98.3A26.8 14.6 84.4 0 1 219.5 147" fill="none" stroke="${colors.glaze}" stroke-width="1.6" stroke-linecap="round"/>
    <ellipse cx="140.1" cy="54.3" rx="26.8" ry="14.8" transform="rotate(4.4 140.1 54.3)" fill="${fill("wall")}"/>
    <g clip-path="url(#${id}-hole-top)"><ellipse cx="139.4" cy="63.7" rx="26.7" ry="14.9" transform="rotate(4.4 139.4 63.7)" fill="${fill("inside")}"/></g>
    <path d="M116.2 46.4A26.8 14.8 4.4 0 1 165 50.2" fill="none" stroke="${colors.glaze}" stroke-width="1.6" stroke-linecap="round"/>
    <ellipse cx="122.3" cy="144.2" rx="27.3" ry="26.7" transform="rotate(41.6 122.3 144.2)" fill="${fill("wall")}"/>
    <g clip-path="url(#${id}-hole-front)"><ellipse cx="123.8" cy="142.5" rx="27.1" ry="26.6" transform="rotate(41.6 123.8 142.5)" fill="${fill("inside")}"/></g>
    <path d="M133.8 168.9A27.3 26.7 41.6 0 1 96.5 135.9" fill="none" stroke="${colors.glaze}" stroke-width="1.6" stroke-linecap="round"/>
  </g>`;
}

export function ceramicSvg(palette = "sun", appearance = "light", customColor) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 272 272" fill="none"><g transform="translate(2 5)">${ceramicMarkup(ceramicColors(palette, appearance, customColor))}</g></svg>`;
}

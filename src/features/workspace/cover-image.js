/** The one place that turns a picture into a cover: right way up, sharp in a
    card and in the opened record, and light, because covers travel with every
    backup and every sync. */
const LONG_SIDE = 1024, // enough for the opened record
  SHORT_SIDE = 512, // a card crops to 3:4, so a strip must keep its short side
  LONGEST_SIDE = 3072,
  MOST_PIXELS = 250_000_000, // unpacked, more could take the whole app down
  HEAVIEST = 1_600_000; // characters of the stored text, about 1.2 MB
export const MAX_COVER_FILE = 40 * 1024 * 1024;
export const COVER_TOO_BIG = "Картинка больше 40 МБ. Выберите файл поменьше.",
  COVER_UNREADABLE =
    "Эту картинку открыть не получилось. Подойдут JPEG, PNG, WebP, AVIF, GIF и BMP.";

/** Size of the stored cover. Only drawings (SVG) may grow: they stay sharp. */
export function coverSize(width, height, drawing = false) {
  const long = Math.max(width, height),
    short = Math.min(width, height),
    scale = Math.min(
      Math.max(LONG_SIDE / long, SHORT_SIDE / short),
      LONGEST_SIDE / long,
      drawing ? Infinity : 1,
    );
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function openPicture(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(Error(COVER_UNREADABLE));
    image.src = source;
  });
}

/** `source` is a data URL of anything the system can show. The result is always
    JPEG or PNG: older versions and backups know no other kind. */
export async function makeCover(source) {
  const image = await openPicture(source),
    canvas = document.createElement("canvas"),
    context = canvas.getContext("2d", { willReadFrequently: true });
  if (image.naturalWidth * image.naturalHeight > MOST_PIXELS)
    throw Error(COVER_UNREADABLE);
  // Told by the content, not by the name. A JPEG is never see-through: a gap
  // in it is the missing end of a half-downloaded file.
  const photo = source.slice(source.indexOf(",") + 1).startsWith("/9j/");
  let { width, height } = coverSize(
    image.naturalWidth || LONG_SIDE,
    image.naturalHeight || LONG_SIDE,
    source.startsWith("data:image/svg"),
  );
  for (;;) {
    canvas.width = width;
    canvas.height = height;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;
    let faintest = 255,
      solidest = 0;
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] < faintest) faintest = pixels[index];
      if (pixels[index] > solidest) solidest = pixels[index];
    }
    // A damaged file can pass as a picture and then draw nothing at all.
    if (!solidest) throw Error(COVER_UNREADABLE);
    // PNG only for pictures one can see through: a photo in it is ten times heavier.
    const cover =
      photo || faintest === 255
        ? canvas.toDataURL("image/jpeg", 0.88)
        : canvas.toDataURL("image/png");
    if (cover.length <= HEAVIEST || Math.max(width, height) <= 256)
      return cover;
    width = Math.max(1, Math.round(width * 0.8));
    height = Math.max(1, Math.round(height * 0.8));
  }
}

/** Reads a chosen file. Throws an error with a text for the person. */
export async function readCover(file) {
  if (file.size > MAX_COVER_FILE) throw Error(COVER_TOO_BIG);
  // The browser knows photos by their contents, whatever the type says. Only a
  // drawing has to be named, and the installed app gets no types from the system.
  if (/<svg[\s>]/i.test(await file.slice(0, 8192).text()))
    file = file.slice(0, file.size, "image/svg+xml");
  const source = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error(COVER_UNREADABLE));
    reader.readAsDataURL(file);
  });
  return makeCover(source);
}

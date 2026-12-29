import { invoke, isTauri } from "@tauri-apps/api/core";
import { basename } from "@tauri-apps/api/path";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  open as openHandle,
  readFile,
  writeTextFile,
  writeFile,
} from "@tauri-apps/plugin-fs";
import type { WorkspaceDocument, WorkspaceSnapshot } from "./runtime";
import { createPersistence as queuePersistence } from "./persistence";
import { reminderPlan } from "./reminders";
import { errorText, interfaceLanguage, systemLanguage } from "./ui-language.js";
import { widgetSnapshot } from "./widget-model.js";
import { fileAllowed, PROGRAM_FILE } from "./attachments.js";

const collections = [
  "tasks",
  "events",
  "checkins",
  "projects",
  "sleepLogs",
  "foodLogs",
  "workouts",
  "recoveryLogs",
  "waterLogs",
  "trainingGoals",
  "archiveItems",
  "savedMeals",
  "taskTemplates",
  "thoughts",
  "financeLogs",
  "exercises",
  "stepLogs",
  "weightLogs",
  "illnessLogs",
  "nutrientLogs",
];
const day = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
export function emptyDocument(): WorkspaceDocument {
  return {
    revision: 0,
    covers: [],
    data: {
      ...Object.fromEntries(collections.map((name) => [name, []])),
      version: 32,
      nextId: 1,
      waterTarget: 2000,
      foodTarget: 0,
      archiveCategories: ["Фильмы", "Книги", "Аниме"],
      selectedDate: day(),
      selectedLifeDay: day(),
      selectedArchiveCategory: "Фильмы",
      range: "six",
      palette: "sun",
      appearance: "system",
      activePage: "home",
      lifeTab: "mood",
      lifeDetailOpen: false,
      customColor: "#8c6ad8",
      languageMode: "system",
      fontMode: "system",
    },
  };
}
// Browser development uses IndexedDB. Installed Windows/Android builds always use SQLite.
let previewDatabase: Promise<IDBDatabase> | undefined;
async function browserDatabase(): Promise<IDBDatabase> {
  previewDatabase ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("life-os-preview", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("documents");
    request.onerror = () => {
      previewDatabase = undefined;
      reject(request.error);
    };
    request.onsuccess = () => resolve(request.result);
  });
  return previewDatabase;
}
async function browserRead(): Promise<WorkspaceDocument> {
  const db = await browserDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("documents");
    const request = tx.objectStore("documents").get("workspace");
    request.onsuccess = () =>
      resolve((request.result as WorkspaceDocument) ?? emptyDocument());
    request.onerror = () => reject(request.error);
  });
}
async function browserWrite(document: WorkspaceDocument): Promise<number> {
  const db = await browserDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("documents", "readwrite");
    const store = tx.objectStore("documents");
    const read = store.get("workspace");
    let conflict = false;
    read.onsuccess = () => {
      const old = read.result as WorkspaceDocument | undefined;
      if ((old?.revision ?? 0) !== document.revision) {
        conflict = true;
        tx.abort();
        return;
      }
      store.put({ ...document, revision: document.revision + 1 }, "workspace");
    };
    tx.oncomplete = () => {
      resolve(document.revision + 1);
    };
    tx.onabort = () => {
      reject(
        new Error(
          conflict
            ? "Данные изменены в другом окне. Перезапустите приложение."
            : "Не удалось сохранить данные.",
        ),
      );
    };
    tx.onerror = () => reject(tx.error);
  });
}
export async function loadDocument(): Promise<WorkspaceDocument> {
  return isTauri()
    ? invoke<WorkspaceDocument>("load_workspace")
    : browserRead();
}
export function createPersistence(
  document: WorkspaceDocument,
  status: (error: string | null) => void,
) {
  let reminderSignature = "";
  let reminderQueue: Promise<void> = Promise.resolve();
  let widgetSignature = "";
  let widgetQueue: Promise<void> = Promise.resolve();
  function syncWidgets(snapshot: WorkspaceSnapshot): Promise<void> {
    if (!isTauri() || !/Android/i.test(navigator.userAgent))
      return Promise.resolve();
    const projection = widgetSnapshot(snapshot, Date.now(), systemLanguage());
    const signature = JSON.stringify({ ...projection, updatedAt: 0 });
    widgetQueue = widgetQueue
      .catch(() => {})
      .then(async () => {
        if (signature === widgetSignature) return;
        await invoke("platform_action", {
          operation: "widgetUpdate",
          args: projection,
        });
        widgetSignature = signature;
      });
    return widgetQueue;
  }
  function syncReminders(snapshot: WorkspaceSnapshot): Promise<void> {
    if (!isTauri()) return Promise.resolve();
    const plan = reminderPlan(snapshot);
    const nextSignature = JSON.stringify(plan);
    reminderQueue = reminderQueue
      .catch(() => {})
      .then(async () => {
        if (nextSignature === reminderSignature) return;
        try {
          const result = await invoke<{ message: string }>("sync_reminders", {
            plan,
          });
          reminderSignature = nextSignature;
          window.dispatchEvent(
            new CustomEvent("life-os:reminder-status", { detail: result }),
          );
        } catch (error) {
          window.dispatchEvent(
            new CustomEvent("life-os:reminder-status", {
              detail: { message: errorText(error), error: true },
            }),
          );
        }
      });
    return reminderQueue;
  }
  const persistence = queuePersistence(
    document,
    async (document, coversChanged) => {
      if (!isTauri()) return browserWrite(document);
      const revision = await invoke<number>("save_workspace", {
        document: coversChanged ? document : { ...document, covers: [] },
        coversUnchanged: !coversChanged,
      });
      window.dispatchEvent(new CustomEvent("life-os:workspace-saved"));
      await syncReminders(document);
      // A launcher failure must never turn a successful database write into a retry.
      await syncWidgets(document).catch(() => {});
      return revision;
    },
    status,
  );
  return { ...persistence, syncReminders, syncWidgets };
}
let appearanceUpdate = Promise.resolve();
/** One after another: the look chosen last has to be the one that stays. */
function updateAppearance(operation: string, args: Record<string, string>) {
  appearanceUpdate = appearanceUpdate
    .then(async () => {
      await invoke("platform_action", { operation, args });
    })
    .catch(() => {});
}
export const nativeServices = {
  cancelRequest: async (requestId: string) => {
    if (isTauri()) await invoke("cancel_connection_request", { requestId });
  },
  updates: async (operation: string, version?: string) => {
    if (!isTauri())
      throw Error("Обновления доступны в установленном приложении.");
    return invoke<any>("update_action", { operation, version });
  },
  validateActions: async (changes: unknown[]) =>
    invoke<any>("validate_assistant_actions", { changes }),
  backups: async (
    operation: string,
    name?: string,
    password?: string,
    content?: string,
  ) => {
    if (!isTauri())
      throw Error("Автоматические копии доступны в установленном приложении.");
    return invoke<any>("backup_action", { operation, name, password, content });
  },
  localSync: isTauri(),
  lan: async (
    operation: string,
    args: Record<string, unknown> = {},
    document?: WorkspaceDocument,
  ) => {
    if (!isTauri())
      throw Error(
        "Синхронизация доступна в установленном приложении Windows / Android.",
      );
    return invoke<any>("lan_sync", { operation, args, document });
  },
  mobile: /Android/i.test(navigator.userAgent),
  setAndroidAppearance(mode: string) {
    if (isTauri() && /Android/i.test(navigator.userAgent))
      updateAppearance("setAndroidAppearance", { mode });
  },
  /** Windows paints the window before the page is loaded, see appearance.rs. */
  setWindowAppearance(rendered: string) {
    if (isTauri() && /Windows/i.test(navigator.userAgent))
      updateAppearance("windowAppearance", { rendered });
  },
  desktopTray: isTauri() && /Windows/i.test(navigator.userAgent),
  credential: async (
    operation: string,
    provider: string,
    value?: string,
    source?: string,
  ) => {
    if (!isTauri())
      throw Error("API-подключения доступны в установленном приложении.");
    return invoke<{ configured: boolean }>("connection_credential", {
      operation,
      provider,
      value,
      source,
    });
  },
  request: async (args: Record<string, unknown>) => {
    if (!isTauri())
      throw Error("API-подключения доступны в установленном приложении.");
    return invoke<any>("connection_request", { args });
  },
  platform: async (operation: string, args: Record<string, unknown>) => {
    if (!isTauri())
      throw Error("Эта функция доступна в установленном приложении.");
    return invoke<any>("platform_action", { operation, args });
  },
  googleLogin: (clientId: string, clientSecret: string) =>
    invoke("google_login", { clientId, clientSecret }),
};
/** What the system file window offers. It must not hide a file the app can read:
    the contents are checked after the choice, with a text for the person.
    `android` lists the types that phones give to such files besides their own:
    a messenger or a cloud often names none, and Android greys the file out. */
const fileKinds = {
  image: {
    ru: "Картинки",
    en: "Pictures",
    extensions: "jpg jpeg jfif png webp avif gif bmp svg ico",
    android: "",
    megabytes: 0, // readCover knows the limit and explains it
  },
  font: {
    ru: "Шрифты",
    en: "Fonts",
    extensions: "ttf otf woff woff2",
    android: "application/octet-stream",
    megabytes: 5,
  },
  backup: {
    ru: "Копия Orvim",
    en: "Orvim backup",
    extensions: "json",
    android: "text/plain application/octet-stream",
    megabytes: 160,
  },
};
export type FileKind = keyof typeof fileKinds;
/** Android gets the bytes as text, several times their size: a copy with
    pictures in one piece takes all the memory and leaves an empty file. */
async function writeInParts(path: string, bytes: Uint8Array): Promise<void> {
  const file = await openHandle(path, {
    // Opened for reading too, a file in a cloud folder may be refused.
    read: false,
    write: true,
    create: true,
    truncate: true,
  });
  try {
    for (let at = 0; at < bytes.length;) {
      const written = await file.write(bytes.subarray(at, at + 256 * 1024));
      if (!written) throw new Error("Не удалось записать файл.");
      at += written;
    }
  } finally {
    await file.close();
  }
}
const onAndroid = () => /Android/i.test(navigator.userAgent);
/** The size is known before the file is read into the memory. */
async function fileSize(path: string): Promise<number> {
  const file = await openHandle(path, { read: true });
  try {
    return (await file.stat()).size;
  } finally {
    await file.close();
  }
}
const nameOf = async (path: string) =>
  (await basename(path).catch(() => "")) || path.split(/[\\/]/).pop() || "";
export async function openFile(kind: FileKind): Promise<File | null> {
  const wanted = fileKinds[kind],
    extensions = wanted.extensions.split(" ");
  if (isTauri()) {
    if (/Android/i.test(navigator.userAgent))
      extensions.push(...wanted.android.split(" ").filter(Boolean));
    const path = await open({
      multiple: false,
      directory: false,
      // Phones: every picture. Windows goes by the names of the files.
      pickerMode: kind === "image" ? "image" : "document",
      filters: [{ name: wanted[interfaceLanguage()], extensions }],
    });
    if (!path || Array.isArray(path)) return null;
    // On Android the path is an address inside the system: only the system
    // knows the name of the file behind it.
    const name = await nameOf(path);
    if (kind === "backup") {
      // A copy with files may take gigabytes: only its records come here.
      const copy = await invoke<{ content: string | null }>("file_action", {
        operation: "openCopy",
        args: { path },
      });
      if (copy.content) return new File([copy.content], name || kind);
    }
    const limit = wanted.megabytes ? wanted.megabytes * 1024 * 1024 : Infinity;
    if (limit < Infinity && (await fileSize(path).catch(() => 0)) > limit)
      throw new Error("Файл слишком большой.");
    const bytes = await readFile(path);
    if (bytes.length > limit) throw new Error("Файл слишком большой.");
    return new File([bytes], name || kind);
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept =
      kind === "image"
        ? "image/*"
        : extensions.map((extension) => "." + extension).join();
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener("cancel", () => resolve(null), { once: true });
    input.click();
  });
}
export type AttachedFile = {
  name: string;
  size: number;
  hash?: string;
  data?: string;
  /** Was not on this device before. */
  fresh?: boolean;
  error?: string;
};
const dataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("Не удалось прочитать файл."));
    reader.readAsDataURL(file);
  });
/** A file that came without the system window: dropped, pasted or shared. */
export type GivenFile = string | File;
/** Any files, of any size: the installed app reads them outside the page. */
export async function attachFiles(
  picked?: (count: number) => void,
  given?: GivenFile[],
): Promise<AttachedFile[]> {
  const result: AttachedFile[] = [];
  if (isTauri()) {
    const chosen =
        given ??
        (await open({
          multiple: true,
          directory: false,
          pickerMode: "document",
        })),
      paths = Array.isArray(chosen) ? chosen : chosen ? [chosen] : [];
    if (paths.length) picked?.(paths.length);
    for (const path of paths) {
      const name =
        (typeof path === "string" ? await nameOf(path) : path.name) || "file";
      try {
        if (!fileAllowed(name)) throw Error(PROGRAM_FILE);
        type Added = { hash: string; size: number; new: boolean };
        const added =
          typeof path === "string"
            ? await invoke<Added>("file_action", {
                operation: "add",
                args: { path },
              })
            : // A pasted picture has no place on the disk, only its bytes.
              await invoke<Added>(
                "file_put",
                new Uint8Array(await path.arrayBuffer()),
              );
        result.push({
          name,
          size: added.size,
          hash: added.hash,
          fresh: added.new,
        });
      } catch (error) {
        result.push({ name, size: 0, error: errorText(error) });
      }
    }
    return result;
  }
  const files = given
    ? given.filter((file) => file instanceof File)
    : await new Promise<File[]>((resolve) => {
        const input = document.createElement("input");
        input.type = "file";
        input.multiple = true;
        input.onchange = () => resolve([...(input.files || [])]);
        input.addEventListener("cancel", () => resolve([]), { once: true });
        input.click();
      });
  if (files.length) picked?.(files.length);
  for (const file of files)
    try {
      if (!fileAllowed(file.name)) throw Error(PROGRAM_FILE);
      if (!file.size) throw Error("Файл пустой.");
      result.push({
        name: file.name,
        size: file.size,
        data: await dataUrl(file),
      });
    } catch (error) {
      result.push({ name: file.name, size: 0, error: errorText(error) });
    }
  return result;
}
/** Files dropped on the window, pasted or shared by another app are announced
    to the page as "orvim:files": the open window decides where they belong. */
export function watchGivenFiles(): () => void {
  let stopped = false,
    unlisten: (() => void) | undefined;
  const give = (files: GivenFile[], text = "") => {
      if (!stopped && (files.length || text))
        window.dispatchEvent(
          new CustomEvent("orvim:files", { detail: { files, text } }),
        );
    },
    over = (shown: boolean) =>
      document.documentElement.classList.toggle("orvim-files-over", shown),
    withFiles = (event: DragEvent) =>
      Boolean(event.dataTransfer?.types.includes("Files")),
    dragged = (event: DragEvent) => {
      if (!withFiles(event)) return;
      event.preventDefault();
      over(true);
    },
    left = (event: DragEvent) => {
      if (!event.relatedTarget) over(false);
    },
    dropped = (event: DragEvent) => {
      if (!withFiles(event)) return;
      event.preventDefault();
      over(false);
      give([...(event.dataTransfer?.files || [])]);
    },
    pasted = (event: ClipboardEvent) => {
      const clipboard = event.clipboardData;
      // Word and Excel put a picture next to the copied text: the text wins.
      if (
        !clipboard?.files.length ||
        clipboard.getData("text/plain") ||
        !document.querySelector(
          "#ai-dialog:not([hidden]), #archive-item-dialog:not([hidden])",
        )
      )
        return;
      event.preventDefault();
      const now = new Date(),
        two = (value: number) => String(value).padStart(2, "0"),
        stamp = `${day()} ${two(now.getHours())}.${two(now.getMinutes())}.${two(now.getSeconds())}`;
      give(
        [...clipboard.files].map((file) =>
          // Every screenshot arrives under the same name.
          /^image\.\w+$/.test(file.name)
            ? new File(
                [file],
                (interfaceLanguage() === "en" ? "Picture " : "Снимок ") +
                  stamp +
                  file.name.slice(5),
                { type: file.type },
              )
            : file,
        ),
      );
    },
    shared = async () => {
      const answer = await nativeServices
        .platform("sharedFiles", {})
        .catch(() => null);
      give(answer?.files || [], answer?.text || "");
    };
  window.addEventListener("dragover", dragged);
  window.addEventListener("dragleave", left);
  window.addEventListener("drop", dropped);
  window.addEventListener("paste", pasted);
  if (isTauri() && onAndroid()) {
    window.addEventListener("life-os:resume", shared);
    void shared();
  } else if (isTauri())
    void getCurrentWebview()
      .onDragDropEvent(({ payload }) => {
        if (payload.type === "enter") over(payload.paths.length > 0);
        else if (payload.type !== "over") over(false);
        if (payload.type === "drop") give(payload.paths);
      })
      .then((stop) => (stopped ? stop() : (unlisten = stop)));
  return () => {
    stopped = true;
    over(false);
    unlisten?.();
    window.removeEventListener("dragover", dragged);
    window.removeEventListener("dragleave", left);
    window.removeEventListener("drop", dropped);
    window.removeEventListener("paste", pasted);
    window.removeEventListener("life-os:resume", shared);
  };
}
const decoded = (data: string) =>
  Uint8Array.from(atob(data.slice(data.indexOf(",") + 1)), (char) =>
    char.charCodeAt(0),
  );
export async function readAttached(file: AttachedFile): Promise<Uint8Array> {
  return file.hash
    ? new Uint8Array(
        await invoke<ArrayBuffer>("file_read", { hash: file.hash }),
      )
    : decoded(file.data || "");
}
/** A file added to a message and not kept in any record. */
export async function discardAttached(file: AttachedFile): Promise<void> {
  if (file.hash && file.fresh && isTauri())
    await invoke("file_action", {
      operation: "discard",
      args: { hash: file.hash },
    });
}
export async function saveAttachment(
  name: string,
  data?: string,
  hash?: string,
): Promise<boolean> {
  const match = /^data:([\w.+/-]*);base64,/.exec(data || "");
  if ((!match && !hash) || !fileAllowed(name))
    throw Error("Некорректный файл.");
  const extension = /\.(\w{1,12})$/.exec(name)?.[1]?.toLowerCase();
  if (isTauri()) {
    const path = await save({
      defaultPath: name.replace(/[\\/:*?"<>|]/g, "_"),
      filters: extension
        ? [{ name: extension.toUpperCase(), extensions: [extension] }]
        : [],
    });
    if (!path) return false;
    if (hash) {
      await invoke("file_action", { operation: "save", args: { hash, path } });
      return true;
    }
    const bytes = decoded(data!);
    if (onAndroid()) await writeInParts(path, bytes);
    else await writeFile(path, bytes);
    return true;
  }
  const url = URL.createObjectURL(
    new Blob([decoded(data || "")], {
      type: match?.[1] || "application/octet-stream",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return true;
}
export async function openExternal(url: string): Promise<void> {
  const parsed = new URL(url);
  if (
    !["https:", "http:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password
  )
    throw Error("Некорректная ссылка.");
  if (isTauri())
    await invoke("platform_action", {
      operation: "openUrl",
      args: { url: parsed.href },
    });
  else window.open(parsed.href, "_blank", "noopener,noreferrer");
}
export async function saveFile(
  name: string,
  type: string,
  content: string,
  /** Files go into the copy after its records, written outside the page. */
  token?: string | null,
): Promise<boolean> {
  if (isTauri()) {
    const path = await save({
      defaultPath: name,
      filters: [
        {
          name: type.includes("json") ? "JSON" : "CSV",
          extensions: [type.includes("json") ? "json" : "csv"],
        },
      ],
    });
    if (!path) return false;
    if (token)
      await invoke("file_action", {
        operation: "writeCopy",
        args: { path, token },
      });
    else if (onAndroid())
      await writeInParts(path, new TextEncoder().encode(content));
    else await writeTextFile(path, content);
    return true;
  }
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

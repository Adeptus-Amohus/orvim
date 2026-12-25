import { errorText } from "./ui-language.js";
import type { WorkspaceDocument, WorkspaceSnapshot } from "./runtime";

type Covers = WorkspaceSnapshot["covers"];
/** The records as text and the pictures as they are. */
interface Known {
  data: string;
  covers: Covers;
}

/** Pictures weigh more than all records together. The runtime hands over the
    same strings every time, so this costs one look per picture. */
const sameCovers = (left: Covers, right: Covers) =>
  left.length === right.length &&
  left.every(([id, source], index) => {
    const other = right[index];
    return other !== undefined && id === other[0] && source === other[1];
  });

/** Serial writes keep snapshots and revisions in order, including during app close.
    `coversChanged` tells the writer whether the stored revision already holds
    these pictures, so that a ticked task does not carry a whole gallery along. */
export function createPersistence(
  document: WorkspaceDocument,
  write: (
    document: WorkspaceDocument,
    coversChanged: boolean,
  ) => Promise<number>,
  status: (error: string | null) => void,
) {
  let revision = document.revision,
    pending: { snapshot: WorkspaceSnapshot; data: string } | null = null,
    saved: Known = {
      data: JSON.stringify(document.data),
      covers: [...document.covers],
    },
    latest: WorkspaceSnapshot | null = null,
    scheduled = false,
    running: Promise<void> | null = null;
  const isSaved = (data: string, covers: Covers) =>
    data === saved.data && sameCovers(covers, saved.covers);
  async function drain(): Promise<void> {
    // Also what was asked for while the previous write was in flight.
    for (;;) {
      take();
      if (!pending) return;
      const current = pending,
        { snapshot, data } = current;
      pending = null;
      if (isSaved(data, snapshot.covers)) {
        // The record that could not be saved was taken back.
        status(null);
        continue;
      }
      try {
        revision = await write(
          { ...snapshot, revision },
          !sameCovers(snapshot.covers, saved.covers),
        );
        saved = { data, covers: snapshot.covers };
        status(null);
      } catch (error) {
        pending ??= current;
        status(errorText(error));
        throw error;
      }
    }
  }
  async function flush(): Promise<void> {
    take();
    if (running) {
      await running;
      if (!pending) return;
    }
    if (!pending) return;
    running = drain();
    try {
      await running;
    } finally {
      running = null;
    }
  }
  function take() {
    const snapshot = latest;
    latest = null;
    if (!snapshot) return;
    const data = JSON.stringify(snapshot.data);
    // A return to the previous value while another write is in flight must
    // become a new write, otherwise the in-flight value wins after restart.
    if (!pending && !running && isSaved(data, snapshot.covers)) return;
    pending = {
      data,
      snapshot: {
        data: structuredClone(snapshot.data),
        covers: snapshot.covers.map(([id, source]) => [id, source]),
      },
    };
  }
  /** One tap asks to save several times, and turning a year of records into
      text takes longer than drawing the answer. So the latest state is taken
      once, after the screen is painted; `flush` takes it at once. */
  function persist(snapshot: WorkspaceSnapshot) {
    latest = snapshot;
    if (scheduled) return;
    scheduled = true;
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      scheduled = false;
      void flush().catch(() => {});
    };
    globalThis.requestAnimationFrame?.(() => setTimeout(start));
    // A hidden window paints nothing.
    setTimeout(start, 300);
  }
  return { persist, flush };
}

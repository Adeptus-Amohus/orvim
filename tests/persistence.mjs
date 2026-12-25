import assert from "node:assert/strict";
import { createPersistence } from "../src/features/workspace/persistence.ts";
const document = { revision: 1, data: { value: 0 }, covers: [] },
  writes = [],
  statuses = [];
let release,
  fail = false;
const store = createPersistence(
  document,
  async (document) => {
    writes.push(structuredClone(document));
    if (fail) throw Error("Disk full");
    if (release) await new Promise((resolve) => (release = resolve));
    return document.revision + 1;
  },
  (value) => statuses.push(value),
);
store.persist({ data: { value: 1 }, covers: [] });
store.persist({ data: { value: 2 }, covers: [] });
await store.flush();
assert.equal(writes.length, 1);
assert.equal(writes[0].data.value, 2);
assert.equal(writes[0].revision, 1);
store.persist({ data: { value: 2 }, covers: [] });
await store.flush();
assert.equal(writes.length, 1);
fail = true;
store.persist({ data: { value: 3 }, covers: [] });
await assert.rejects(store.flush(), /Disk full/);
assert.match(statuses.at(-1), /Disk full/);
fail = false;
store.persist({ data: { value: 4 }, covers: [] });
await store.flush();
assert.equal(writes.at(-1).data.value, 4);
assert.equal(writes.at(-1).revision, 2);
assert.equal(statuses.at(-1), null);
release = () => {};
store.persist({ data: { value: 5 }, covers: [] });
const flushing = store.flush();
store.persist({ data: { value: 6 }, covers: [[1, "cover"]] });
const finish = release;
release = null;
finish();
await flushing;
assert.equal(writes.at(-1).data.value, 6);
assert.deepEqual(writes.at(-1).covers, [[1, "cover"]]);
assert.equal(writes.at(-1).revision, 4);
const snapshot = { data: { value: 7 }, covers: [] };
store.persist(snapshot);
const writing = store.flush();
snapshot.data.value = 999;
await writing;
assert.equal(writes.at(-1).data.value, 7, "a write in flight stays as it was");
// Three requests of one tap make one write, without anybody calling flush.
const before = writes.length;
for (const value of [8, 9, 10]) store.persist({ data: { value }, covers: [] });
assert.equal(writes.length, before, "the screen is painted first");
await new Promise((resolve) => setTimeout(resolve, 400));
assert.equal(writes.length, before + 1);
assert.equal(writes.at(-1).data.value, 10);
// The value that could not be saved is taken back: the warning goes away.
fail = true;
store.persist({ data: { value: 11 }, covers: [] });
await assert.rejects(store.flush(), /Disk full/);
assert.match(statuses.at(-1), /Disk full/);
fail = false;
store.persist({ data: { value: 10 }, covers: [] });
await store.flush();
assert.equal(statuses.at(-1), null);
assert.equal(writes.at(-1).data.value, 11, "nothing new to write");
console.log(
  "Persistence queue: 18 assertions passed (coalescing, revisions, retry, concurrent save, covers, one write per tap).",
);
let finishWrite;
const revertingWrites = [];
const reverting = createPersistence(
  document,
  async (doc) => {
    revertingWrites.push(structuredClone(doc));
    if (revertingWrites.length === 1)
      await new Promise((resolve) => {
        finishWrite = resolve;
      });
    return doc.revision + 1;
  },
  () => {},
);
reverting.persist({ data: { value: 1 }, covers: [] });
const waiting = reverting.flush();
reverting.persist({ data: { value: 0 }, covers: [] });
finishWrite();
await waiting;
assert.equal(revertingWrites.length, 2);
assert.equal(revertingWrites[1].data.value, 0);
assert.equal(revertingWrites[1].revision, 2);
console.log("Persistence in-flight revert: 3 assertions passed.");
{
  // Pictures go to the disk only when one of them changed: with a hundred
  // covers every ticked task would otherwise carry tens of megabytes along.
  const calls = [],
    picture = "data:image/jpeg;base64," + "A".repeat(1000);
  let broken = false;
  const gallery = createPersistence(
    { revision: 1, data: { value: 0 }, covers: [[1, picture]] },
    async (doc, coversChanged) => {
      if (broken) throw Error("Disk full");
      calls.push([doc.data.value, doc.covers.length, coversChanged]);
      return doc.revision + 1;
    },
    () => {},
  );
  const save = async (value, covers) => {
    gallery.persist({ data: { value }, covers });
    await gallery.flush();
  };
  await save(0, [[1, picture]]);
  assert.deepEqual(calls, [], "nothing changed");
  await save(1, [[1, picture]]);
  assert.deepEqual(calls.at(-1), [1, 1, false]);
  await save(1, [
    [1, picture],
    [2, picture],
  ]);
  assert.deepEqual(calls.at(-1), [1, 2, true], "a new cover");
  await save(2, [
    [1, picture],
    [2, picture],
  ]);
  assert.deepEqual(calls.at(-1), [2, 2, false]);
  await save(2, [
    [1, picture + "B"],
    [2, picture],
  ]);
  assert.deepEqual(calls.at(-1), [2, 2, true], "a replaced cover");
  // A failed write must not count its cover as stored.
  broken = true;
  await assert.rejects(save(3, [[2, picture]]), /Disk full/);
  broken = false;
  await save(4, [[2, picture]]);
  assert.deepEqual(calls.at(-1), [4, 1, true], "a removed cover");
  const list = [[2, picture]];
  gallery.persist({ data: { value: 5 }, covers: list });
  const saving = gallery.flush();
  list.push([3, picture]);
  await saving;
  assert.deepEqual(calls.at(-1), [5, 1, false], "later edits stay out");
  console.log("Persistence covers: 8 assertions passed.");
}

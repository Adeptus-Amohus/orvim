import assert from "node:assert/strict";
import {
  workflowFor,
  workflowStatus,
  workflowPriority,
  normalizeWorkflowItem,
  priorityRank,
  validProjectWorkflow,
} from "../src/features/workspace/project-workflow.js";
const w = structuredClone(workflowFor(null));
w.statuses.push({
  id: "s-123",
  label: "Обсудить",
  color: "#123456",
  phase: "planned",
});
const x = {
  done: false,
  status: "planned",
  workflowStatus: "s-123",
  workflowPriority: "high",
  priority: "high",
};
x.done = true;
normalizeWorkflowItem(x, w);
assert.equal(x.workflowStatus, "done");
assert.equal(x.previousWorkflowStatus, "s-123");
x.done = false;
normalizeWorkflowItem(x, w);
assert.equal(x.workflowStatus, "s-123");
w.statuses = w.statuses.filter((s) => s.id !== "s-123");
x.done = true;
normalizeWorkflowItem(x, w);
x.done = false;
normalizeWorkflowItem(x, w);
assert.equal(x.workflowStatus, "planned");
const legacy = structuredClone(w);
legacy.statuses.push({
  id: "s-456",
  label: "Отменено",
  color: "#123456",
  phase: "done",
});
assert.ok(validProjectWorkflow(legacy));
assert.equal(
  workflowStatus({ done: true, workflowStatus: "s-456" }, legacy).id,
  "s-456",
);
assert.equal(legacy.statuses.length, 4);
const exported = JSON.parse(JSON.stringify({ workflow: w, item: x }));
assert.ok(validProjectWorkflow(exported.workflow));
assert.equal(workflowPriority(exported.item, exported.workflow).id, "high");
assert.equal(
  priorityRank(
    w.priorities.find((x) => x.id === "none"),
    w,
  ),
  null,
);
console.log(
  "PASS legacy multi-final read, completion roundtrip, removed previous fallback, JSON roundtrip, unassigned priority",
);

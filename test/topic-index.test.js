import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTopicIndex } from "../src/topic-index.js";

test("counts observed repositories once across daily sources and distinguishes unavailable metadata", () => {
  const snapshot = { repos: [
    { fullName: "org/Alpha" }, { fullName: "org/Beta", topics: [] },
    { fullName: "org/Unenriched" },
  ] };
  const boards = [
    { period: "daily", status: "ok", repos: [
      { fullName: "ORG/alpha", topics: ["developer-tools", "developer-tools"] },
      { fullName: "repo/gamma", topics: ["developer-tools", "terminal"] },
    ] },
    { period: "weekly", status: "ok", repos: [{ fullName: "org/weekly", topics: ["terminal"] }] },
    { period: "daily", status: "error", repos: [{ fullName: "org/error", topics: ["terminal"] }] },
  ];

  assert.deepEqual(buildTopicIndex(snapshot, boards), {
    observed: 4, known: 3, labeled: 2,
    topics: [
      { topic: "developer-tools", repos: ["org/Alpha", "repo/gamma"] },
      { topic: "terminal", repos: ["repo/gamma"] },
    ],
  });
});

test("does not classify demo data or malformed topic names or repo identifiers", () => {
  const snapshot = { sample: true, repos: [{ fullName: "demo/example", topics: ["demo"] }] };
  const board = { period: "daily", status: "ok", repos: [
    { fullName: "org/actual", topics: ["<script>", "real-topic", "../injected"] },
    { fullName: "../../etc", topics: ["invalid"] },
  ] };
  assert.deepEqual(buildTopicIndex(snapshot, [board]), {
    observed: 1, known: 1, labeled: 1,
    topics: [{ topic: "real-topic", repos: ["org/actual"] }],
  });
});

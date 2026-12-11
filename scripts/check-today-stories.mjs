import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const modules = new Map();
function load(file, mocks = {}) {
  const filename = path.resolve(file);
  if (modules.has(filename) && Object.keys(mocks).length === 0) return modules.get(filename);
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(source, { exports, Date, Intl, console, Response, Request, URL,
    require(name) { return name in mocks ? mocks[name] : load(path.resolve(path.dirname(filename), `${name}.ts`)); },
  }, { filename });
  modules.set(filename, exports);
  return exports;
}

const today = load("lib/today-stories.ts");
const now = new Date("2027-03-14T12:00:00-07:00");
const post = (id, createdAt = "2027-03-14T10:00:00-07:00", meta = {}, category = "daily-food") => ({
  id, createdAt, meta: { dailyFoodCategory: "AI Emergence", ...meta }, category,
  title: id, body: "", anonymous: false, author: "12345", dateKey: createdAt.slice(0, 10),
});

assert.equal(today.todayCategories.length, 30, "Every current-event and conspiracy category plus news is represented");
assert.equal(today.getTodayDateKey("2027-03-14T07:59:59Z"), "2027-03-13", "Today uses Pacific date, not UTC");
assert.equal(today.getTodayDateKey("2027-03-14T08:00:00Z"), "2027-03-14");
assert.equal(today.getTodayDateKey("invalid"), "");
assert.equal(new Date(today.getNextTodayMidnight(new Date("2027-03-14T01:59:00-08:00"))).toISOString(), "2027-03-15T07:00:00.000Z", "Spring DST day rolls over at correct midnight");
assert.equal(new Date(today.getNextTodayMidnight(new Date("2027-11-07T01:59:00-07:00"))).toISOString(), "2027-11-08T08:00:00.000Z", "Fall DST day rolls over at correct midnight");
assert.equal(new Date(today.getNextTodayMidnight(new Date("2026-12-31T23:59:59-08:00"))).toISOString(), "2027-01-01T08:00:00.000Z");
assert.equal(today.isTodayPost(post("offset", "2027-03-13T23:59:59-12:00"), now), true, "Timestamp offset is interpreted, not string dateKey");
assert.equal(today.isTodayPost(post("yesterday", "2027-03-13T23:59:59-07:00"), now), false);
assert.equal(today.isTodayPost(post("future", "2027-03-14T18:00:00-07:00"), now), false);
assert.equal(today.isTodayPost(post("crypti", undefined, { cryptiPost: "true" }), now), false);
assert.equal(today.isTodayPost({ ...post("private"), incognito: true }, now), false, "Code-only incognito headlines never appear on TODAY");
assert.equal(today.isTodayPost(post("library", undefined, {}, "library-submission"), now), false);
assert.equal(today.isTodayPost(post("december", "2026-12-10T10:00:00-08:00"), new Date("2026-12-10T12:00:00-08:00")), true, "December stories are current during December 2026");
assert.equal(today.isTodayPost(post("invalid", "invalid"), now), false);

const candidate = post("candidate", undefined, { postVisits: "4", shareLinkClicks: "2", commentCount: "3", ticketVotes: "1", truthVoteCount: "2" });
assert.equal(today.getTodayInteractionCount(candidate, { candidate: 5 }), 17);
assert.equal(today.getTodayInteractionCount(post("bad", undefined, { postVisits: "NaN", ticketVotes: "-50", commentCount: "Infinity" })), 0);
const runnerUp = post("runner-up", undefined, { postVisits: "15" });
const picks = today.selectTodayStories([runnerUp, candidate, post("crypti", undefined, { postVisits: "900", cryptiPost: "true" })], now, { candidate: 5 });
assert.equal(picks.find(({ category }) => category.label === "AI Emergence").post.id, "candidate", "Combined interactions beat a higher view count alone");
assert.equal(picks.filter(({ post }) => post).length, 1, "Empty categories remain empty");
assert.equal(today.selectTodayStories([post("b"), post("a")], now).find(({ post }) => post).post.id, "a", "Ties are deterministic");
const legacy = post("legacy", undefined, { theoryCategory: "DECLASSIFIED" }, "theory");
assert.equal(today.selectTodayStories([legacy], now).find(({ post }) => post).category.label, "Declassified", "Legacy category aliases map correctly");
assert.equal(today.getTodayPostHref(legacy), "/theories#post-legacy");
assert.equal(today.getTodayPostHref(post("news", undefined, {}, "top-story")), "/news/post?id=news");

let requestedOptions;
load("app/api/posts/route.ts", {
  "../../../lib/bay-space-db": { listPosts: async (_category, options) => { requestedOptions = options; return []; }, getStorageErrorMessage: () => null, getStorageErrorStatus: () => null },
  "../../../lib/daily-food-categories": {},
  "../../../lib/bay-space-session": { getCurrentMember: async () => null },
  "../../../lib/bay-space-roles": { canAccessCrypti: () => false, canReadCategory: () => true },
  "../../../lib/post-era": load("lib/post-era.ts"),
});
const route = modules.get(path.resolve("app/api/posts/route.ts"));
await route.GET(new Request("https://example.test/api/posts?category=daily-food&scope=active&include=engagement"));
assert.equal(requestedOptions.includeCommentCounts, true, "Today opts into comment counts for Current Events and news");
await route.GET(new Request("https://example.test/api/posts?category=daily-food"));
assert.equal(requestedOptions.includeCommentCounts, false, "Existing endpoints keep their previous behavior");
console.log("Today checks passed: Pacific dates/DST, same-day-only selection, archive/Crypti exclusion, engagement ranking, category aliases, links and API opt-in.");

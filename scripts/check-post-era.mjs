import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");

function load(filename, mocks = {}, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(code, {
    exports, console, Date, Intl, Response, Request, URL,
    ...globals,
    require(name) {
      if (name in mocks) return mocks[name];
      throw new Error(`Unexpected dependency: ${name}`);
    },
  }, { filename });
  return exports;
}

const pacific = load("lib/pacific-date.ts");
const years = load("lib/activity-year.ts", { "./pacific-date": pacific });
let currentTime = "2027-01-06T08:00:00.000Z";
class TestClock extends Date {
  constructor(...args) {
    super(...(args.length ? args : [currentTime]));
  }
}
const era = load("lib/post-era.ts", { "./activity-year": years }, { Date: TestClock });
const post = (id, createdAt, category = "daily-food", meta = {}) => ({
  id, createdAt, category, meta, title: id, body: "Preserved body", author: "12345",
  anonymous: false, dateKey: createdAt.slice(0, 10),
});
const archived = post("archived", "2026-12-31T23:59:59-08:00");
const december = post("december", "2026-12-01T08:00:00.000Z");
const november = post("november", "2026-12-01T07:59:59.999Z", "theory");
const fresh = post("fresh", "2027-01-01T00:00:00-08:00");
const january = post("january", "2027-01-05T12:00:00-08:00");
const crypti = post("crypti", "2026-01-01T00:00:00Z", "theory", { cryptiPost: "true" });
const library = post("library", "2026-01-01T00:00:00Z", "library-submission");
const rows = [archived, december, november, fresh, january, crypti, library];

assert.equal(era.isDecember2026(new Date(december.createdAt)), true);
assert.equal(era.isDecember2026(new Date(november.createdAt)), false);
assert.equal(era.isDecember2026(new Date(fresh.createdAt)), false);
for (const category of ["daily-food", "theory", "top-story"]) {
  const decemberPost = { ...december, category };
  assert.equal(era.isArchivedBayPost(decemberPost, new Date(archived.createdAt)), false);
  assert.equal(era.isArchivedBayPost(decemberPost, new Date(fresh.createdAt)), true);
  assert.equal(era.matchesPostArchiveYear(decemberPost, 2026, new Date(archived.createdAt)), true);
}
assert.equal(era.isArchivedBayPost(november, new Date(archived.createdAt)), true);

assert.equal(era.isArchived2026Post(archived), true, "Last Pacific second of 2026 is archived");
assert.equal(era.isArchived2026Post(post("utc-boundary", "2027-01-01T07:59:59.999Z")), true);
assert.equal(era.isArchived2026Post(fresh), false, "Pacific midnight starts the fresh feed");
assert.equal(era.isArchived2026Post(crypti), false, "+Crypti is untouched");
assert.equal(era.isArchived2026Post(library), false, "Existing library entries stay in their collection");
assert.equal(era.isArchived2026Post(post("older", "2025-01-01T00:00:00Z", "top-story")), true);
assert.equal(era.isArchived2026Post(post("invalid", "invalid")), false, "Invalid dates do not silently hide records");
assert.equal(era.matchesPostScope(january, "active"), true, "January remains available in All after the month changes");
assert.equal(era.matchesPostScope(crypti, "archive-2026"), false);
assert.equal(era.getArchive2026PostHref("old-post"), "/library?year=2026#library-old-post");

let cryptiAccess = false;
const route = load("app/api/posts/route.ts", {
  "../../../lib/bay-space-db": {
    listPosts: async category => rows.filter(row => !category || row.category === category),
    getStorageErrorMessage: () => null,
    getStorageErrorStatus: () => null,
  },
  "../../../lib/daily-food-categories": {},
  "../../../lib/bay-space-session": { getCurrentMember: async () => cryptiAccess ? { member: "12345" } : null },
  "../../../lib/bay-space-roles": {
    canAccessCrypti: () => cryptiAccess,
    canReadCategory: () => true,
  },
  "../../../lib/post-era": era,
}, { Date: TestClock });
async function read(query = "") {
  const response = await route.GET(new Request(`https://example.test/api/posts${query}`));
  return { status: response.status, body: await response.json() };
}

assert.deepEqual((await read("?scope=active")).body.posts.map(row => row.id), ["fresh", "january", "library"]);
assert.deepEqual((await read("?scope=archive-2026")).body.posts.map(row => row.id), ["archived", "december", "november"]);
assert.deepEqual((await read()).body.posts.map(row => row.id), ["archived", "december", "november", "fresh", "january", "library"], "Default collection preserves history while enforcing Crypti visibility");
currentTime = archived.createdAt;
assert.deepEqual((await read("?scope=active&category=daily-food")).body.posts.filter(row => row.createdAt < fresh.createdAt).map(row => row.id), ["archived", "december"], "December includes even posts from earlier in the month");
assert.deepEqual((await read("?scope=archive-2026")).body.posts.map(row => row.id), ["archived", "december", "november"], "The same year's library links continue to work");
currentTime = fresh.createdAt;
assert.deepEqual((await read("?scope=active")).body.posts.map(row => row.id), ["fresh", "january", "library"], "December leaves active feeds at Pacific midnight");
cryptiAccess = true;
assert.deepEqual((await read("?scope=active&category=theory")).body.posts.map(row => row.id), ["crypti"], "Crypti feeds keep their existing posts");
assert.deepEqual((await read("?scope=archive-2026&category=theory")).body.posts.map(row => row.id), ["november"]);
assert.equal((await read("?scope=unknown")).status, 400);
assert.equal((await read("?category=unknown")).status, 400);
assert.equal((await read("?scope=archive-2026")).body.posts[0].body, "Preserved body");

let redirectedTo;
let requestCount = 0;
const previewWindow = { location: { pathname: "/theories", replace: href => { redirectedTo = href; } } };
const store = load("app/components/post-store.ts", { "../../lib/post-era": era }, {
  window: previewWindow,
  fetch: async () => {
    requestCount += 1;
    return Response.json({ posts: [archived, { ...archived, id: "protected", incognito: true }] });
  },
});
assert.equal(await store.redirectArchivedPostLink("daily-food", "archived"), true);
assert.equal(redirectedTo, "/library?year=2026#library-archived");
redirectedTo = undefined;
currentTime = archived.createdAt;
assert.equal(await store.redirectArchivedPostLink("daily-food", "archived"), false, "An active December post still opens in its feed");
currentTime = fresh.createdAt;
assert.equal(await store.redirectArchivedPostLink("daily-food", "protected"), false, "Protected links retain their code flow");
assert.equal(await store.redirectArchivedPostLink("daily-food", "missing"), false);
assert.equal(redirectedTo, undefined);
const previousRequestCount = requestCount;
previewWindow.location.pathname = "/crypti";
assert.equal(await store.redirectArchivedPostLink("theory", "archived"), false);
assert.equal(requestCount, previousRequestCount, "Crypti never starts an archive lookup");
console.log("Post era checks passed: Pacific cutoff, scope, Crypti isolation, history, deep links and API validation.");

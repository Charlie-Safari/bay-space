// Exercise the real route and storage code locally, with no Supabase connection.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import vm from "node:vm";
import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const modules = new Map();
let member = null;
const rows = [];

async function supabaseRequest(table, { method = "GET", query, body }) {
  if (table === "members" && method === "GET") {
    assert.equal(query.member_number, "eq.91001");
    return [{ id: "member-id", member_number: 91001 }];
  }
  assert.equal(table, "posts");
  assert.equal(method, "POST");
  const row = { ...body, id: randomUUID(), created_at: new Date().toISOString() };
  rows.push(row);
  return [row];
}

function load(filename) {
  if (modules.has(filename)) return modules.get(filename);
  const exports = {};
  modules.set(filename, exports);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(source, {
    exports, console, process: { env: { NODE_ENV: "test" } }, Date, Intl, Response, Request, URL,
    require(name) {
      if (name === "next/cache") return { revalidatePath: () => {} };
      if (name === "next/link") return { default: "a" };
      if (name === "next/image") return { default: "img" };
      if (name.endsWith(".css")) return { default: {} };
      if (name.endsWith("/supabase/server")) return { supabaseRequest };
      if (name.endsWith("/bay-space-session")) return { getCurrentMember: async () => member };
      if (name.startsWith(".")) {
        const relative = path.resolve(path.dirname(filename), name);
        return load(fs.existsSync(relative + ".ts") ? relative + ".ts" : relative + ".tsx");
      }
      return require(name);
    },
  }, { filename });
  return exports;
}

const notes = load(path.resolve("app/api/know-something/route.ts"));
const posts = load(path.resolve("app/api/posts/route.ts"));
const form = load(path.resolve("app/know-something/page.tsx")).default;
const { bayRanks } = load(path.resolve("lib/bay-space-ranks.ts"));
const send = (route, fields) => route.POST(new Request("https://example.test", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ title: "A note", body: "Firsthand account", ...fields }),
}));

assert.match(renderToStaticMarkup(await form()), /Post anonymously/);
const guest = await send(notes, {});
assert.equal(guest.status, 201);
const receipt = await guest.json();
const guestRow = rows[0];
assert.equal(Date.parse(receipt.deleteUntil) - Date.parse(guestRow.created_at), 120000);
assert.ok(guest.cookies.get("bay-space-drop-" + receipt.id)?.httpOnly);
assert.equal(guestRow.author_member_id, null);
assert.equal(guestRow.author_member_number, null);
assert.equal(guestRow.anonymous, true);
assert.equal(guestRow.meta.theoryCategory, "KNOW SOMETHING");
assert.ok(guestRow.meta._guestDeleteHash);

const postAs = "91001";
assert.equal((await send(notes, { postAs })).status, 409, "Expired session cannot silently publish a guest note");
assert.equal((await send(posts, { category: "theory" })).status, 401);
member = { member: postAs, rank: "reader", roles: "reader", name: "Explorer" };
const readerForm = renderToStaticMarkup(await form());
assert.match(readerForm, /Explorer \(#91001\)/);
assert.match(readerForm, /Post publicly as #91001/);
assert.match(readerForm, /My Posts/);
assert.doesNotMatch(readerForm, /Post anonymously/);
assert.equal((await send(notes, {})).status, 409, "An old anonymous form cannot publish a named note");
assert.equal((await send(notes, { postAs: "91002" })).status, 409);
assert.equal((await send(notes, { postAs, title: "   " })).status, 400);
for (const category of ["theory", "daily-food", "top-story", "library-submission"]) {
  assert.equal((await send(posts, { category, meta: { theoryCategory: "KNOW SOMETHING" } })).status, 403);
}
assert.equal(rows.length, 1);

for (const rank of bayRanks) {
  member = { member: postAs, rank: rank.id, roles: rank.id };
  const result = await send(notes, {
    postAs, author: "91002", category: "daily-food", anonymous: true, incognito: true,
    meta: { theoryCategory: "The Main Stream", cryptiPost: "true", postVisits: 100 },
  });
  assert.equal(result.status, 201, rank.id);
  const row = rows.at(-1);
  assert.deepEqual(await result.json(), { id: row.id });
  assert.equal(result.headers.has("set-cookie"), false);
  assert.equal(row.author_member_id, "member-id");
  assert.equal(row.author_member_number, 91001);
  assert.equal(row.anonymous, false);
  assert.equal(row.incognito, false);
  assert.equal(row.category, "theory");
  assert.deepEqual({ ...row.meta }, { theoryCategory: "KNOW SOMETHING" });
}

member = { member: postAs, rank: "poster", roles: "poster" };
assert.equal((await send(posts, { category: "theory" })).status, 201);
assert.equal((await send(posts, { category: "daily-food" })).status, 403);
console.log("Know Something passed for every rank, anonymous guests, session changes and general posting gates.");

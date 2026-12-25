#!/usr/bin/env node
// Cloud laws, K-A and K-B — the matrix in docs/superpowers/specs/2026-12-24-kronium-cloud-backup-design.md §4.2.
// K-G, K-H and K-I — the account UI laws in docs/tasks/T011-auth-ui.md.
// Committed instead of parked in /tmp because /tmp is tmpfs here and the T001-T006 law scripts are gone with it.
// House style: one PASS/FAIL line per assertion, a final `PASS=n FAIL=m`, exit code m. No assertion library.
// K-C..K-F belong to the tasks that create their subjects; this file grows, it is not rewritten.
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const SESSION_WARNING = "Đã bỏ qua phiên pomodoro đang chạy trong file.";
const POMODORO_SILENT_WARNING = "Mục `pomodoro` không có dữ liệu hợp lệ nào — giữ nguyên thống kê đang có trên máy.";

let passed = 0;
let failed = 0;

const ITEM = {
  id: "i1",
  slotNumber: 1,
  title: "Học Tiếng Anh",
  daysOfWeek: [2],
  startTime: "19:30",
  endTime: "20:30",
  remindBeforeMinutes: 10,
  note: "",
  enabled: true,
  colorId: 0,
  group: "Học thêm",
};

const NOTE = { id: "n1", text: "Từ vựng", createdAt: 1_700_000_000_000, updatedAt: 1_700_000_000_000, pinned: false };

/** A live timer, because a blob written while the user is mid-session is the case that leaks an absolute stamp. */
const RECORD = {
  session: {
    phase: "work",
    lengthMinutes: 25,
    presetMinutes: 25,
    endsAt: 1_700_000_900_000,
    pausedRemainingMs: null,
  },
  cycle: 2,
  presetMinutes: 50,
  days: {
    "2026-12-24": { sessions: 3, minutes: 75 },
    "2026-12-23": { sessions: 1, minutes: 25 },
  },
};

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((key) => kb.includes(key) && deepEqual(a[key], b[key]));
}

/** The device-local session fields, matched as object keys rather than as substrings of user text. */
function carriesSession(text) {
  return /"(session|endsAt|pausedRemainingMs|lengthMinutes|phase)"\s*:/.test(text);
}

function sortedKeys(value) {
  return Object.keys(value).sort().join(",");
}

/**
 * Every K-A and K-B assertion, run against whichever pair of modules it is handed. `sink` decides whether the
 * per-assertion lines reach the console (the real tree) or only feed a counter (a mutant).
 */
function runSuite(store, pomodoroModule, sink) {
  const { buildBlob, parseImport, serializeState, EXPORT_VERSION, EXPORT_APP } = store;
  const { pomodoroForBlob, pomodoroFromBlob, parseRecord } = pomodoroModule;

  const say = (group, name, condition, detail = "") => sink({ group, name, ok: condition, detail });

  // `exportedAt` is stamped inside the call, so any assertion that puts two encodings side by side has to enclose
  // ONE blob: two separate builds milliseconds apart can differ by nothing except their own stamp.
  const BLOB = buildBlob([ITEM], [NOTE], RECORD);
  const EMPTY_BLOB = buildBlob([ITEM], [NOTE], null);

  // — K-A: buildBlob / pomodoroForBlob / serializeState
  say("K-A", "EXPORT_VERSION is 4", EXPORT_VERSION === 4, `got ${EXPORT_VERSION}`);
  say("K-A", "version is 4 with a record", buildBlob([ITEM], [NOTE], RECORD).version === 4);
  say("K-A", "version is 4 with no record", buildBlob([ITEM], [NOTE], null).version === 4);
  say("K-A", "app is kronium", BLOB.app === EXPORT_APP);
  say("K-A", "exportedAt is an ISO stamp", new Date(EMPTY_BLOB.exportedAt).toISOString() === EMPTY_BLOB.exportedAt);
  say("K-A", "items is always an array", Array.isArray(buildBlob([], [], null).items) && Array.isArray(BLOB.items));
  say("K-A", "notes is always an array", Array.isArray(buildBlob([], [], null).notes) && Array.isArray(BLOB.notes));
  say("K-A", "the pomodoro key is absent, not null, for a null record", !Object.hasOwn(EMPTY_BLOB, "pomodoro") && EMPTY_BLOB.pomodoro === undefined);
  say("K-A", "serializeState of a null record carries no pomodoro key", !Object.hasOwn(JSON.parse(serializeState([ITEM], [NOTE], null)), "pomodoro"));
  say("K-A", "serializeState is the two-space indented form", serializeState([ITEM], [NOTE], null).startsWith('{\n  "app": '));
  say("K-A", "the pomodoro block is an object when a record is given", BLOB.pomodoro !== null && typeof BLOB.pomodoro === "object" && !Array.isArray(BLOB.pomodoro));
  say("K-A", "pomodoroForBlob(null) is null", pomodoroForBlob(null) === null);
  say("K-A", "the block carries exactly cycle, presetMinutes, days", sortedKeys(pomodoroForBlob(RECORD)) === "cycle,days,presetMinutes", `got ${sortedKeys(pomodoroForBlob(RECORD))}`);
  say("K-A", "the block values match the record", pomodoroForBlob(RECORD).cycle === 2 && pomodoroForBlob(RECORD).presetMinutes === 50 && deepEqual(pomodoroForBlob(RECORD).days, RECORD.days));
  say("K-A", "the block copies days instead of aliasing the record", (() => { const b = pomodoroForBlob(RECORD); b.days["2026-12-22"] = { sessions: 9, minutes: 9 }; return RECORD.days["2026-12-22"] === undefined; })());
  say("K-A", "the indented file carries no session at any depth", !carriesSession(serializeState([ITEM], [NOTE], RECORD)));
  say("K-A", "the minified blob carries no session at any depth", !carriesSession(JSON.stringify(BLOB)));
  say("K-A", "minified and indented forms parse to the same object", deepEqual(JSON.parse(JSON.stringify(BLOB, null, 2)), JSON.parse(JSON.stringify(BLOB))));

  // — K-B: parseImport over the v1 -> v4 matrix
  const v1 = parseImport(JSON.stringify([ITEM]));
  say("K-B", "v1 bare array imports and says nothing about pomodoro", v1.error === null && v1.items.length === 1 && v1.notes === null && v1.pomodoro === null);
  const v2 = parseImport(JSON.stringify({ app: EXPORT_APP, version: 2, items: [{ ...ITEM, colorId: 3, group: "Cá nhân" }] }));
  say("K-B", "v2 file leaves the device pomodoro alone", v2.error === null && v2.pomodoro === null && v2.notes === null);
  const v3 = parseImport(JSON.stringify({ app: EXPORT_APP, version: 3, items: [ITEM], notes: [NOTE] }));
  say("K-B", "v3 file restores notes and no pomodoro", v3.error === null && v3.notes?.length === 1 && v3.pomodoro === null);
  const v4 = parseImport(JSON.stringify({ app: EXPORT_APP, version: 4, items: [ITEM], notes: [NOTE], pomodoro: pomodoroForBlob(RECORD) }));
  say("K-B", "v4 file restores {cycle, presetMinutes, days}", v4.error === null && deepEqual(v4.pomodoro, { cycle: 2, presetMinutes: 50, days: RECORD.days }));
  say("K-B", "v4 restore carries no session key", v4.pomodoro !== null && !Object.hasOwn(v4.pomodoro, "session"));
  const v4Missing = parseImport(JSON.stringify({ app: EXPORT_APP, version: 4, items: [ITEM], notes: [NOTE] }));
  say("K-B", "v4 without a pomodoro field yields null", v4Missing.pomodoro === null && v4Missing.error === null);
  const v4Null = parseImport(JSON.stringify({ app: EXPORT_APP, version: 4, items: [ITEM], notes: [NOTE], pomodoro: null }));
  say("K-B", "an explicit `pomodoro: null` yields null without a warning", v4Null.pomodoro === null && !v4Null.warnings.includes(POMODORO_SILENT_WARNING));
  const v4EmptyBlock = parseImport(JSON.stringify({ app: EXPORT_APP, version: 4, items: [ITEM], notes: [NOTE], pomodoro: {} }));
  say("K-B", "a block naming no field is silent, never a clear", v4EmptyBlock.pomodoro === null && v4EmptyBlock.warnings.includes(POMODORO_SILENT_WARNING));
  const v4WithSession = parseImport(JSON.stringify({ app: EXPORT_APP, version: 4, items: [ITEM], notes: [NOTE], pomodoro: { ...pomodoroForBlob(RECORD), session: RECORD.session } }));
  say("K-B", "a session inside the block is stripped from the result", v4WithSession.pomodoro !== null && !Object.hasOwn(v4WithSession.pomodoro, "session") && deepEqual(v4WithSession.pomodoro.days, RECORD.days));
  say("K-B", "a stripped session is reported in Vietnamese", v4WithSession.warnings.includes(SESSION_WARNING), `warnings: ${JSON.stringify(v4WithSession.warnings)}`);
  const v4NullSession = parseImport(JSON.stringify({ app: EXPORT_APP, version: 4, items: [ITEM], notes: [NOTE], pomodoro: { cycle: 1, presetMinutes: 25, days: {}, session: null } }));
  say("K-B", "`session: null` is not a running session and raises no warning", v4NullSession.pomodoro !== null && !v4NullSession.warnings.includes(SESSION_WARNING));
  const roundTrip = parseImport(serializeState([ITEM], [NOTE], RECORD));
  say("K-B", "export then import keeps the stats and warns about nothing", roundTrip.error === null && deepEqual(roundTrip.pomodoro, pomodoroForBlob(RECORD)) && roundTrip.warnings.length === 0, `warnings: ${JSON.stringify(roundTrip.warnings)}`);
  const junk = { cycle: -3, presetMinutes: 37, days: { "2026/12/24": { sessions: 2, minutes: 50 }, "bad": { sessions: 1, minutes: 1 }, "2026-12-20": { sessions: -4, minutes: "x" }, "2026-12-21": null, "2026-12-22": { sessions: 1, minutes: 0 } } };
  const v4Junk = parseImport(JSON.stringify({ app: EXPORT_APP, version: 4, items: [ITEM], notes: [NOTE], pomodoro: junk }));
  say("K-B", "cycle wraps into range and preset falls back", v4Junk.pomodoro.cycle === 0 && v4Junk.pomodoro.presetMinutes === 25, `got ${v4Junk.pomodoro.cycle} / ${v4Junk.pomodoro.presetMinutes}`);
  say("K-B", "a restored block is clamped exactly like a stored record", deepEqual(v4Junk.pomodoro.days, parseRecord(JSON.stringify(junk)).days), `blob: ${JSON.stringify(v4Junk.pomodoro.days)} stored: ${JSON.stringify(parseRecord(JSON.stringify(junk)).days)}`);
  const v4ZeroDays = parseImport(JSON.stringify({ app: EXPORT_APP, version: 4, items: [ITEM], notes: [NOTE], pomodoro: { cycle: 0, presetMinutes: 15, days: {} } }));
  say("K-B", "days: {} alongside real fields is an explicit clear", deepEqual(v4ZeroDays.pomodoro, { cycle: 0, presetMinutes: 15, days: {} }));
  const dupes = parseImport(JSON.stringify({ app: EXPORT_APP, version: 4, items: [{ ...ITEM, id: "a", slotNumber: 1 }, { ...ITEM, id: "b", slotNumber: 1 }], notes: [NOTE] }));
  say("K-B", "the slotNumber re-assignment law still holds", dupes.error === null && dupes.items[0].slotNumber !== dupes.items[1].slotNumber && dupes.warnings.some((w) => w.includes("slotNumber")), JSON.stringify(dupes.items.map((i) => i.slotNumber)));
  const newer = parseImport(JSON.stringify({ app: EXPORT_APP, version: 5, items: [ITEM], notes: [NOTE], pomodoro: pomodoroForBlob(RECORD) }));
  say("K-B", "a newer file still warns and still restores what it knows", newer.warnings.some((w) => w.includes("version 5")) && deepEqual(newer.pomodoro, pomodoroForBlob(RECORD)));
  const allJunk = parseImport(JSON.stringify({ app: EXPORT_APP, version: 4, items: [{ note: "không tiêu đề" }], notes: [NOTE], pomodoro: pomodoroForBlob(RECORD) }));
  say("K-B", "a file whose every row is junk is refused whole, pomodoro included", allJunk.error !== null && allJunk.pomodoro === null);
  const notesJunk = parseImport(JSON.stringify({ app: EXPORT_APP, version: 4, items: [ITEM], notes: [{ text: "" }], pomodoro: pomodoroForBlob(RECORD) }));
  say("K-B", "the two fields stay independent", notesJunk.notes === null && notesJunk.pomodoro !== null);
  say("K-B", "pomodoroFromBlob rejects non-objects", [null, undefined, 5, "x", [1]].every((value) => pomodoroFromBlob(value) === null));
  say("K-B", "every result shape carries the pomodoro key", ["[]", `{}`, JSON.stringify({ app: EXPORT_APP, version: 4, items: [ITEM] })].every((input) => Object.hasOwn(parseImport(input), "pomodoro")));
  const broken = parseImport("{not json");
  say("K-B", "unparsable input still answers with the full result shape", broken.error !== null && broken.pomodoro === null && broken.items.length === 0 && broken.notes === null);
}

/**
 * K-G, K-H and K-I — the account UI, docs/tasks/T011-auth-ui.md. These read the source as text rather than
 * running it, because what they guard is what a future commit is allowed to *add*: a dependency at the seam, a
 * storage write in the auth layer, a new blob key, an English string on a Vietnamese screen.
 */
const AUTH_SOURCES = {
  cloud: "src/cloud.ts",
  authState: "src/authState.ts",
  authMock: "src/authMock.ts",
  useAccount: "src/useAccount.ts",
  authSheet: "src/components/AuthSheet.tsx",
  accountSection: "src/components/AccountSection.tsx",
};

async function readAuthSources(root) {
  const texts = {};
  for (const [key, file] of Object.entries(AUTH_SOURCES)) {
    texts[key] = await readFile(join(root, file), "utf8");
  }
  return texts;
}

/** A law about what a module does must not read what the module says about itself in prose. */
function codeOnly(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|\n)[ \t]*\/\/[^\n]*/g, "\n");
}

function specifiers(text) {
  return [...codeOnly(text).matchAll(/\bfrom\s+["']([^"']+)["']/g)].map((match) => match[1]);
}

/**
 * Only the words a person can see: attributes the browser renders and the text between tags. Class names,
 * `type="email"` and `autoComplete` are machine vocabulary and stay out of the scan.
 */
function renderedCopy(text) {
  const patterns = [
    /aria-label="([^"]*)"/g,
    /placeholder="([^"]*)"/g,
    /\blabel="([^"]*)"/g,
    /^\s*(?:label|submit):\s*"([^"]*)"/gm,
    />\s*([^<>{}[\]()]+?)\s*</g,
  ];
  const seen = [];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      if (match[1].trim() !== "") seen.push(match[1].trim());
    }
  }
  return seen;
}

const ENGLISH_UI_WORDS = ["Sign in", "Sign up", "Log in", "Log out", "Password", "Confirm", "Forgot", "Continue with", "Create account"];

function runAuthSuite(store, cloud, authState, texts, sink) {
  const say = (group, name, condition, detail = "") => sink({ group, name, ok: condition, detail });
  const pure = [texts.cloud, texts.authState, texts.authMock, texts.useAccount];

  // — K-G: the seam stays a seam
  say("K-G", "src/cloud.ts imports nothing at all", specifiers(texts.cloud).length === 0, `got ${JSON.stringify(specifiers(texts.cloud))}`);
  say("K-G", "src/authState.ts reaches only its own tree", specifiers(texts.authState).every((from) => from.startsWith(".")), JSON.stringify(specifiers(texts.authState)));
  say("K-G", "both load in plain Node without a bundler", typeof cloud.AuthError === "function" && typeof authState.reduceAuth === "function");
  say("K-G", "no auth module names a transport", pure.every((text) => !/\bfetch\(|XMLHttpRequest|WebSocket|supabase|axios|navigator\./.test(codeOnly(text))), "an SDK call belongs to T013, not to the seam");

  // — K-H: the account UI may not touch the schedule
  say("K-H", "no auth file reads or writes storage", Object.values(texts).every((text) => !/localStorage|sessionStorage|indexedDB|document\.cookie|kronium:v/.test(codeOnly(text))));
  say("K-H", "the blob still carries exactly the five keys", sortedKeys(store.buildBlob([], [], null)) === "app,exportedAt,items,notes,version", `got ${sortedKeys(store.buildBlob([], [], null))}`);
  say("K-H", "and exactly one more when a record exists", sortedKeys(store.buildBlob([ITEM], [NOTE], RECORD)) === "app,exportedAt,items,notes,pomodoro,version", `got ${sortedKeys(store.buildBlob([ITEM], [NOTE], RECORD))}`);
  say("K-H", "sign-in state never rides along in a backup", Object.keys(store.buildBlob([ITEM], [NOTE], RECORD)).every((key) => !/account|user|auth|email|token|session/i.test(key)), JSON.stringify(Object.keys(store.buildBlob([ITEM], [NOTE], RECORD))));
  const refusals = [...texts.authMock.matchAll(/new AuthError\(\s*([A-Za-z_.]+)/g)].map((match) => match[1]);
  say("K-H", "the mock refuses with a pinned sentence, never its own", refusals.length === 2 && refusals.every((name) => name === "BAD_CREDENTIALS" || name === "NETWORK_LINE"), `got ${JSON.stringify(refusals)}`);

  // — K-I: the copy on the screen
  say("K-I", "the enumeration-proof refusal still reads as designed", authState.BAD_CREDENTIALS === "Email hoặc mật khẩu không đúng.", `got ${authState.BAD_CREDENTIALS}`);
  say("K-I", "the awaiting and mock lines are intact", authState.AWAITING_LINE === "Kiểm tra hộp thư để xác nhận email." && authState.MOCK_BADGE.includes("MÔ PHỎNG"));
  say("K-I", "the sheet renders the constants instead of retyping them", /\bMOCK_BADGE\b/.test(texts.authSheet) && /\bAWAITING_LINE\b/.test(texts.authSheet) && /\bMOCK_BADGE\b/.test(texts.accountSection));
  const onScreen = renderedCopy(`${texts.authSheet}\n${texts.accountSection}`);
  say("K-I", "no English label reaches a Vietnamese screen", onScreen.every((chunk) => ENGLISH_UI_WORDS.every((word) => !chunk.includes(word))), JSON.stringify(onScreen.filter((chunk) => ENGLISH_UI_WORDS.some((word) => chunk.includes(word)))));
  const lines = ["unconfigured", "signedOut", "pending", "awaitingConfirmation"].map((phase) => authState.describeAuthPhase({ phase, user: null, error: null }));
  say("K-I", "every status line is Vietnamese prose", lines.every((line) => /[àáảãạăâđêôơưịỳọự]/i.test(line)), JSON.stringify(lines));
  say("K-I", "a signed-in line is the address and nothing else", authState.describeAuthPhase({ phase: "signedIn", user: { email: "dung@gmail.com", via: "email" }, error: null }) === "dung@gmail.com");
  say("K-I", "the app, not the browser, answers a bad address", /<form[\s\S]{0,120}?noValidate/.test(texts.authSheet), "an un-`noValidate` form lets Chrome pop its own English bubble over the Vietnamese one");
}

const MUTANTS = [
  {
    id: "M-A1",
    group: "K-A",
    file: "src/pomodoro.ts",
    from: "return { cycle: record.cycle, presetMinutes: record.presetMinutes, days: { ...record.days } };",
    to: "return { ...record };",
    claim: "serialize the whole record instead of the block",
  },
  {
    id: "M-A2",
    group: "K-A",
    file: "src/store.ts",
    from: "if (block !== null) blob.pomodoro = block;",
    to: "blob.pomodoro = block;",
    claim: "emit `\"pomodoro\": null` instead of omitting the key",
  },
  {
    id: "M-A3",
    group: "K-A",
    file: "src/store.ts",
    from: "export const EXPORT_VERSION = 4;",
    to: "export const EXPORT_VERSION = 3;",
    claim: "write a v4-shaped file under the old version number",
  },
  {
    id: "M-B1",
    group: "K-B",
    file: "src/pomodoro.ts",
    from: "  return {\n    cycle: cycleFrom(block.cycle),\n    presetMinutes: clampPreset(block.presetMinutes),\n    days: dayStatsFrom(block.days),\n  };",
    to: "  return {\n    cycle: cycleFrom(block.cycle),\n    presetMinutes: clampPreset(block.presetMinutes),\n    days: dayStatsFrom(block.days),\n    session: block.session ?? null,\n  };",
    claim: "let the session through the reader",
  },
  {
    id: "M-B2",
    group: "K-B",
    file: "src/pomodoro.ts",
    from: "if (block.cycle === undefined && block.presetMinutes === undefined && block.days === undefined) return null;",
    to: "if (false) return null;",
    claim: "read an empty block as an explicit clear of the stats",
  },
  {
    id: "M-B3",
    group: "K-B",
    file: "src/pomodoro.ts",
    from: "    days: dayStatsFrom(block.days),",
    to: "    days: block.days ?? {},",
    claim: "restore a blob's days without the schema clamp",
  },
  {
    id: "M-G1",
    group: "K-G",
    file: "src/cloud.ts",
    from: "export type AuthPhase =",
    to: 'import { readFileSync } from "node:fs";\n\nexport type AuthPhase =',
    claim: "let a package into the file that is only types",
  },
  {
    id: "M-G2",
    group: "K-G",
    file: "src/authState.ts",
    from: 'import type { AuthPhase, AuthUser } from "./cloud.ts";',
    to: 'import type { AuthPhase, AuthUser } from "@react-oauth/google";',
    claim: "point the state machine at an SDK instead of the seam",
  },
  {
    id: "M-H1",
    group: "K-H",
    file: "src/authMock.ts",
    from: "  const accounts = new Map<string, MockAccount>();",
    to: '  const accounts = new Map<string, MockAccount>();\n  const persist = (address: string) => localStorage.setItem("kronium:v1:auth", address);',
    claim: "keep mock accounts in localStorage",
  },
  {
    id: "M-H2",
    group: "K-H",
    file: "src/store.ts",
    from: "  if (block !== null) blob.pomodoro = block;",
    to: "  if (block !== null) blob.pomodoro = block;\n  blob.account = null;",
    claim: "record the signed-in address in the export blob",
  },
  {
    id: "M-I1",
    group: "K-I",
    file: "src/components/AuthSheet.tsx",
    from: 'aria-label="Mật khẩu"',
    to: 'aria-label="Password"',
    claim: "ship an English field label",
  },
  {
    id: "M-I2",
    group: "K-I",
    file: "src/authState.ts",
    from: 'export const BAD_CREDENTIALS = "Email hoặc mật khẩu không đúng.";',
    to: 'export const BAD_CREDENTIALS = "Sai thông tin đăng nhập.";',
    claim: "reword the sentence that hides which half was wrong",
  },
  {
    id: "M-I3",
    group: "K-I",
    file: "src/components/AuthSheet.tsx",
    from: "      <form\n        noValidate",
    to: "      <form",
    claim: "leave native browser validation switched on",
  },
];

async function materialise(mutant) {
  const dir = await mkdtemp(join(tmpdir(), "kronium-cloud-laws-"));
  await cp(join(ROOT, "src"), join(dir, "src"), { recursive: true });
  const target = join(dir, mutant.file);
  const text = await readFile(target, "utf8");
  if (!text.includes(mutant.from)) {
    await rm(dir, { recursive: true, force: true });
    throw new Error(`${mutant.id} matched nothing in ${mutant.file}: the mutant is dead, not the law`);
  }
  await writeFile(target, text.replace(mutant.from, mutant.to), "utf8");
  return {
    dir,
    store: await import(pathToFileURL(join(dir, "src/store.ts")).href),
    pomodoro: await import(pathToFileURL(join(dir, "src/pomodoro.ts")).href),
    cloud: await import(pathToFileURL(join(dir, "src/cloud.ts")).href),
    authState: await import(pathToFileURL(join(dir, "src/authState.ts")).href),
    texts: await readAuthSources(dir),
  };
}

async function main() {
  console.log(`kronium cloud laws — ${new Date().toISOString()}`);
  console.log(`root: ${ROOT}`);
  console.log(`node: ${process.version}\n`);

  const store = await import(pathToFileURL(join(ROOT, "src/store.ts")).href);
  const pomodoro = await import(pathToFileURL(join(ROOT, "src/pomodoro.ts")).href);
  const cloud = await import(pathToFileURL(join(ROOT, "src/cloud.ts")).href);
  const authState = await import(pathToFileURL(join(ROOT, "src/authState.ts")).href);
  const texts = await readAuthSources(ROOT);

  const census = { "K-A": { total: 0 }, "K-B": { total: 0 }, "K-G": { total: 0 }, "K-H": { total: 0 }, "K-I": { total: 0 } };

  const record = (group, name, condition, detail = "") => {
    if (condition) {
      passed += 1;
      console.log(`PASS  ${group}  ${name}`);
    } else {
      failed += 1;
      console.log(`FAIL  ${group}  ${name}${detail ? ` — ${detail}` : ""}`);
    }
  };

  const tally = ({ group, name, ok, detail }) => {
    census[group].total += 1;
    record(group, name, ok, detail);
  };

  console.log("— K-A + K-B over src/store.ts, src/pomodoro.ts");
  runSuite(store, pomodoro, tally);

  console.log("\n— K-G + K-H + K-I over the account UI");
  runAuthSuite(store, cloud, authState, texts, tally);

  console.log("\n— mutation proof (each law has to go red on a throwaway copy)");
  for (const mutant of MUTANTS) {
    let red = 0;
    const count = ({ group, ok }) => {
      if (group === mutant.group && !ok) red += 1;
    };
    try {
      const copy = await materialise(mutant);
      runSuite(copy.store, copy.pomodoro, count);
      runAuthSuite(copy.store, copy.cloud, copy.authState, copy.texts, count);
      await rm(copy.dir, { recursive: true, force: true });
    } catch (error) {
      record(mutant.group, `${mutant.id} ${mutant.claim}`, false, error.message);
      continue;
    }
    record(
      mutant.group,
      `${mutant.id} ${mutant.claim}`,
      red > 0,
      red > 0
        ? `${red} of ${census[mutant.group].total} ${mutant.group} assertions went red`
        : "the law stayed green, so it guards nothing",
    );
  }

  console.log(`\nPASS=${passed} FAIL=${failed}`);
  const counts = Object.entries(census)
    .map(([group, value]) => `${value.total} ${group}`)
    .join(" + ");
  console.log(`${counts} assertions, ${MUTANTS.length} mutants.`);
  process.exit(failed);
}

main().catch((error) => {
  console.error(`kronium cloud laws crashed: ${error.stack ?? error.message}`);
  process.exit(1);
});

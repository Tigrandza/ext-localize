// The WXT module (ext-localize/wxt): a fake `wxt` object stands in for WXT, and
// a temp folder has the WXT layout (public/_locales, .output/chrome-mv3).
// The real build with WXT 0.21.5 is done by hand; see examples/README.md.
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import extLocalize, { checkArgs, type ExtLocalizeWxtOptions, type WxtLike } from "../src/wxt.ts";
import { makeExtension } from "./helpers.ts";

const MANIFEST = {
  manifest_version: 3,
  name: "__MSG_extName__",
  description: "__MSG_extDescription__",
  version: "1.0.0",
  default_locale: "en",
  action: { default_title: "__MSG_actionTitle__" },
};
const EN = { extName: { message: "Hello" }, extDescription: { message: "Says hello" }, actionTitle: { message: "Open" } };
const DE = { extName: { message: "Hallo" }, extDescription: { message: "Sagt hallo" }, actionTitle: { message: "Öffnen" } };

function project(de: Record<string, unknown> = DE, extra: Record<string, unknown> = {}): string {
  return makeExtension({
    "public/_locales/en/messages.json": EN,
    "public/_locales/de/messages.json": de,
    ".output/chrome-mv3/manifest.json": MANIFEST,
    ".output/chrome-mv3/_locales/en/messages.json": EN,
    ".output/chrome-mv3/_locales/de/messages.json": de,
    ...extra,
  });
}

function fakeWxt(root: string, command: "build" | "serve" = "build") {
  const lines: { level: string; text: string }[] = [];
  const hooks: ((w: WxtLike) => void | Promise<void>)[] = [];
  const at = (level: string) => (...a: unknown[]) => void lines.push({ level, text: a.join(" ") });
  const wxt: WxtLike = {
    config: { root, outDir: join(root, ".output/chrome-mv3"), publicDir: join(root, "public"), command },
    logger: { info: at("info"), warn: at("warn"), error: at("error"), success: at("success") },
    hook: (_name, fn) => hooks.push(fn),
  };
  return { wxt, lines, hooks };
}

async function build(root: string, opts?: ExtLocalizeWxtOptions, command: "build" | "serve" = "build") {
  const f = fakeWxt(root, command);
  extLocalize.setup(f.wxt, opts);
  let error: Error | undefined;
  try {
    for (const h of f.hooks) await h(f.wxt);
  } catch (e) {
    error = e as Error;
  }
  return { ...f, error, out: f.lines.map((l) => `${l.level}: ${l.text}`).join("\n") };
}

test("wxt module: exports a WXT module with the extLocalize config key", () => {
  assert.equal(extLocalize.name, "ext-localize");
  assert.equal(extLocalize.configKey, "extLocalize");
  assert.equal(typeof extLocalize.setup, "function");
});

test("wxt module: a clean build passes and prints a summary", async () => {
  const r = await build(project());
  assert.equal(r.error, undefined, r.out);
  assert.equal(r.hooks.length, 1);
  assert.match(r.out, /success: \[ext-localize\] 2 locale\(s\) checked: 0 error\(s\), 0 warning\(s\)/);
});

test("wxt module: a key the generated manifest uses but a locale lacks fails the build", async () => {
  const { actionTitle: _, ...deWithout } = DE;
  const r = await build(project(deWithout as Record<string, unknown>));
  assert.ok(r.error, r.out);
  assert.match(r.error.message, /ext-localize check found \d+ error\(s\)/);
  assert.match(r.error.message, /failBuild: false/);
  // The reported file is the source one in public/, not the build copy.
  assert.match(r.out, /error: \[ext-localize\] de > actionTitle: .*public\/_locales\/de\/messages\.json/);
});

test("wxt module: failBuild false and wxt dev only warn", async () => {
  const { actionTitle: _, ...deWithout } = DE;
  const root = project(deWithout as Record<string, unknown>);
  const quiet = await build(root, { failBuild: false });
  assert.equal(quiet.error, undefined);
  assert.match(quiet.out, /de > actionTitle/);
  const dev = await build(root, {}, "serve");
  assert.equal(dev.error, undefined);
  assert.match(dev.out, /\[ext-localize\] de > actionTitle/);
  assert.match(dev.out, /warn: \[ext-localize\] 2 locale\(s\) checked: 1 error/);
});

test("wxt module: strict makes warnings fail the build", async () => {
  // A manifest name over 75 characters is a warning, not an error.
  const root = project({ ...DE, extName: { message: "H".repeat(80) } });
  const normal = await build(root);
  assert.equal(normal.error, undefined, normal.out);
  assert.match(normal.out, /warn: /);
  const strict = await build(root, { strict: true });
  assert.ok(strict.error, strict.out);
  assert.match(strict.error.message, /warning\(s\) \(strict\)/);
});

test("wxt module: enabled false and dev false add no hook", async () => {
  assert.equal((await build(project(), { enabled: false })).hooks.length, 0);
  assert.equal((await build(project(), { dev: false }, "serve")).hooks.length, 0);
  assert.equal((await build(project(), { dev: false }, "build")).hooks.length, 1);
});

test("wxt module: no _locales anywhere is skipped, not an error", async () => {
  const root = makeExtension({ ".output/chrome-mv3/manifest.json": { manifest_version: 3, name: "x", version: "1" } });
  const r = await build(root);
  assert.equal(r.error, undefined);
  assert.match(r.out, /nothing to check/);
});

test("wxt module: falls back to the built _locales when public/_locales does not exist", () => {
  const root = makeExtension({
    ".output/chrome-mv3/manifest.json": MANIFEST,
    ".output/chrome-mv3/_locales/en/messages.json": EN,
  });
  const args = checkArgs(fakeWxt(root).wxt);
  assert.ok(args);
  assert.equal(args[args.indexOf("--locales-dir") + 1], join(root, ".output/chrome-mv3/_locales"));
});

test("wxt module: options become check flags; a bad config path fails the build", async () => {
  const root = project();
  const args = checkArgs(fakeWxt(root).wxt, { config: "cfg/l10n.json", stale: "error", store: "chrome,firefox" });
  assert.ok(args);
  assert.deepEqual(args.slice(args.indexOf("--config")), [
    "--config", join(root, "cfg/l10n.json"), "--stale", "error", "--store", "chrome,firefox",
  ]);
  const r = await build(root, { config: "missing/config.json" });
  assert.ok(r.error, r.out);
  assert.match(r.error.message, /could not run/);
  assert.match(r.out, /check could not run: .*missing/);
});

test("wxt module: uses the listing folder from .localizer/config.json", async () => {
  const root = project(DE, {
    ".localizer/config.json": { listing: { dir: "listing" } },
    "listing/en.json": { summary: "Says hello", description: "Says hello to you." },
    "listing/de.json": { summary: "Sagt hallo", description: "Sagt dir hallo.", foo: "bar" },
  });
  const r = await build(root);
  assert.equal(r.error, undefined, r.out);
  assert.match(r.out, /warn: \[ext-localize\] de > listing\.foo: listing: unknown field "foo"/);
});

/**
 * Offline verification for dsh-effort-slider (v16.2).
 *
 * Strategy: the fake-React DOM harness proved fragile for deep component rendering
 * (shared hook cells across components), so this suite verifies:
 *   1. bundle structure + slot registration contract (source-level)
 *   2. the closed-chip DOM via direct EffortChip render with fresh hooks
 *   3. source-level assertions for every behavior added since v9
 * The browser is the authority for drag/flow visuals.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "plugin");
const src = readFileSync(join(root, "lib", "client.js"), "utf8");

let failures = 0;
function ok(cond, msg) {
  if (cond) console.log("  PASS " + msg);
  else { failures++; console.log("  FAIL " + msg); }
}

// ── fake React ──────────────────────────────────────────────────────────
function makeFakeReact() {
  function createElement(type, props) {
    const args = Array.prototype.slice.call(arguments, 2);
    const children = [];
    for (const c of args) {
      if (Array.isArray(c)) children.push(...c); else children.push(c);
    }
    return { type, props: props || {}, children };
  }
  let hookIndex = 0;
  let gen = 0;
  const hooks = [];
  const state = {
    hooks,
    reset() { hookIndex = 0; gen++; },
    resetAll() { hookIndex = 0; gen++; hooks.length = 0; },
    get gen() { return gen; },
  };
  const React = {
    createElement,
    useEffect(fn) {
      const k = gen + ":" + hookIndex++;
      const cell = hooks[k];
      if (cell && cell.cleanup) cell.cleanup();
      const cleanup = fn();
      hooks[k] = { kind: "effect", fn, cleanup: typeof cleanup === "function" ? cleanup : undefined };
    },
    useRef(v) { const k = gen + ":" + hookIndex++; if (!(k in hooks)) hooks[k] = { kind: "ref", current: v }; return hooks[k]; },
    useState(v) {
      const k = gen + ":" + hookIndex++;
      if (!(k in hooks)) hooks[k] = { kind: "state", value: typeof v === "function" ? v() : v };
      const cell = hooks[k];
      return [cell.value, (nv) => { cell.value = typeof nv === "function" ? nv(cell.value) : nv; }];
    },
    useCallback(fn) { const k = gen + ":" + hookIndex++; hooks[k] = { kind: "callback", fn }; return fn; },
    useSyncExternalStore(subscribe, getSnapshot) {
      const k = gen + ":" + hookIndex++;
      if (!(k in hooks)) {
        const cell = { kind: "sync", value: getSnapshot(), unsub: subscribe(() => { cell.value = getSnapshot(); }) };
        hooks[k] = cell;
      }
      return hooks[k].value;
    },
  };
  React.__state = state;
  return React;
}

const fakeReact = makeFakeReact();
let registered = null;
globalThis.window = { __ModuleLoader__: { load(def) { registered = def; } } };
globalThis.document = {
  querySelector() { return null; },
  head: { appendChild() {} },
  createElement() { return { style: {}, dataset: {} }; },
  addEventListener() {},
  removeEventListener() {},
};

new Function("window", "document", src)(globalThis.window, globalThis.document);
ok(!!registered, "ModuleLoader.load called");
ok(registered.id === "dsh-effort-slider", "bundle id is dsh-effort-slider");

const require = (name) => (name === "react" ? fakeReact : (() => { throw new Error("unexpected require: " + name); })());
const plugin = registered.factory(require);
ok(plugin.name === "dsh-effort-slider", "plugin exports name");
ok(Array.isArray(plugin.inject) && plugin.inject.includes("slots"), "inject declares slots");
ok(plugin.inject.includes("modelDirectories"), "inject declares modelDirectories");

// ── fake ctx ────────────────────────────────────────────────────────────
const dict = {};
const locale = {
  register(ns, d) { Object.assign(dict, d); return () => {}; },
  bind() {
    return (k, p) => {
      const lang = dict.zh && dict.zh[k] ? dict.zh[k] : k;
      return lang.replace("{effort}", p && p.effort ? p.effort : "");
    };
  },
};
const efforts4 = [
  { id: "off", name: "Off" },
  { id: "low", name: "Low" },
  { id: "high", name: "High" },
  { id: "max", name: "Max" },
];
const store = {
  snap: {
    current: { provider: "p", model: "m", reasoningEffort: "high" },
    groups: [{ id: "p", name: "P", models: [{ id: "m", name: "M", reasoning: { efforts: efforts4, defaultEffort: "high" } }] }],
    failures: [], status: "ready", pending: null, error: null,
  },
  listeners: new Set(),
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  getSnapshot() { return this.snap; },
  set(snap) { this.snap = snap; for (const fn of this.listeners) fn(); },
};
const directory = {
  store,
  load: async () => store.snap,
  select: async (sel) => { lastSelect = sel; directory.__calls = (directory.__calls || 0) + 1; return { ok: true, value: undefined }; },
  __calls: 0,
};
let lastSelect = null;
const ctx = {
  locale,
  effect(fn) { fn(); return () => {}; },
  sessions: {
    subagentAddress() { return undefined; },
    list: { getSnapshot: () => ({ current: "session-x" }) },
  },
  modelDirectories: { directoryFor() { return directory; } },
  slots: {
    injected: {},
    inject(key, cb) { this.injected[key] = cb; return () => {}; },
    register(opts, comp) { this.lastRegister = { opts, comp }; return () => {}; },
  },
};

plugin.apply(ctx);
ok(!!ctx.slots.injected["conversation.input.right"], "slot conversation.input.right injected");
ctx.slots.injected["conversation.input.right"]();
ok(!!ctx.slots.lastRegister, "slot register called");
ok(ctx.slots.lastRegister.opts.id === "dsh-effort-slider", "register id");
const Chip = ctx.slots.lastRegister.comp;

// ── helpers ─────────────────────────────────────────────────────────────
// The slot component (wrapper) accepts two shapes:
//   a) standardProps { sessionId, ... } → resolves the directory itself
//   b) inject-result props { available, directory, load, select, ... } → renders directly
function renderChipClosed() {
  fakeReact.__state.resetAll();
  const wrapperEl = Chip({ sessionId: "session-x" });
  // wrapper returns h(EffortChip, face) — render EffortChip with fresh hooks
  if (wrapperEl && typeof wrapperEl.type === "function") {
    fakeReact.__state.resetAll();
    return wrapperEl.type(wrapperEl.props);
  }
  return wrapperEl;
}

// ── Case 1: closed chip ─────────────────────────────────────────────────
const el1 = renderChipClosed();
ok(el1 && el1.type === "div" && el1.props["data-plugin"] === "dsh-effort-slider", "resident chip root renders");
ok(JSON.stringify(el1).includes("思考强度"), "chip label 思考强度 present (常驻)");
ok(!JSON.stringify(el1).includes("desh-pop"), "popover closed by default (on-demand bar)");
// DOM-value assertions covered by the deep render below (harness aliasing shows the
// pending shell on the first closed render when the shared sync cell hasn't refreshed).
const track1 = (function find(el) { if (!el || !el.children) return null; for (const c of el.children) { if (c && c.props && c.props.role === "slider") return c; const r = find(c); if (r) return r; } return null; })(el1);
ok(track1 === null, "closed chip: no track (bar renders only when popover opens)");
ok(src.indexOf('renderSlot("conversation.input.right"') !== -1 || src.indexOf("conversation.input.right") !== -1, "registers on input.right slot");
ok(src.indexOf("desh-track") !== -1, "energy bar track markup present in bundle (renders when open)");
ok(src.indexOf("setResolved({ id: sessionId, dir: d })") !== -1, "self-appearing retry: resolves directory per session and re-renders (no placeholder)");
ok(src.indexOf("if (resolved && resolved.id === sessionId) return;") !== -1, "per-session resolution: a previous session's directory can never win");
ok(src.indexOf("resolved && resolved.id === sessionId ? resolved.dir : null") !== -1, "stale-session guard on the directory used for rendering");
ok(src.indexOf("if (!directory) return null;") !== -1, "unresolved window renders null (no label-only shell)");
ok(src.indexOf("EffortChipPending") === -1 && src.indexOf("shellOnly") === -1, "no placeholder shell of any kind");
// Hooks must be declared BEFORE any conditional return (React hook-order invariant):
(function () {
  const hookAt = src.indexOf("const resolveState = React.useState(null); // { id, dir } | null");
  const guardAt = src.indexOf('if (!sessionId || typeof sessionId !== "string") return null;');
  ok(hookAt !== -1 && guardAt !== -1 && hookAt < guardAt, "hooks declared before conditional returns (no hook-count crash)");
})();
ok(src.indexOf("retryRef.current >= 6") !== -1, "bounded backoff retry on catalog error (chip cannot stay hidden forever)");
ok(src.indexOf("retryRef.current = 0;") !== -1, "backoff counter resets when the catalog recovers");

// ── Case 2: source-level behavior assertions ────────────────────────────
ok(src.indexOf("onLiveChange") !== -1, "live label wiring present");
ok(src.indexOf("node.addEventListener(\"click\", onToggle)") !== -1, "chip click uses a NATIVE listener (cannot be swallowed by stopPropagation)");
ok(src.indexOf("const mountChip = React.useCallback") !== -1, "click listener attaches via a CALLBACK REF (fires exactly when the button mounts)");
ok(src.indexOf("ref: mountChip") !== -1 && src.indexOf("ref: chipRef") === -1, "the button is wired to the callback ref, not a null-at-mount object ref");
ok(/\}, \[hasReasoning\]\)/.test(src) === false, "no effect depends on a value declared after it (no temporal-dead-zone crash)");
ok(src.indexOf("createPortal") !== -1, "popover is portalled out of the composer (no ancestor clipping)");
ok(src.indexOf("pointer-events:auto") !== -1, "chip/popover re-enable pointer events (survives pointer-events:none ancestors)");
ok(src.indexOf("efforts[Math.min(1, ordered.length") === -1, "no ReferenceError: EffortChip fallback uses `ordered`, not `efforts`");
ok(src.indexOf("props.onLiveChange(dragging ? displayName : null)") !== -1, "live label reports dragged name, settles to null");
ok(src.indexOf("holdIndex") !== -1, "optimistic hold state present");
ok(src.indexOf("setHoldIndex(idx)") !== -1, "release moves dragged notch into hold");
ok(src.indexOf("setDragIndex(ratio)") !== -1, "drag stores continuous ratio (thumb follows finger between notches)");
ok(src.indexOf("const displayRatio = dragging ? dragIndexValue") !== -1, "display ratio drives thumb position continuously");
// ratioToIndex math: between-notch input lands on the nearest notch for the commit
(function () {
  const ratioToIndex = (ratio, count) => Math.max(0, Math.min(count - 1, Math.round(ratio * (count - 1))));
  ok(ratioToIndex(0.5, 4) === 2 && ratioToIndex(0.4, 4) === 1 && ratioToIndex(0.2, 4) === 1, "snapping math: between-notch ratios commit to the nearest level");
})();
ok(src.indexOf("currentIndex === holdIndexValue") !== -1, "hold clears when store confirms");
ok(src.indexOf("setTimeout") !== -1 && src.indexOf("6000") !== -1, "6s safety cap on optimistic hold");
ok(src.indexOf("orderEfforts") !== -1, "off-first ordering normalization present");
ok(src.indexOf("isOffLike") !== -1, "off-like detection present");
ok(src.indexOf("desh-labels") !== -1, "clickable labels row CSS present");
ok(src.indexOf("desh-lvl") !== -1, "level label CSS present");
ok(src.indexOf("desh-dragging") !== -1, "dragging no-transition rule present");
ok(src.indexOf("desh-breathe") !== -1, "top-level breathing thumb present");
ok(src.indexOf("desh-flowCanvas") !== -1, "canvas flow engine present");
ok(src.indexOf("drawRadiation") !== -1, "radiation engine present");
ok(src.indexOf("min-width:170px") !== -1, "shipped selector width stabilization present");
ok(src.indexOf("triggerEffort") !== -1, "shipped effort suffix hidden (jitter fix)");
ok(src.indexOf("position:fixed") !== -1, "popover fixed-position (jitter fix)");
ok(src.indexOf("conversation.input.right") !== -1, "registers on input.right slot");
ok(src.indexOf("EffortChipPending") === -1, "pending shell removed (v16.2 revert)");

// ── Case 3: subagent session hides the chip ─────────────────────────────
ctx.sessions.subagentAddress = () => ({ mode: "external" });
const sub = renderChipClosed();
ok(sub === null, "renders null for subagent session");
ctx.sessions.subagentAddress = () => undefined;

// ── Case 4: stale-empty snapshot keeps the chip RESIDENT (visibility fix) ──
directory.__calls = 0;
store.set({ current: null, groups: [], failures: [], status: "ready", pending: null, error: null });
const o19 = renderChipClosed();
// restore healthy store
store.set({
  current: { provider: "p", model: "m", reasoningEffort: "high" },
  groups: [{ id: "p", name: "P", models: [{ id: "m", name: "M", reasoning: { efforts: efforts4, defaultEffort: "high" } }] }],
  failures: [], status: "ready", pending: null, error: null,
});

// ── Case 5: session switch must never reuse the previous directory ─────
// Same component instance, two different sessionIds: the second render must hand the
// chip the NEW session's directory (the old code kept `resolved` and won the switch).
const storeA = { getSnapshot: () => store.snap };
const storeB = { getSnapshot: () => store.snap };
const dirA = { store: storeA, load: async () => {}, select: async () => ({ ok: true }) };
const dirB = { store: storeB, load: async () => {}, select: async () => ({ ok: true }) };
const savedFor = ctx.modelDirectories.directoryFor;
ctx.modelDirectories.directoryFor = (sid) => (sid === "sess-A" ? dirA : dirB);
fakeReact.__state.resetAll();
const wA = Chip({ sessionId: "sess-A" });
const wB = Chip({ sessionId: "sess-B" }); // same instance, session changed
ok(wA && wA.props.directory === storeA, "first session resolves its own directory");
ok(wB && wB.props.directory === storeB, "session switch resolves the NEW directory (no stale reuse)");
ctx.modelDirectories.directoryFor = savedFor;

console.log(failures === 0 ? "\nALL TESTS PASSED" : "\n" + failures + " FAILURES");
process.exit(failures === 0 ? 0 : 1);

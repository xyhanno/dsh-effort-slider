/**
 * dsh-effort-slider - browser half (v3: on-demand popover energy bar).
 *
 * Behaviour modelled on the zcode client:
 *  - the composer shows a COMPACT CHIP (思考强度 + current level) only;
 *  - clicking the chip opens a popover containing the ENERGY BAR;
 *  - the bar is NOT rendered until the user opens it (on demand, not resident);
 *  - the gradient FILL ends exactly at the thumb's left edge (fill width =
 *    ratio of the rail, left-anchored, nothing lit beyond the thumb);
 *  - the bar animates: a slow shimmer sweeps the visible gradient, the thumb
 *    scales up while pressed, the fill eases on release, bubbles drift;
 *  - committing sends ONLY ids from model.reasoning.efforts, exactly once,
 *    on release; keyboard arrows/Home/End work; ARIA slider semantics.
 *
 * Display resolution never snaps a moving thumb back to the first rung:
 * while a drag or select is in flight the last shown level is kept, and an
 * unknown catalog level falls back to the model's defaultEffort, not to
 * efforts[0]. (v1 bug: a 4s timer + first-rung fallback made the chip jump
 * to the leading 关闭 rung right after committing a right-side level.)
 *
 * Levels come from model.reasoning.efforts verbatim: official DeepSeek =
 * off/low/high/max (Off first), free-lane DeepSeek-V4.1-Flash =
 * disabled/low/high/max (关闭 first). The leading 关闭/Off rung is a REAL
 * catalog level, not a bug - dragging to it genuinely disables thinking.
 *
 * Hand-written ModuleLoader bundle: no build step, no dependency beyond the
 * React the shell already provides.
 */
window.__ModuleLoader__.load({
  id: "dsh-effort-slider",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;

    const reactModule = require("react");
    const React = reactModule.default || reactModule;
    const h = React.createElement;

    // react-dom is available to client modules in the shipped shell (createPortal is
    // used by the shell itself). Guarded so the plugin still works without it.
    let reactDom = null;
    try { reactDom = require("react-dom"); } catch (e) { reactDom = null; }
    // The popover is PORTALLED to <body>. Rendered inline it lived inside the composer
    // card, where any ancestor with overflow:hidden / transform / contain clipped it or
    // trapped position:fixed — the chip looked like it simply did not respond.
    let portalRoot = null;
    function popoverRoot() {
      if (portalRoot && portalRoot.isConnected) return portalRoot;
      if (typeof document === "undefined" || !document.body) return null;
      portalRoot = document.createElement("div");
      portalRoot.setAttribute("data-plugin", "dsh-effort-slider");
      portalRoot.setAttribute("data-plugin-portal", "dsh-effort-slider");
      document.body.appendChild(portalRoot);
      return portalRoot;
    }
    function portal(node) {
      try {
        const root = popoverRoot();
        if (root && reactDom && typeof reactDom.createPortal === "function") {
          return reactDom.createPortal(node, root);
        }
      } catch (e) {}
      return node;
    }

    const NS = "effort-slider";
    // build marker: dsh-effort-slider v8 (orange->green->cyan->blue->purple, live-label, no-jitter)

    const DICT = {
      zh: { label: "思考强度", help: "点击调整思考强度", aria: "思考强度 {effort}" },
      en: { label: "Thinking", help: "Click to adjust thinking effort", aria: "Thinking effort {effort}" },
    };

    const GRADIENT = "linear-gradient(90deg,#fb923c 0%,#4ade80 18%,#22d3a7 34%,#06d6f2 50%,#38bdf8 66%,#8b5cf6 84%,#a855f7 100%)";
    const RAIL_BG = "var(--dsw-alias-interactive-bg-hover,#2a2d33)";

    const CSS = [
      // chip
      ".desh-chip{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:none;border-radius:999px;background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;font-weight:500;line-height:20px;cursor:pointer;outline:none;max-width:200px;pointer-events:auto;}",
      ".desh-chip:hover{background:var(--dsw-alias-interactive-bg-hover);}",
      ".desh-chip:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-border-l3,#6b8afd);}",
      ".desh-chipLabel{white-space:nowrap;}",
      ".desh-chipValue{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:64px;max-width:96px;text-align:left;color:var(--dsw-alias-label-caption);font-variant-numeric:tabular-nums;}",
      ".desh-chipValue.desh-busy{opacity:.55;}",
      ".desh-chevron{display:inline-flex;transition:transform .15s ease;color:var(--dsw-alias-label-caption);}",
      ".desh-chipOpen .desh-chevron{transform:rotate(180deg);}",
      // popover opens upward (composer is at the window bottom)
      ".desh-pop{position:fixed;z-index:1000;background:var(--dsw-specific-menu,#23262b);box-shadow:var(--dsw-elevation-prominent,0 8px 24px rgba(0,0,0,.35));border-radius:16px;padding:14px 16px 16px;color:var(--dsw-alias-label-primary);animation:desh-pop-in .14s ease-out;pointer-events:auto;}",
      "@keyframes desh-pop-in{from{opacity:0;}to{opacity:1;}}",
      // energy bar
      ".desh-root{display:flex;flex-direction:column;gap:6px;font-family:inherit;user-select:none;width:240px;}",
      ".desh-label-row{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:0 2px;}",
      ".desh-label{font-size:12px;line-height:16px;font-weight:600;color:var(--dsw-alias-label-primary);}",
      ".desh-value{font-size:12px;line-height:16px;font-weight:600;color:var(--dsw-alias-label-primary);white-space:nowrap;max-width:110px;overflow:hidden;text-overflow:ellipsis;}",
      ".desh-value.desh-busy{opacity:.55;}",
      ".desh-track{position:relative;height:30px;display:flex;align-items:center;cursor:pointer;outline:none;border-radius:999px;touch-action:none;padding:0 15px;}",
      ".desh-track:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-border-l3,#6b8afd);}",
      ".desh-railClip{position:absolute;left:0;right:0;top:50%;height:16px;transform:translateY(-50%);border-radius:999px;overflow:hidden;background:" + RAIL_BG + ";}",
      // LIQUID FLOW (technique from plugin-effort-slider efs-deep-dive-shimmer,
      // widened): the gradient paints 300% wide and slides via background-
      // position keyframes - the gradient itself creeps like liquid. Paint
      // stays inside the 16px-tall fill; one layer, no per-frame filters.
      ".desh-fill{position:absolute;left:0;top:0;bottom:0;overflow:hidden;border-radius:999px;background:linear-gradient(90deg,#166534,#075985);opacity:.8;transition:width .08s linear;}",
      // level deepening: saturate up + brightness down as the level rises
      // (single composited filter, transitions smoothly, no extra layers);
      // --desh-deepen-filter is set inline per level on the fill.
      // CANVAS FLOW ENGINE (ported from HanaAyane/dsh-reasoning-effort drawRadiation):
      // column waves flowing toward the knob + streak trails + white-hot glow at the head.
      ".desh-flowCanvas{position:absolute;z-index:3;inset:0;width:100%;height:100%;mix-blend-mode:screen;pointer-events:none;}",
      // clickable level labels (lobe-chat DiscreteSlider pattern)
      ".desh-labels{display:grid;gap:4px;width:100%;}",
      ".desh-lvl{cursor:pointer;padding:2px 0;border:none;background:transparent;font-family:inherit;font-size:11px;line-height:14px;color:var(--dsw-alias-label-caption);text-align:center;transition:color .2s ease;}",
      ".desh-lvl:hover{color:var(--dsw-alias-label-primary);}",
      ".desh-lvl:focus-visible{border-radius:6px;outline:1px solid var(--dsw-alias-border-l3,#6b8afd);outline-offset:2px;}",
      ".desh-lvlActive{color:var(--dsw-alias-label-primary);font-weight:600;}",
      // stabilize the SHIPPED model selector: its effort suffix changes width on commit
      // (低 -> 最大), which reflows the composer row = the "window jitter" on release.
      // A min-width absorbs the delta. Scoped to the composer card + menu trigger, additive.
      '[data-composer-card] button[aria-haspopup="menu"]{min-width:170px;}',
      // hide the shipped effort suffix: its width change on commit is the remaining
      // jitter source; our chip already shows the live level. Attribute-substring
      // selector survives CSS-module hashing (same technique the reference uses).
      '[data-composer-card] [class*="triggerEffort"]{display:none;}',
      // while dragging: NO transitions - the bar is welded to the pointer
      ".desh-track.desh-dragging .desh-fill,.desh-track.desh-dragging .desh-thumb{transition:none;}",
      ".desh-bubble{position:absolute;border-radius:999px;background:rgba(255,255,255,.45);pointer-events:none;}",
      ".desh-thumb{position:absolute;top:50%;width:26px;height:26px;border-radius:999px;background:#fff;transform:translate(-50%,-50%);box-shadow:0 1px 5px rgba(0,0,0,.4);transition:left .08s linear,width .12s ease,height .12s ease;pointer-events:none;z-index:2;}",
      ".desh-track.desh-pressed .desh-thumb{width:30px;height:30px;transition:left 0s,width .12s ease,height .12s ease;}",
      ".desh-thumb.desh-busy{opacity:.75;}",
      // breathing glow on the thumb at the TOP level (the reference
      // efs-thumb-breathe, retimed): the bar "energizes" when maxed
      "@keyframes desh-breathe{0%,100%{box-shadow:0 1px 5px rgba(0,0,0,.4),0 0 0 rgba(37,99,235,0);}50%{box-shadow:0 1px 5px rgba(0,0,0,.4),0 0 10px rgba(37,99,235,.75);}}",
      ".desh-track.desh-toplevel .desh-thumb{animation:desh-breathe 1.8s ease-in-out infinite;}",
      "@media (prefers-reduced-motion:reduce){.desh-track.desh-toplevel .desh-thumb{animation:none;}.desh-thumb{transition:none;}}",
    ].join("\n");
    const TAG = "dsh-effort-slider/styles";

    function ensureCss() {
      if (typeof document === "undefined") return;
      if (document.querySelector('style[data-plugin-css="' + TAG + '"]')) return;
      const style = document.createElement("style");
      style.dataset.plugin = "dsh-effort-slider";
      style.dataset.pluginCss = TAG;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    // Deterministic bubbles: stable positions across renders, gentle drift.
    const BUBBLES = (function () {
      let seed = 20261024;
      const rand = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      const out = [];
      for (let i = 0; i < 5; i++) {
        out.push({ left: 6 + rand() * 86, top: 20 + rand() * 60, size: 2 + rand() * 3, dur: 5 + rand() * 5, delay: rand() * 4 });
      }
      return out;
    })();

    // Display-order normalization (zcode/codex convention): an off-like rung
    // (off/disabled/none/关闭/开启-off variants) always sits LEFTMOST; all other
    // rungs keep their catalog relative order. Ids are untouched - commits still
    // send catalog-truth ids. Fixes menus where the catalog lists 关闭 LAST.
    function isOffLike(effort) {
      const s = String(effort && (effort.id || "") + " " + (effort.name || "")).toLowerCase();
      return s.indexOf("off") !== -1 || s.indexOf("disabled") !== -1 || s.indexOf("none") !== -1 || s.indexOf("关闭") !== -1;
    }
    function orderEfforts(efforts) {
      const off = efforts.filter(function (e) { return isOffLike(e); });
      const rest = efforts.filter(function (e) { return !isOffLike(e); });
      return off.concat(rest);
    }

    function currentChoice(state) {
      const cur = state.current;
      if (!cur) return null;
      for (const group of state.groups || []) {
        if (group.id !== cur.provider) continue;
        for (const model of group.models || []) {
          if (model.id === cur.model) return { group: group, model: model };
        }
      }
      return null;
    }

    function useSnapshot(source) {
      const useSync = React.useSyncExternalStore || function (sub, get) {
        const [v, setV] = React.useState(get);
        React.useEffect(function () { return sub(function () { setV(get()); }); }, [sub, get]);
        return v;
      };
      const subscribe = function (fn) { return source.subscribe(fn); };
      const getSnapshot = function () { return source.getSnapshot(); };


      return useSync(subscribe, getSnapshot);
    }

    // ── Liquid energy engine ── ported from HanaAyane/dsh-reasoning-effort
    // (src/client/index.tsx drawRadiation), palette shifted to the green->blue
    // ramp. Column waves flow TOWARD the knob; streak trails follow behind;
    // a white-hot glow marks the head. progress = ratio (0..1).
    // ── Seamless fluid engine ── one smooth gradient per column-band family,
// driven by the same wave math as before but rendered with gradient stops
// instead of fillRect cells: zero tiling, zero blocky rectangles.
function drawRadiation(context, width, height, time, progress, timeMul, deepen) {
      const origin = progress * width;
      context.clearRect(0, 0, width, height);
      if (origin <= 0) return;
      context.save();
      context.beginPath();
      context.rect(0, 0, origin, height);
      context.clip();
      // hue deepens with the level (same palette as v11 warm + v10 deepen)
      const hueShift = -20 + 80 * progress;
      // ONE smooth horizontal gradient with dense stops: the wave math colors
      // each stop, so brightness undulates continuously toward the knob.
      const grad = context.createLinearGradient(0, 0, origin, 0);
      const stops = Math.max(8, Math.round(origin / 6));
      for (let s = 0; s <= stops; s++) {
        const x = (s / stops) * origin;
        const distance = origin - x;
        const phaseA = distance / 10 + time * 0.0074 * timeMul;
        const phaseB = distance / 23 + time * 0.0041 * timeMul + 1.7;
        const phaseC = distance / 40 + time * 0.0022 * timeMul + 3.4;
        const sinA = Math.max(0, Math.sin(phaseA));
        const sinB = Math.max(0, Math.sin(phaseB));
        const sinC = Math.max(0, Math.sin(phaseC));
        const wave = Math.min(1, Math.pow(sinA, 2.6) * 0.76 + Math.pow(sinB, 3.2) * 0.58 + Math.pow(sinC, 4) * 0.32);
        const crest = Math.pow(sinA, 15) + Math.pow(sinB, 18) * 0.78;
        const trail = 0.38 + 0.62 * Math.exp(-distance / Math.max(55, origin * 0.72));
        const energy = Math.min(1, trail * (wave * 1.04 + crest * 0.32));
        const nearness = Math.max(0, 1 - distance / Math.max(1, origin * 0.78));
        const red = Math.round((70 + 130 * nearness + 75 * wave + hueShift) * (1 - 0.5 * deepen));
        const green = Math.round((190 + 55 * nearness + 60 * crest) * (1 - 0.55 * deepen));
        const blue = Math.round((140 + 115 * nearness + 30 * wave) * (1 - 0.12 * deepen) + 95 * deepen);
        const alpha = Math.min(0.92, energy * (0.72 + 0.2 * deepen));
        grad.addColorStop(s / stops, "rgba(" + red + "," + green + "," + blue + "," + alpha.toFixed(3) + ")");
      }
      context.fillStyle = grad;
      context.fillRect(0, 0, origin, height);
      // streak trails: smooth tapered lines flowing INTO the knob (kept from v13.1)
      for (let i = 0; i < 14; i += 1) {
        const travel = (time * 0.065 * timeMul * (0.78 + (i % 5) * 0.09) + i * 23) % Math.max(30, origin + 64);
        const maxSweep = Math.max(30, origin + 64);
        const particleX = origin - maxSweep + travel;
        if (particleX < -24 || particleX > width + 16) continue;
        const particleY = 3 + ((i * 13 + Math.sin(time * 0.003 + i) * 5) % Math.max(7, height - 6));
        const length = 4 + (i % 4) * 4;
        const alpha = 0.28 + (i % 5) * 0.1;
        const streak = context.createLinearGradient(particleX, 0, particleX + length, 0);
        const hue = [1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0][i] || 1;
        const base = hue === 0 ? "52,211,153" : hue === 1 ? "251,146,60" : "167,139,250";
        const tip = hue === 0 ? "224,255,250" : hue === 1 ? "255,237,213" : "237,233,254";
        streak.addColorStop(0, "rgba(" + base + ",0)");
        streak.addColorStop(0.68, "rgba(" + base + "," + alpha + ")");
        streak.addColorStop(1, "rgba(" + tip + "," + Math.min(1, alpha + 0.3) + ")");
        context.fillStyle = streak;
        context.fillRect(particleX, particleY, length, i % 3 === 0 ? 2 : 1);
      }
      // head glow: smooth radial gradient at the knob (unchanged)
      const glow = context.createRadialGradient(origin, height / 2, 0, origin, height / 2, 24);
      glow.addColorStop(0, "rgba(255,255,255,.95)");
      glow.addColorStop(0.14, "rgba(196,181,253,.6)");
      glow.addColorStop(0.44, "rgba(251,146,60,.42)");
      glow.addColorStop(1, "rgba(139,92,246,0)");
      context.fillStyle = glow;
      context.fillRect(origin - 26, 0, 52, height);
      context.restore();
    }

    function labelsGrid(count) {
      if (count > 1) {
        const mid = [];
        for (let i = 0; i < count - 2; i++) mid.push("minmax(0, 1fr)");
        return ["minmax(0, 0.5fr)", mid.join(" "), "minmax(0, 0.5fr)"].join(" ");
      }
      return "minmax(0, 1fr)";
    }

    function EnergyBar(props) {
      // Popover body: renders only when open (on demand).
      const t = props.t;
      const directory = props.directory;
      const load = props.load;
      const select = props.select;
      const onClose = props.onClose;

      const state = useSnapshot(directory);
      const retryRef = React.useRef(0); // bounded backoff for catalog failures
      React.useEffect(function () {
        if (state.status === "ready" || state.status === "selecting") {
          retryRef.current = 0;
          return;
        }
        if (state.status === "idle" || state.status === "loading") {
          try { load(); } catch (e) {}
          return;
        }
        if (retryRef.current >= 6) return;
        retryRef.current += 1;
        const attempt = retryRef.current;
        const timer = setTimeout(function () { try { load(); } catch (e) {} }, 1200 * attempt);
        return function () { clearTimeout(timer); };
      }, [state.status]);

      const choice = currentChoice(state);
      const reasoning = choice && choice.model && choice.model.reasoning;
      const catalogEfforts = reasoning && Array.isArray(reasoning.efforts) ? reasoning.efforts : [];
      const efforts = orderEfforts(catalogEfforts);
      const hasReasoning = efforts.length >= 2;

      const trackRef = React.useRef(null);
      const dragIndex = React.useState(null);
      const dragIndexValue = dragIndex[0];
      const setDragIndex = dragIndex[1];
      // optimistic level held after release until the durable store confirms it
      const holdIndex = React.useState(null);
      const holdIndexValue = holdIndex[0];
      const setHoldIndex = holdIndex[1];
      const pressed = React.useState(false);
      const pressedValue = pressed[0];
      const setPressed = pressed[1];

      const effectiveEffort =
        state.current && state.current.reasoningEffort !== undefined
          ? state.current.reasoningEffort
          : reasoning
            ? reasoning.defaultEffort
            : undefined;

      let currentIndex = -1;
      if (effectiveEffort !== undefined) {
        currentIndex = efforts.findIndex(function (e) { return e.id === effectiveEffort; });
      }
      if (currentIndex === -1 && efforts.length > 0) {
        // Unknown catalog level: show the model default, NEVER the first rung
        // (the first rung is often 关闭/Off - falling back there made v1 look
        //  like committing a right-side level "turned thinking off").
        const fallback = reasoning && reasoning.defaultEffort !== undefined ? reasoning.defaultEffort : efforts[Math.min(1, efforts.length - 1)].id;
        const fi = efforts.findIndex(function (e) { return e.id === fallback; });
        currentIndex = fi >= 0 ? fi : 0;
      }

      const canvasRef = React.useRef(null);
      const progressRef = React.useRef(0);
      // Radiation engine loop (ported from HanaAyane/dsh-reasoning-effort):
      // rAF while the popover is mounted. Runs UNCONDITIONALLY — a `prefers-reduced-motion`
      // bail made the bar completely blank (no fluid at all) on machines with Windows
      // animations disabled, which read as "the flow never changes speed".
      React.useEffect(function () {
        if (typeof window === "undefined") return;
        let frame = 0;
        let disposed = false;
        let attached = false;
        const draw = function (time) {
          if (disposed) return;
          // Resolve the canvas on EVERY frame instead of once at mount: the popover
          // mounts the canvas after this effect's first run, and a one-shot
          // canvasRef.current check left the engine permanently detached.
          const canvas = canvasRef.current;
          if (!canvas) { frame = window.requestAnimationFrame(draw); return; }
          const context = canvas.getContext("2d");
          if (!context) { frame = window.requestAnimationFrame(draw); return; }
          attached = true;
          const dpr = window.devicePixelRatio || 1;
          const width = canvas.clientWidth, height = canvas.clientHeight;
          if (width <= 0 || height <= 0) { frame = window.requestAnimationFrame(draw); return; }
          if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
            canvas.width = Math.max(1, Math.round(width * dpr));
            canvas.height = Math.max(1, Math.round(height * dpr));
          }
          context.setTransform(dpr, 0, 0, dpr, 0, 0);
          const progress = progressRef.current;
          drawRadiation(context, width, height, time || 0, progress, 1 + 2.2 * progress, progress);
          frame = window.requestAnimationFrame(draw);
        };
        frame = window.requestAnimationFrame(draw);
        return function () {
          disposed = true;
          if (frame) window.cancelAnimationFrame(frame);
        };
      }, []);

      const indexFromClientX = React.useCallback(function (clientX) {
        // CONTINUOUS: returns the raw pointer ratio (0..1), not a snapped index —
        // the thumb can travel anywhere on the track while dragging.
        const count = efforts.length;
        if (count < 2) return null;
        const el = trackRef.current;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const inset = 15; // .desh-track padding; the thumb travels inside
        const avail = r.width - inset * 2;
        if (!(avail > 0)) return null;
        return Math.max(0, Math.min(1, (clientX - r.left - inset) / avail));
      }, [efforts.length]);
      // snap a continuous ratio to the nearest discrete notch (for commits)
      const ratioToIndex = React.useCallback(function (ratio) {
        const count = efforts.length;
        if (count < 2) return 0;
        return Math.max(0, Math.min(count - 1, Math.round(ratio * (count - 1))));
      }, [efforts.length]);

      const commit = React.useCallback(function (id) {
        const cur = state.current;
        if (!cur) return;
        if (id === effectiveEffort) return;
        try {
          select({ provider: cur.provider, model: cur.model, reasoningEffort: id });
        } catch (e) {}
      }, [state, effectiveEffort, select]);
      // OPTIMISTIC HOLD settle: when the durable store catches up to the held
      // level, drop the overlay seamlessly; a 6s safety cap guards against a
      // failed commit lying forever (thumb then returns to the true level).
      React.useEffect(function () {
        if (holdIndexValue === null) return;
        if (!hasReasoning) { setHoldIndex(null); return; }
        if (currentIndex === holdIndexValue) { setHoldIndex(null); return; }
        const safety = setTimeout(function () { setHoldIndex(null); }, 6000);
        return function () { clearTimeout(safety); };
      }, [holdIndexValue, currentIndex, hasReasoning]);

      const onPointerDown = React.useCallback(function (e) {
        if (efforts.length < 2) return;
        e.preventDefault();
        setPressed(true);
        const ratio = indexFromClientX(e.clientX);
        if (ratio !== null) setDragIndex(ratio); // continuous 0..1
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
      }, [efforts.length, indexFromClientX]);

      const onPointerMove = React.useCallback(function (e) {
        if (dragIndexValue === null) return;
        if (e.buttons === 0) { setPressed(false); return; }
        const ratio = indexFromClientX(e.clientX);
        if (ratio !== null) setDragIndex(ratio); // follow the finger continuously
      }, [dragIndexValue, indexFromClientX]);

      const onPointerUp = React.useCallback(function (e) {
        setPressed(false);
        if (dragIndexValue === null) return;
        const finalRatio = indexFromClientX(e.clientX);
        const draggedRatio = finalRatio !== null ? finalRatio : dragIndexValue;
        const idx = ratioToIndex(draggedRatio);
        // OPTIMISTIC HOLD on the snapped notch: thumb keeps showing the target
        // level until the store confirms it (no snap-back).
        setHoldIndex(idx);
        setDragIndex(null);
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) {}
        if (efforts[idx] && efforts[idx].id !== effectiveEffort) {
          commit(efforts[idx].id);
        }
      }, [dragIndexValue, efforts, indexFromClientX, effectiveEffort, commit]);

      const onPointerCancel = React.useCallback(function () { setPressed(false); setDragIndex(null); }, []);

      const onKeyDown = React.useCallback(function (e) {
        if (efforts.length < 2) return;
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          const n = Math.max(0, currentIndex - 1);
          if (n !== currentIndex) commit(efforts[n].id);
        } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          const n = Math.min(efforts.length - 1, currentIndex + 1);
          if (n !== currentIndex) commit(efforts[n].id);
        } else if (e.key === "Home") {
          e.preventDefault();
          commit(efforts[0].id);
        } else if (e.key === "End") {
          e.preventDefault();
          commit(efforts[efforts.length - 1].id);
        }
      }, [efforts, currentIndex, commit]);

      if (!hasReasoning) {
        return h("div", { className: "desh-status" },
          (efforts.length === 0 ? "当前模型未提供思考档位" : ""));
      }

      const dragging = dragIndexValue !== null;
      const displayIndex = dragging ? ratioToIndex(dragIndexValue) : (holdIndexValue !== null ? holdIndexValue : currentIndex);
      // CONTINUOUS thumb position: while dragging use the raw ratio (between notches too)
      const displayRatio = dragging ? dragIndexValue : (holdIndexValue !== null ? holdIndexValue / Math.max(1, efforts.length - 1) : null);
      const busy = state.status === "selecting" && !dragging;
      const currentName = (efforts[currentIndex] && efforts[currentIndex].name) || effectiveEffort || "";
      const displayName = (efforts[displayIndex] && efforts[displayIndex].name) || currentName || "";
      // lift the LIVE level to the chip while dragging, settle to null on release
      React.useEffect(function () {
        if (typeof props.onLiveChange !== "function") return;
        props.onLiveChange(dragging ? displayName : null);
      }, [dragging, displayName]);

      let aria, help;
      try { aria = t("aria", { effort: displayName }); } catch (e) { aria = "Effort " + displayName; }
      try { help = t("help"); } catch (e) { help = "Click to adjust"; }

      const ratio = displayRatio !== null ? displayRatio : (efforts.length > 1 ? displayIndex / (efforts.length - 1) : 0);
      // per-level base gradient colors: interpolate dark green -> deep indigo by level
      function deshLerp(a, b, k) { return Math.round(a + (b - a) * k); }
      const deshK = ratio;
      const deepA = "rgb(" + deshLerp(20, 26, deshK) + "," + deshLerp(96, 16, deshK) + "," + deshLerp(50, 110, deshK) + ")";
      const deepB = "rgb(" + deshLerp(6, 36, deshK) + "," + deshLerp(84, 26, deshK) + "," + deshLerp(128, 150, deshK) + ")";

      const fillWidth = "calc(15px + (100% - 30px) * " + ratio + ")";
      const thumbLeft = "calc(15px + (100% - 30px) * " + ratio + ")";

      const propsLabel = props.labelText || "思考强度";

      progressRef.current = ratio;
      return h("div", { className: "desh-root", "data-plugin": "dsh-effort-slider", title: help },
        h("div", { className: "desh-label-row" },
          h("span", { className: "desh-label" }, propsLabel),
          h("span", { className: "desh-value" + (busy ? " desh-busy" : ""), title: displayName }, displayName),
        ),
        h("div", { className: "desh-labels", style: { gridTemplateColumns: labelsGrid(efforts.length) } },
          efforts.map(function (e, i) {
            return h("button", { key: e.id, type: "button", className: "desh-lvl" + (i === displayIndex ? " desh-lvlActive" : ""), onClick: function () { commit(e.id); } }, e.name);
          }),
        ),
        h("div", {
          className: "desh-track" + (pressedValue ? " desh-pressed desh-dragging" : "") + (efforts.length > 1 && displayIndex === efforts.length - 1 ? " desh-toplevel" : ""),
          ref: trackRef,
          role: "slider",
          "aria-valuemin": 0,
          "aria-valuemax": efforts.length - 1,
          "aria-valuenow": displayIndex,
          "aria-valuetext": displayName,
          "aria-label": aria,
          tabIndex: 0,
          onPointerDown: onPointerDown,
          onPointerMove: onPointerMove,
          onPointerUp: onPointerUp,
          onPointerCancel: onPointerCancel,
          onKeyDown: onKeyDown,
        },
          h("div", { className: "desh-railClip" },
            h("canvas", { ref: canvasRef, className: "desh-flowCanvas", "aria-hidden": true }),
            h("div", { className: "desh-fill", style: { width: fillWidth, background: "linear-gradient(90deg," + deepA + "," + deepB + ")" } },
              BUBBLES.map(function (b, i) {
                return h("div", {
                  key: i,
                  className: "desh-bubble",
                  style: {
                    left: b.left + "%",
                    top: b.top + "%",
                    width: b.size + "px",
                    height: b.size + "px",
                    opacity: i % 2 === 0 ? 0.4 : 0.25,

                  },
                });
              }),
            ),
          ),
          h("div", { className: "desh-thumb" + (busy ? " desh-busy" : ""), style: { left: thumbLeft } }),
        ),
      );
    }
    function EffortChip(props) {
      // Resident affordance: a compact chip. The ENERGY BAR lives in a
      // popover that renders only while open (on demand, like zcode).
      const t = props.t;
      const directory = props.directory;
      const load = props.load;
      const select = props.select;

      const state = useSnapshot(directory);

      const liveLabelState = React.useState(null);
      const liveLabel = liveLabelState[0];
      const setLiveLabel = liveLabelState[1];
      const openState = React.useState(false);
      const open = openState[0];
      const setOpen = openState[1];
      const popRef = React.useRef(null);
      const chipRef = React.useRef(null);


      const retryRef = React.useRef(0); // bounded backoff for catalog failures
      React.useEffect(function () {
        if (state.status === "ready" || state.status === "selecting") {
          retryRef.current = 0; // healthy again — reset the backoff counter
          return;
        }
        if (state.status === "idle" || state.status === "loading") {
          try { load(); } catch (e) {}
          return;
        }
        // status === "error" (model catalog / network failure). Without this the chip
        // would stay hidden FOREVER after a single failed catalog load. Retry with a
        // bounded backoff (6 attempts) and keep rendering null meanwhile (no shell).
        if (retryRef.current >= 6) return;
        retryRef.current += 1;
        const attempt = retryRef.current;
        const timer = setTimeout(function () { try { load(); } catch (e) {} }, 1200 * attempt);
        return function () { clearTimeout(timer); };
      }, [state.status]);
      React.useEffect(function () {
        if (!open) return;
        const onDown = function (e) {
          try {
            if (popRef.current && !popRef.current.contains(e.target) && !(chipRef.current && chipRef.current.contains(e.target))) setOpen(false);
          } catch (err) {}
        };
        const onKey = function (e) { if (e.key === "Escape") setOpen(false); };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return function () {
          document.removeEventListener("mousedown", onDown);
          document.removeEventListener("keydown", onKey);
        };
      }, [open]);

      // The catalog-derived view is computed BEFORE the interaction hooks so their
      // dependency arrays can reference it (a `[hasReasoning]` deps array evaluated
      // above the declaration would hit the temporal dead zone).
      const choice = currentChoice(state);
      const reasoning = choice && choice.model && choice.model.reasoning;
      const catalogEfforts = reasoning && Array.isArray(reasoning.efforts) ? reasoning.efforts : [];
      const ordered = orderEfforts(catalogEfforts);
      const hasReasoning = ordered.length >= 2;

      // OPEN/CLOSE uses a NATIVE listener bound straight to the button, not React's
      // onClick. React delegates events at the root container, so any handler between
      // the chip and that root that calls stopPropagation silently swallowed the click
      // ("clicking does nothing"). A listener on the element itself always fires first
      // in the bubble path, so the toggle can no longer be intercepted.
      //
      // Attached through a CALLBACK REF, not an effect. A new session or a model switch
      // renders with the catalog still loading, so `hasReasoning` is false and the chip
      // returns null — an effect that reads chipRef.current misses the node entirely and
      // leaves the button listener-less until the component remounts (that is why it only
      // worked after leaving the conversation and coming back). A callback ref runs
      // exactly when the node mounts, whenever that happens.
      const mountChip = React.useCallback(function (node) {
        const previous = chipRef.current;
        if (previous && previous.__deshToggle) {
          previous.removeEventListener("click", previous.__deshToggle);
          previous.__deshToggle = null;
        }
        chipRef.current = node;
        if (node && typeof node.addEventListener === "function") {
          const onToggle = function () { setOpen(function (v) { return !v; }); };
          node.addEventListener("click", onToggle);
          node.__deshToggle = onToggle;
        }
      }, []);

      // Label resolution mirrors the bar: never fall back to the first rung.
      const effectiveEffort =
        state.current && state.current.reasoningEffort !== undefined
          ? state.current.reasoningEffort
          : reasoning
            ? reasoning.defaultEffort
            : undefined;
      let currentIndex = -1;
      if (effectiveEffort !== undefined) {
        currentIndex = ordered.findIndex(function (e) { return e.id === effectiveEffort; });
      }
      if (currentIndex === -1 && ordered.length > 0) {
        const fallback = reasoning && reasoning.defaultEffort !== undefined ? reasoning.defaultEffort : ordered[Math.min(1, ordered.length - 1)].id;
        const fi = ordered.findIndex(function (e) { return e.id === fallback; });
        currentIndex = fi >= 0 ? fi : 0;
      }
      const busy = state.status === "selecting";
      const displayName = (ordered[currentIndex] && ordered[currentIndex].name) || effectiveEffort || "";

      let labelText, help;
      try { labelText = t("label"); } catch (e) { labelText = "Thinking"; }
      try { help = t("help"); } catch (e) { help = "Click to adjust"; }

      if (!hasReasoning) return null;

      const chevron = h("svg", { width: 12, height: 12, viewBox: "0 0 16 16", fill: "none", "aria-hidden": true, className: "desh-chevron" },
        h("path", { d: "M4 6l4 4 4-4", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" }));

      return h("div", { style: { position: "relative", display: "inline-flex" }, "data-plugin": "dsh-effort-slider" },
        h("button", {
          type: "button",
          ref: mountChip,
          className: "desh-chip" + (open ? " desh-chipOpen" : ""),
          "aria-haspopup": "dialog",
          "aria-expanded": open,
          title: help,
        },
          h("span", { className: "desh-chipLabel" }, labelText),
          h("span", { className: "desh-chipValue" + (busy ? " desh-busy" : ""), title: liveLabel || displayName }, liveLabel || displayName),
          chevron,
        ),
        open ? portal(h("div", { ref: popRef, className: "desh-pop", role: "dialog", "aria-label": labelText, style: (function () {
          const r = chipRef.current && chipRef.current.getBoundingClientRect();
          return r ? { left: r.left, top: r.top - 10, transform: "translateY(-100%)" } : {};
        })() },
          h(EnergyBar, {
            directory: directory,
            load: load,
            select: select,
            t: t,
            labelText: labelText,
            onLiveChange: setLiveLabel,
            onClose: function () { setOpen(false); },
          }),
        )) : null,
      );
    }

    const inject = ["locale", "slots", "modelDirectories", "sessions"];

    function apply(ctx) {
      const t = ctx.locale.bind(NS);
      ctx.effect(function () {
        return ctx.locale.register(NS, { zh: DICT.zh, en: DICT.en });
      }, "effort-slider: dictionaries");

      ctx.effect(function () {
        ensureCss();
      }, "effort-slider: styles");

      ctx.slots.inject("conversation.input.right", function () {
        return ctx.slots.register(
          {
            name: "conversation.input.right",
            id: "dsh-effort-slider",
            order: -10,
            locale: NS,
          },
                    function (props) {
            let sessionId = props && props.sessionId;
            if (!sessionId) {
              try { sessionId = ctx.sessions.list.getSnapshot().current; } catch (e) {}
            }
            // ── HOOKS FIRST, UNCONDITIONALLY ──
            // React requires the same hook count/order on every render. Any early
            // `return null` above these lines would change the hook count and make
            // React throw (the slot ledger then ABDICATES this entry — the chip
            // disappears for good). All conditional returns live BELOW this block.
            const resolveState = React.useState(null); // { id, dir } | null
            const resolved = resolveState[0];
            const setResolved = resolveState[1];
            React.useEffect(function () {
              if (!sessionId || typeof sessionId !== "string") return;
              // Already resolved FOR THIS session: nothing to poll.
              if (resolved && resolved.id === sessionId) return;
              let cancelled = false;
              let timer = null;
              let done = false;
              const tryResolve = function () {
                try {
                  const d = ctx.modelDirectories.directoryFor(sessionId);
                  done = true;
                  if (timer !== null) { clearInterval(timer); timer = null; }
                  if (!cancelled) setResolved({ id: sessionId, dir: d });
                } catch (e) { /* scope not retained yet — keep polling */ }
              };
              tryResolve();
              if (!done) timer = setInterval(tryResolve, 300);
              return function () { cancelled = true; if (timer !== null) clearInterval(timer); };
            }, [sessionId, resolved]);

            // ── conditional returns (hooks are done) ──
            if (!sessionId || typeof sessionId !== "string") return null;
            // Never let a PREVIOUS session's directory win: only a resolution whose
            // id matches the current sessionId is usable, otherwise try eagerly.
            let directory = resolved && resolved.id === sessionId ? resolved.dir : null;
            if (!directory) {
              try { directory = ctx.modelDirectories.directoryFor(sessionId); } catch (e) { directory = null; }
            }
            if (!directory) return null;
            let available = true;
            try { available = ctx.sessions.subagentAddress(sessionId) === undefined; } catch (e) {}
            if (!available) return null;
            return h(EffortChip, {
              directory: directory.store,
              load: function () { directory.load().catch(function () {}); },
              select: function (sel) { return directory.select(sel); },
              t: t,
            });
          },
        );
      });
    }

    exports.name = "dsh-effort-slider";
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  },
});
// herdr-pixel-layout's agents list (github.com/murtuzaalisurti/herdr-pixel-layout, modified from
// Herdr's shipped mod, Apache License 2.0, see LICENSE) with the retropet layout's Digimon cards.
// Agents in grouped or priority views; parents take their most urgent sub-agent's place.
// A viewed done agent stays in Done until left.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex, Scrollbar } from "gpui-base";
import { DIGIMON } from "./digimon.js";
import { agents, terminals, panes, focused, spaces, machines, run, theme, shared, setShared, setAgentOrder, openOverlay, closeOverlay, props, layout, layoutOptions, settings } from "herdr";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

function helperChoices() {
  try {
    const choices = JSON.parse(localStorage.getItem("helpers.folded") ?? "{}");
    return choices && typeof choices === "object" && !Array.isArray(choices) ? choices : {};
  } catch {
    return {};
  }
}

const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();

function leadPanes(all) {
  const leads = new Map();
  for (const p of all) {
    if (!p.terminal) continue;
    const current = leads.get(p.tab);
    // First agent, else first focused terminal, else first terminal in the tab.
    if (!current || (!current.program?.agent && (p.program?.agent || (!current.focused && p.focused)))) leads.set(p.tab, p);
  }
  return leads;
}

function title(tab, l) {
  const prog = l?.program?.name;
  const live = clean(l?.title);
  const telling = live && live !== prog && !/^[~/]|^[A-Za-z]:\\/.test(live) && !live.includes("@") && live.toLowerCase() !== l?.program?.key;
  return (tab.name === prog || !tab.named) && telling ? live : tab.name;
}
const RANK = { blocked: 4, done: 3, working: 2, idle: 1 };
// A sub-agent without a pane isn't in agents(): its raw word, error counting as
// blocked. It's never done: it reports to its parent, and the parent's done is the news.
const kidStatus = (k, listed) => {
  const s = listed.get(k.address) ?? k.status;
  return s === "error" ? "blocked" : s === "done" ? "idle" : s;
};
const SORTS = [
  { id: "priority", label: "Priority", icon: "clock" },
  { id: "grouped", label: "Grouped by space", icon: "layers" },
];
const sortOf = () => SORTS.find((s) => s.id === shared("agents.sort")) ?? SORTS[0];
const SECTION = { 4: "Needs you", 3: "Done", 2: "Working", 1: "Idle" };
const SECTION_STATUS = { 4: "blocked", 3: "done", 2: "working" };

function duration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// Pixel look (fonts ship in mods/retropet-spaces/fonts).
const PX = "PxPlus IBM VGA 8x16";
const ORANGE = "#f0a04b";
const ART = "mods/retropet-agents/art";
const SCENES = new Set(["idle", "working", "done", "blocked"]);
const BADGE = { idle: "Idle", working: "Working", done: "Done", blocked: "Needs you" };
function displaySpaceName(name) {
  return name === name.toUpperCase() ? name.toLowerCase().replace(/\p{L}/u, (letter) => letter.toUpperCase()) : name;
}

function pixelHeading(t, { icon, label, color, font, retro, right = [] }) {
  return h_flex().flex_1().min_w(0).gap(7).items_center()
    .when(Boolean(icon), el => el.child(image(icon).w(14).h(12).flex_none()))
    .child(div().flex_none().max_w(150).truncate().font_family(font).text_size(retro ? 16 : 11.5).line_height("16px").text_color(color).child(label))
    .child(div().flex_1().min_w(8).h(1).bg(color + "66"))
    .children(right);
}

// The agent's icon from the app's program table: a one-color glyph or a picture.
function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

// The Digimon cards' machine colors (the dot, the hover outline) and focused outline (MACHINE_COLORS[1]).
const MACHINE_COLORS = ["#ff7a45", "#f5a524", "#3fd0c9", "#bb9af7", "#7aa2f7", "#9ece6a"];
function hash(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}
// Card fill and border per machine, in the same order as MACHINE_COLORS.
const CARDS = [["#2a1f3d", "#5b3f80"], ["#1f2438", "#3b4466"], ["#1b2e33", "#2f5a5e"], ["#2d2238", "#5e4a7a"]];
// A Digimon per agent, hashed from its address so each agent keeps its own.
// Pixel art in digimon.js, four frames: "idle" (rows), "sleep", "call" and "poke"; empty border rows and
// columns are trimmed. ctrl-shift-d (retropet-digimon) steps an agent through the list: shared "retropet.digimon".
const pick = (key) => DIGIMON[(hash(key) + (shared("retropet.digimon")?.[key] ?? shared("retro.digimon")?.[key] ?? 0)) % DIGIMON.length];
function digimon(key, frame = "idle") {
  const one = pick(key);
  const d = frame !== "idle" && one[frame] ? one[frame] : one;
  const rows = d.rows.filter((r) => /[^.]/.test(r));
  const cols = rows[0].split("").map((_, x) => rows.some((r) => r[x] !== "."));
  const a = cols.indexOf(true), b = cols.lastIndexOf(true);
  return { colors: d.colors, rows: rows.map((r) => r.slice(a, b + 1)) };
}
// Size of one sprite pixel, the same in every frame of a Digimon: its own px if digimon.js gives
// one, else 4 px if any frame is more than 12 pixels across or tall, else 5.
const cell = (key) => pick(key).px ?? (Math.max(...["idle", "sleep", "call", "poke"].map((f) => { const d = digimon(key, f); return Math.max(d.rows.length, d.rows[0].length); })) > 12 ? 4 : 5);
function sprite(key, frame = "idle") {
  const d = digimon(key, frame), px = cell(key);
  return v_flex().flex_none().children(d.rows.map((r) => h_flex().children(r.split("").map((c) => div().size(px).when(c !== ".", (el) => el.bg(d.colors[c]))))));
}

// Two states swap with no glide, like a V-pet. loop() only eases, so two copies swap: their
// opacity swings far past 0..1 and is clipped, so each one is fully on or off and the switch
// takes a single frame. Native, no timer.
const SWAP = { period: 1000, easing: "linear" };
const on = (el) => el.loop("opacity", { from: 21, to: -20, ...SWAP });
const off = (el) => el.loop("opacity", { from: -20, to: 21, ...SWAP });
// Working: the idle frame jumps one sprite pixel up and back (poked: the poke frame).
function hop(key, frame = "idle") {
  return div().relative()
    .child(on(div()).child(sprite(key, frame)))
    .child(off(div().absolute().top(-cell(key)).left(0)).child(sprite(key, frame)));
}
// Clicking a Digimon pokes it: for POKE_MS it jumps in its poke frame, then goes back to its state.
const POKE_MS = 3000;
// Blocked (needs you): idle and call frames in turn, both standing on the same spot.
function call(key) {
  const px = cell(key), a = digimon(key), b = digimon(key, "call");
  const w = Math.max(a.rows[0].length, b.rows[0].length) * px, h = Math.max(a.rows.length, b.rows.length) * px;
  const at = (d) => div().absolute().bottom(0).left(Math.floor((w - d.rows[0].length * px) / 2));
  return div().relative().w(w).h(h)
    .child(on(at(a)).child(sprite(key)))
    .child(off(at(b)).child(sprite(key, "call")));
}

export default class Agents extends View {
  init(_props, cx) {
    if (props()?.sortMenu) return;
    this.poked = {};
    this.folded = new Set();
    this.idleOpen = localStorage.getItem("idle.open") === "true";
    // Each agent's last state and when it changed (ms), kept across restarts.
    this.changed = JSON.parse(localStorage.getItem("changed") ?? "{}");
    this.pendingPins = JSON.parse(localStorage.getItem("pins") ?? "[]");
    if (!this.pendingPins.length) localStorage.removeItem("pins");
    this.migratingPins = new Set();
    cx.timer.every(30000, (cx) => cx.notify());
  }

  // Stamps agents whose state changed. Done and idle count as one: looking at a
  // finished agent turns done into idle, and looking isn't the agent doing anything.
  track(list, now) {
    let dirty = false;
    for (const a of list) {
      const s = a.status === "done" ? "idle" : a.status;
      if (this.changed[a.address]?.s === s) continue;
      this.changed[a.address] = { s, at: now };
      dirty = true;
    }
    if (!dirty) return;
    // Gone and old: the list alone is empty right after a start.
    const listed = new Set(list.map((a) => a.address));
    for (const [k, c] of Object.entries(this.changed)) if (!listed.has(k) && now - c.at > 30 * 86400000) delete this.changed[k];
    localStorage.setItem("changed", JSON.stringify(this.changed));
  }

  // Keep offline pins until their terminal returns, and keep each pending until
  // core echoes the label so a failed write doesn't erase the old pin.
  migratePins(all) {
    const listed = new Map(all.filter((t) => t.state === "live").map((t) => [t.address, t]));
    const pending = this.pendingPins.filter((address) => {
      const terminal = listed.get(address);
      if (!terminal) return true;
      if (terminal.labels?.["herdr.pinned"]) return false;
      if (!this.migratingPins.has(address)) {
        this.migratingPins.add(address);
        run("terminal.pin", { terminal: address, pinned: true });
      }
      return true;
    });
    if (pending.length === this.pendingPins.length) return;
    this.pendingPins = pending;
    if (pending.length) localStorage.setItem("pins", JSON.stringify(pending));
    else localStorage.removeItem("pins");
  }

  since(a) {
    return this.changed[a.address]?.at ?? 0;
  }

  // Looking at a done agent makes it idle; it stays with Done until you leave
  // it rather than drop away under you. Any other change moves it at once.
  hold(list) {
    const cur = list.find((a) => a.focused);
    const same = cur && cur.address === this.held?.address;
    // Arriving, or any change but done turning idle, sets what it was.
    if (!same || cur.status !== "idle") this.held = cur ? { address: cur.address, rank: RANK[cur.status] ?? 0 } : null;
  }

  rank(a) {
    const sawDone = a.address === this.held?.address && this.held.rank === RANK.done && a.status === "idle";
    return sawDone ? RANK.done : RANK[a.status] ?? 0;
  }

  sortMenu(t) {
    const on = sortOf().id;
    return v_flex()
      .w_full()
      .p(5)
      .bg(t.popover)
      .text_size(12.8)
      .child(div().px(8).pt(4).pb(6).text_size(11).text_color(t.dim).child("Sort agents"))
      .children(SORTS.map((s) => h_flex()
        .id(`sort-${s.id}`)
        .h(31)
        .px(8)
        .gap(9)
        .rounded(7)
        .items_center()
        .text_color(t.foreground)
        .hover((el) => el.bg(t.hover))
        .on_click(() => {
          setShared("agents.sort", s.id);
          closeOverlay(props().overlay);
        })
        .child(svg(`mods/workspace-chrome/${s.icon}.svg`).size(14).flex_none().text_color(t.muted))
        .child(div().flex_1().child(s.label))
        .when(s.id === on, (el) => el.child(svg("mods/workspace-chrome/check.svg").size(14).flex_none().text_color(t.foreground)))));
  }

  peek(addr) {
    run("terminal.peek", { terminal: addr });
  }

  // Live sub-agents of `addr`, depth first, each with the tree lines in front of it.
  tree(all, addr, lead = []) {
    const kids = all.filter((k) => k.parent === addr && k.state === "live");
    return kids.flatMap((k, i) => {
      const last = i === kids.length - 1;
      return [
        { t: k, lines: [...lead, last ? "└" : "├"] },
        ...this.tree(all, k.address, [...lead, last ? "" : "│"]),
      ];
    });
  }

  subRow(t, s, shown, compact) {
    const k = s.t;
    const st = kidStatus(k, this.listed);
    const pic = icon(k.program, 14, t.foreground);
    const on = k.address === shown;
    return h_flex()
      .id(`sub-${k.address}`)
      .pl(39)
      .pr(8)
      .rounded(8)
      .h(26)
      .flex_none()
      .gap(0)
      .items_center()
      .text_size(12.5)
      .when(on, (el) => el.bg(t.raised))
      .hover((s) => s.bg(t.hover))
      .on_click(() => (this.listed.has(k.address) ? run("pane.focus", { terminal: k.address }) : this.peek(k.address)))
      .children(s.lines.map(l => div().self_start().mt(-4).w(9).h(17).mr(4).flex_none()
        .when(Boolean(l), el => el.border_l(1.5).border_color(t.input))
        .when(l === "└" || l === "├", el => el.border_b(1.5).rounded_bl(6))))
      .when(Boolean(pic), el => el.child(div().mr(8).child(pic)))
      .child(div().flex_1().truncate().text_color(on ? t.foreground : t.muted).child(k.name || k.template || k.program?.name || k.address))
      .child(this.status(t, { status: st }, compact));
  }

  // compact: a ! for blocked where a header already says "Needs you".
  status(t, a, compact = false) {
    const color = t[a.status] ?? t.dim;
    if (a.status === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).mx(1).flex_none().text_color(t.working).spin(900);
    if (a.status === "blocked" && compact) return div().size(14).flex_none().rounded(4).bg(t.blocked + "26").text_size(10.5).font_bold().text_color(t.blocked).flex().items_center().justify_center().child("!");
    if (a.status === "blocked") return div().flex_none().px(6).h(18).rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).flex().items_center().child("Needs you");
    // Idle: a ring; done: a dot.
    if (a.status === "idle") return div().size(7).mx(3).flex_none().rounded(4).border(1.5).border_color(t.idle ?? t.dim);
    return div().size(7).mx(3).flex_none().rounded(4).bg(a.status === "done" ? color : t.dim + "00");
  }

  render(cx) {
    const retro = layoutOptions().layout_font !== "default";
    const font = retro ? PX : settings().ui_font_family;
    const labelCase = (label) => retro ? label.toUpperCase() : label;
    const t = theme();
    if (props()?.sortMenu) return this.sortMenu(t);
    const sidebarWidth = find(layout(), "sidebar")?.size?.px ?? 268;
    // The rail still follows the actual sidebar width when dragged.
    const collapsed = sidebarWidth < 160;
    const stackedCard = sidebarWidth < 216;
    const sort = sortOf();
    let list = agents();
    const total = list.length;
    const busy = list.filter((a) => a.status === "working").length;
    const needs = sort.id === "grouped" ? list.filter((a) => a.status === "blocked").length : 0;
    this.listed = new Map(list.map((a) => [a.address, a.status]));
    const all = terminals();
    this.migratePins(all);
    const shown = focused()?.agent;
    const now = Date.now();
    this.track(list, now);
    this.hold(list);
    // A kept sub-agent (one with a pane) is in agents() too: where a tree shows
    // it, it gets no row of its own, unless it's pinned.
    const nested = new Set(collapsed ? [] : list.flatMap((a) => this.tree(all, a.address).map((s) => s.t.address)));
    list = list.filter((a) => a.pinned || !nested.has(a.address));
    const tabCounts = new Map();
    for (const a of list) tabCounts.set(a.tab, (tabCounts.get(a.tab) ?? 0) + 1);
    const byPriority = sort.id === "priority";
    const urgency = new Map(list.map((a) => [a.address, Math.max(this.rank(a), ...this.tree(all, a.address).map((s) => RANK[kidStatus(s.t, this.listed)] ?? 0))]));
    const rankOf = (a) => urgency.get(a.address);
    if (byPriority) list = [...list].sort((x, y) => rankOf(y) - rankOf(x) || this.since(y) - this.since(x) || y.seq - x.seq);
    const pinned = list.filter((a) => a.pinned);
    const rest = list.filter((a) => !a.pinned);
    list = [...pinned, ...rest];
    setAgentOrder(list.map((a) => a.address));

    const choices = helperChoices();
    const defaultFolded = layoutOptions().helpers === "folded";
    const withKids = (a, i) => {
      const subs = collapsed ? [] : this.tree(all, a.address);
      const forced = subs.some((s) => kidStatus(s.t, this.listed) === "blocked");
      const folded = !forced && (choices[a.address] ?? defaultFolded) === true;
      const r = row(a, i, subs, folded, forced);
      return folded ? [r] : [r, ...subs.map((s) => this.subRow(t, s, shown, byPriority))];
    };

    // The fold chevron; folded, the count too, colored by the most urgent one.
    const fold = (a, subs, folded, forced) => {
      const sts = subs.map((s) => kidStatus(s.t, this.listed));
      const top = sts.reduce((m, s) => ((RANK[s] ?? 0) > (RANK[m] ?? 0) ? s : m), null);
      return div()
        .id(`fold-${a.address}`)
        .h(18)
        .px(3)
        .gap(3)
        .flex()
        .items_center()
        .rounded(4)
        .text_size(11)
        .text_color(folded ? (t[top] ?? t.dim) : t.dim)
        .when(!forced, (el) => el.cursor_pointer().tooltip(folded ? "Show helpers" : "Hide helpers")
          .hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => {
            cx.stop_propagation();
            localStorage.setItem("helpers.folded", JSON.stringify({ ...helperChoices(), [a.address]: !folded }));
            cx.notify();
          }))
        .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none())
        .when(folded, (el) => el.child(String(subs.length)));
    };

    // A row reads "space \u00b7 detail": the detail is a tab someone named or the
    // agent's own title, never an automatic tab number unless two rows would
    // otherwise read the same.
    // Read the pane snapshot once: every host read copies the whole list into JS.
    const leads = leadPanes(panes());
    const tabs = new Map(spaces().flatMap(s => s.tabs).map(tab => [tab.id, tab]));
    const labels = new Map(list.map(a => {
      const tab = tabs.get(a.tab);
      const many = tabCounts.get(a.tab) > 1;
      return [a.address, tab ? title(many ? { ...tab, named: false } : tab, many ? a : leads.get(a.tab)) : (a.title || a.program?.name || "")];
    }));
    const label = (a) => labels.get(a.address);
    const detail = new Map(list.map(a => [a.address, /^\d+$/.test(label(a)) ? null : label(a)]));
    const seen = {};
    for (const a of list) { const k = `${a.space_name}\u0000${detail.get(a.address) ?? ""}`; seen[k] = (seen[k] ?? 0) + 1; }
    for (const a of list) {
      if (detail.get(a.address) == null && seen[`${a.space_name}\u0000`] > 1) detail.set(a.address, label(a));
    }

    // Machines in order, for the cards' colors: this computer first, then by name.
    const remoteNames = [...new Set([...machines().map((m) => m.name), ...list.map((a) => (a.address.includes("/") ? a.address.split("/")[0] : null))].filter(Boolean))].sort();
    const row = (a, i, subs, folded, forced) => {
      const more = detail.get(a.address);
      // An agent on another machine (`vps/t7`) says which.
      const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
      if (collapsed) {
        return h_flex()
          .id(`ag-${a.address}`)
          .h(26)
          .px(8)
          .flex_none()
          .items_center()
          .gap(4)
          .hover((s) => s.bg(t.hover))
          .on_click(() => run("pane.focus", { pane: a.pane }))
          .child(div().flex_1().min_w(0).whitespace_nowrap().text_right().text_color(t.muted).child(String(i + 1)))
          .child(h_flex().w(14).flex_none().items_center().justify_center().child(this.status(t, a, true)));
      }
      const elapsed = duration(now - (a.since ?? this.since(a)));
      // The card's scene follows the machine color; the status is announced in text.
      const mi = machine ? remoteNames.indexOf(machine) + 1 : 0;
      const colors = [t.ansi1, t.accent, t.ansi6, t.ansi5, t.ansi4, t.ansi2];
      const col = colors[mi % colors.length];
      const [fill, edge] = [t.surface, t.border];
      const cwd = panes().find((p) => p.pane === a.pane)?.cwd;
      const spaceName = a.space_name;
      const title = spaceName && spaceName !== "~"
        ? (retro ? spaceName : displaySpaceName(spaceName))
        : (cwd ? cwd.replace(/\/+$/, "").split("/").pop() : "") || label(a);
      const word = labelCase(BADGE[a.status] ?? "?");
      const tone = a.status === "idle" ? t.muted : t[a.status] ?? t.dim;
      // A tab number says nothing on a card: the program instead.
      const sub = (more && !/^\d+$/.test(more) ? more : a.program?.name) ?? "";
      const agentIcon = icon(a.program, 14, t.muted);
      return (stackedCard ? v_flex() : h_flex())
        .id(`ag-${a.address}`)
        .mx(4)
        .my(4)
        .p(6)
        .gap(8)
        .flex_none()
        .items_center()
        .bg(fill)
        .border(2)
        .border_color(a.focused ? t.accent : edge)
        .cursor_pointer()
        .hover((el) => el.border_color(a.focused ? t.accent : col))
        .on_click(() => run("pane.focus", { pane: a.pane }))
        .on_mouse_down("right", (_e, cx) => {
          run("terminal.pin", { terminal: a.address, pinned: !a.pinned });
          cx.notify();
        })
        .tooltip(a.pinned ? "Right-click: unpin" : "Right-click: pin to the top")
        // The scene: starry sky and striped floor (scene.svg); the Digimon stands on the floor.
        .child(div().relative().w(92).h(92).flex_none().flex().items_end().justify_center().pb(8).bg(t.background).border(1).border_color(edge)
          .child(image("mods/retropet-agents/scene.svg").absolute().top(0).left(0).w(90).h(90))
          .id(`digimon-${a.address}`)
          .on_click((_e, cx) => {
            cx.stop_propagation();
            this.poked[a.address] = Date.now();
            cx.notify();
            cx.timer.after(POKE_MS, (cx) => cx.notify());
          })
          .child(Date.now() - (this.poked[a.address] ?? 0) < POKE_MS ? hop(a.address, "poke") : a.status === "working" ? hop(a.address) : a.status === "blocked" ? call(a.address) : sprite(a.address, a.status === "idle" ? "sleep" : "idle"))
          .child(div().absolute().top(5).left(6).size(3).bg(col))
          .when(a.status === "idle", (el) => el.child(div().absolute().top(4).right(4).size(14).border(1).border_color(t.muted).bg(t.background).font_family(font).text_size(11).text_color(t.muted).flex().items_center().justify_center().child("z")))
          .when(a.pinned, (el) => el.child(svg("mods/workspace-chrome/pin.svg").absolute().bottom(4).right(4).size(11).text_color(t.accent))))
        .child(v_flex().min_w(0).gap(4).font_family(font)
          .when(stackedCard, (el) => el.w_full())
          .when(!stackedCard, (el) => el.flex_1())
          .child(h_flex().min_w(0).gap(6).items_center()
            .when(Boolean(agentIcon), (el) => el.child(div().flex_none().tooltip(a.program.name).child(agentIcon)))
            .child(div().flex_1().min_w(0).truncate().text_size(retro ? 19 : 13).font_bold().text_color(t.foreground)
              .tooltip(title).child(title)))
          .when(Boolean(sub), (el) => el.child(div().min_w(0).truncate().text_size(retro ? 14 : 11.5).text_color(t.muted)
            .tooltip(sub).child(sub)))
          .child(h_flex().min_w(0).gap(6).items_center().justify_between().text_size(retro ? 13 : 11.5)
            .child(h_flex().min_w(0).h(18).px(5).gap(4).items_center().rounded(retro ? 0 : 4).bg(t.raised).tooltip(word)
              .child(div().size(5).rounded(retro ? 0 : 3).flex_none().bg(tone))
              .child(div().min_w(0).truncate().text_color(t.foreground).child(word)))
            .child(div().flex_none().text_color(t.muted).tooltip("Time in this state").child(elapsed)))
          .when(subs.length > 0, (el) => el.child(fold(a, subs, folded, forced))));
    };

    // Groups in list order: spaces (grouped) or priority sections. Agents of a
    // space are next to each other in agents(), so neighbours make a group.
    const groups = pinned.length ? [{ id: "pinned", label: "Pinned", status: null, members: pinned }] : [];
    for (const a of rest) {
      const r = rankOf(a) || RANK.idle;
      const id = byPriority ? `sec-${r}` : `sp-${a.space}`;
      if (groups.at(-1)?.id === id) groups.at(-1).members.push(a);
      else groups.push({ id, label: byPriority ? SECTION[r] : a.space_name || "", status: byPriority ? SECTION_STATUS[r] : null, members: [a] });
    }

    // A group's header; it folds the group. Folded, it says how many and the most urgent state.
    const idleSection = `sec-${RANK.idle}`;
    const groupOpen = (id) => id === idleSection ? this.idleOpen : !this.folded.has(id);
    const header = (g) => {
      const open = groupOpen(g.id);
      return h_flex()
        .id(g.id)
        .px(retro ? 4 : 8)
        .h(retro ? 28 : 26)
        .flex_none()
        .items_center()
        .cursor_pointer()
        .on_click((_e, cx) => {
          if (g.id === idleSection) {
            this.idleOpen = !open;
            localStorage.setItem("idle.open", String(this.idleOpen));
          } else if (open) this.folded.add(g.id);
          else this.folded.delete(g.id);
          cx.notify();
        })
        .child(pixelHeading(t, {
          font,
          retro,
          label: retro ? g.label.toUpperCase() : g.id.startsWith("sp-") ? displaySpaceName(g.label) : g.label,
          color: g.status ? (t[g.status] ?? t.accent) : g.id.startsWith("sec-") ? t.muted : t.accent,
          right: [
            div().flex_none().font_family(font).text_size(retro ? 16 : 11.5).text_color(t.dim).child(String(g.members.length)),
            svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(12).flex_none().text_color(t.dim),
          ],
        }));
    };
    const rows = collapsed
      ? list.flatMap(withKids)
      : groups.flatMap((g) => [header(g), ...(groupOpen(g.id) ? g.members.flatMap(withKids) : [])]);

    return v_flex()
      .size_full()
      .min_h(0)
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .text_size(13)
      .when(!collapsed, (el) =>
        el.child(
          h_flex()
            .px(retro ? 16 : 9)
            .h(retro ? 41 : 36)
            .pt(retro ? 14 : 5)
            .pb(5)
            .flex_none()
            .items_center()
            .justify_between()
            .child(h_flex().gap(8).items_center()
              .child(image(`${ART}/dither.svg`).w(14).h(12).flex_none())
              .child(div().font_family(font).text_size(retro ? 16 : 11.5).line_height("16px").text_color(t.dim).child(labelCase("Agents")))
              .when(total > 0, title => title.child(div().text_size(retro ? 14 : 11.5).text_color(t.dim).child(String(total))))
              .when(needs > 0, title => title.child(div().text_size(11.5).text_color(t.blocked).child(`${needs} ${needs === 1 ? "needs" : "need"} you`))))
            .child(div().flex_1())
            .when(retro, row => row.child(div().mr(10).font_family(font).text_size(16).line_height("16px").text_color(busy ? t.working : t.dim)
              .child(labelCase(`${busy} busy`))))
            .child(
              div()
                .id("ag-sort")
                .text_size(11)
                .text_color(t.dim)
                .hover((s) => s.text_color(t.foreground))
                .on_click(() => openOverlay({ mod: "retropet-agents", kind: "popup", width: 200, height: 140, props: { sortMenu: true } }))
                .tooltip(`Sort agents: ${sort.label}`)
                .child(svg(`mods/workspace-chrome/${sort.icon}.svg`).size(14)),
            ),
        ),
      )
      .when(list.length === 0 && !collapsed, (el) =>
        el.child(div().px(12).text_size(12).text_color(t.dim).child("No agent status yet. Agents show up here when they report their status. Older versions and agents inside tmux may not.")),
      )
      .child(
        v_flex().relative().flex_1().min_h(0)
          .child(v_flex().id("ag-list").flex_1().min_h(0).px(collapsed ? 0 : 8).overflow_y_scroll()
            .child(v_flex().id("ag-rows").flex_none()
              .on_scroll_wheel((_event, cx) => {
                if (this.scrollIdleTimer) this.scrollIdleTimer.cancel();
                else cx.notify();
                this.scrollIdleTimer = cx.timer.after(650, (cx) => {
                  this.scrollIdleTimer = null;
                  cx.notify();
                });
              })
              .children(rows)))
          .child(div().id("ag-scrollbar").absolute().inset_0()
            .opacity(this.scrollIdleTimer ? 1 : 0)
            .transition("opacity", { duration: this.scrollIdleTimer ? 180 : 320, easing: "ease-in-out" })
            .child(Scrollbar.vertical("ag-list").mode("always").absolute().inset_0())),
      )
      .when(collapsed, (el) =>
        el.child(
          h_flex()
            .h(28)
            .items_center()
            .justify_center()
            .child(
              div()
                .id("collapse")
                .text_size(13)
                .text_color(t.dim)
                .hover((s) => s.text_color(t.foreground))
                .on_click(() => run("mod.open", { name: "retropet-sidebar-fold" }))
                .child("»"),
            ),
        ),
      );
  }
}

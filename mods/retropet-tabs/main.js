import { View, div, svg, image } from "gpui-kit";
import { h_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, run, openOverlay, theme, window, shared, setShared, nextCommand, layout, settings, layoutOptions } from "herdr";

// The active tab while the prefix key is armed: herdr-pixel-layout's selected tab (2px outline,
// the same orange at 12% as fill).
const PREFIX = "#f0a04b";
// herdr-pixel-layout's pixel font (loaded by retropet-agents) and orange, for the FILES / CHANGES buttons.
const PX = "PxPlus IBM VGA 8x16";
const ORANGE = "#f0a04b";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class Tabs extends View {
  init(_props, cx) {
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
    this.lastFocused = {};
    this.movingTab = false;
    cx.spawn(async (cx) => {
      for (;;) {
        const cmd = await nextCommand();
        if (cmd === "move_tab") {
          const req = shared("retropet.move_tab");
          if (req?.tabId && req?.targetSpaceId) {
            setShared("retropet.move_tab", null);
            await this.moveTabToSpace(req.tabId, req.targetSpaceId, cx);
          }
        }
      }
    });
  }

  async moveTabToSpace(tabId, targetSpaceId, cx) {
    if (this.movingTab) return;
    this.movingTab = true;
    try {
      const allSpaces = spaces();
      const sourceSpace = allSpaces.find(s => (s.tabs ?? []).some(t => t.id === tabId));
      const targetSpace = allSpaces.find(s => s.id === targetSpaceId);
      if (!sourceSpace || !targetSpace || sourceSpace.id === targetSpace.id) return;
      if ((sourceSpace.machine ?? null) !== (targetSpace.machine ?? null)) return;

      const sourceTab = (sourceSpace.tabs ?? []).find(t => t.id === tabId);
      const customName = sourceTab?.named ? sourceTab.name : "";
      const tabPanes = panes().filter(p => p.tab === tabId && p.terminal);
      if (tabPanes.length === 0) return;

      const terminals = tabPanes.map(p => ({ address: p.terminal, name: p.name }));
      const focusedPaneId = tabPanes.find(p => p.focused)?.pane ?? this.lastFocused[tabId];
      const focusedAddr = tabPanes.find(p => p.pane === focusedPaneId)?.terminal ?? null;

      const waitUntil = async (pred, timeoutMs = 4000) => {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
          if (pred()) return true;
          await cx.sleep(30);
        }
        return pred();
      };

      const addrs = new Set(terminals.map(t => t.address));
      for (const t of terminals) run("terminal.park", { terminal: t.address });
      const parked = await waitUntil(() => !panes().some(p => p.terminal && addrs.has(p.terminal)));
      if (!parked) return;

      run("space.select", { id: targetSpaceId });
      await waitUntil(() => spaces().some(s => s.id === targetSpaceId && s.active));

      const first = terminals[0];
      run("terminal.keep", { terminal: first.address, place: "tab" });
      const keptFirst = await waitUntil(() => panes().some(p => p.terminal === first.address));
      if (!keptFirst) return;

      const firstPane = panes().find(p => p.terminal === first.address);
      const newTabId = firstPane?.tab;
      if (first.name && firstPane?.pane) run("pane.rename", { pane: firstPane.pane, name: first.name });

      for (let i = 1; i < terminals.length; i++) {
        const item = terminals[i];
        const anchor = newTabId ? panes().find(p => p.tab === newTabId) : null;
        if (anchor?.pane) run("pane.focus", { pane: anchor.pane });
        run("terminal.keep", { terminal: item.address, place: "right" });
        const kept = await waitUntil(() => panes().some(p => p.terminal === item.address));
        if (kept && item.name) {
          const pane = panes().find(p => p.terminal === item.address);
          if (pane?.pane) run("pane.rename", { pane: pane.pane, name: item.name });
        }
      }

      if (newTabId) run("tab.rename", { id: newTabId, name: customName });
      if (focusedAddr) {
        const fp = panes().find(p => p.terminal === focusedAddr);
        if (fp?.pane) run("pane.focus", { pane: fp.pane });
      }
    } finally {
      this.movingTab = false;
    }
  }

  // The side panel is remembered per space: switching shows that space's choice
  // (closed if it never had one), and opening or closing it records it.
  syncPanel(space, panel, body, enabled) {
    if (!space || !panel) return;
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = enabled.includes(stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) { run("layout.select", { stack: "panel-body", child: want }); run("layout.show", { id: "panel" }); }
          else run("layout.hide", { id: "panel" });
          return;
        }
      }
    }
    // Until the restore lands (or something else won), the old state isn't a choice.
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  render() {
    const retro = layoutOptions().layout_font !== "default";
    const font = retro ? PX : settings().ui_font_family;
    const t = theme();
    const space = spaces().find(p => p.active);
    const shown = space?.tabs ?? [];
    const active = shown.findIndex(tab => tab.active);
    const selected = shown[active]?.id;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, label, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", stop).on_click(action).child(label);
    const prefix = Boolean(shared("prefix.armed"));
    const allPanes = panes();
    for (const p of allPanes) {
      if (p.focused) this.lastFocused[p.tab] = p.pane;
    }
    const item = (c, i) => {
      const tabPanes = allPanes.filter(p => p.tab === c.id);
      const activePane = tabPanes.find(p => p.focused) ?? tabPanes.find(p => p.pane === this.lastFocused[c.id]);
      const program = activePane?.program ?? tabPanes.find(p => p.program?.agent)?.program ?? tabPanes[0]?.program;
      const name = /^tb\d+$/.test(c.name) ? program?.name ?? "Terminal" : c.name;
      return h_flex().id(`tab-${c.id}`).h(29).px(10).gap(7).items_center().flex_none().text_size(retro ? 12.8 : 12.5)
        // A rename or status dot on this or an earlier tab can push the active one out.
        .when(i <= active, el => el.on_size_change((_size, cx) => { this.scroll.scroll_to_item(active); cx.notify(); }))
        // Square tabs. The prefix key armed (the prefix mod sets shared "prefix.armed"): the active
        // tab in herdr-pixel-layout's selected look, PREFIX outline and fill; its text stays.
        .border(2).border_color(c.active ? (prefix ? t.accent : t.border) : t.chrome).bg(c.active ? (prefix ? t.accent + "1f" : t.raised) : t.chrome).text_color(c.active ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = i; if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from !== null && from !== i) run("tab.move", { id: shown[from].id, index: space.tabs.findIndex(x => x.id === c.id) + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "retropet-tab-menu", kind: "popup", width: 220, props: { target: { id: c.id, space: space.id } } }); })
        .when(Boolean(program?.icon), el => el.child(program.tint ? svg(program.icon).size(14).text_color(t.muted) : image(program.icon).size(14)))
        .child(div().max_w(170).truncate().child(c.zoomed ? `${name} Z` : name))
        .when(c.status === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
        .when(c.status === "blocked" || c.status === "done", el => el.child(div().size(6).rounded(3).bg(t[c.status])))
        .when(c.active, el => el.child(div().id(`close-${c.id}`).text_color(t.dim).on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: c.id }); }).child(svg("mods/pane/close.svg").size(12))));
    };
    const root = layout(), sidebar = find(root, "sidebar"), w = window();
    // Old saved rails and a dragged-narrow sidebar can be smaller than the window buttons.
    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(10, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 10;
    const panel = find(root, "panel"), body = find(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    this.syncPanel(space, panel, body, enabled);
    const panelButton = (id, label, icon) => {
      const on = panel && !panel.hidden && body?.active === id;
      return h_flex().id(`panel-${id}`).h(26).px(8).gap(6).flex_none().items_center()
        .font_family(font).text_size(retro ? 16 : 12.5).line_height("16px")
        .border_2().border_color(on ? t.accent : t.chrome + "00").bg(on ? t.accent + "1f" : t.chrome).text_color(on ? t.foreground : t.muted)
        .hover(s => s.text_color(t.accent)).on_mouse_down("left", stop)
        .on_click(() => {
          if (on) run("layout.hide", { id: "panel" });
          else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
        }).child(svg(icon).size(14)).child(retro ? label.toUpperCase() : label);
    };
    return h_flex().size_full().min_w(0).px(10).pl(lightsPadding).gap(3).items_center().bg(t.chrome).border_b(1).border_color(t.border)
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel(e => { if (Math.abs(e.delta.y) >= 1) run(e.delta.y > 0 ? "tab.prev" : "tab.next"); })
      .when(sidebar?.hidden === true, el => el.child(button("sidebar-show", svg("mods/retropet-chrome/sidebar.svg").size(15),
        () => run("mod.open", { name: "retropet-sidebar-fold" })).tooltip("Show sidebar")))
      .child(h_flex().id("tab-scroll").flex_1().min_w(0).h_full().items_center().gap(3).overflow_x_scrollbar().track_scroll(this.scroll)
        .on_size_change((_size, cx) => { if (active >= 0) { this.scroll.scroll_to_item(active); cx.notify(); } })
        .children(shown.map(item)))
      .child(button("tab-new", "+", () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 })))
      .when(enabled.includes("files"), el => el.child(panelButton("files", "Files", "mods/files/file.svg")))
      .when(enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))
      .when(w?.buttons, el => el.child(button("minimize", w.platform === "windows" ? svg("mods/retropet-tabs/win-min.svg").size(16) : "−", () => run("window.minimize")))
        .child(button("maximize", w.platform === "windows" ? svg(`mods/retropet-tabs/${w.maximized ? "win-restore" : "win-max"}.svg`).size(16) : "□", () => run("window.maximize")))
        .child(button("close-window", w.platform === "windows" ? svg("mods/retropet-tabs/win-close.svg").size(16) : svg("mods/pane/close.svg").size(13), () => run("window.close"))));
  }
}

// Context menu for RetroPet tabs, adding "Move to space" (same machine only).
// Opened as a popup with props { target: { id, space } }.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, theme, keys, window, spaces, panes, setShared } from "herdr";

function sameMachineSpaces(sourceSpaceId) {
  const all = spaces();
  const src = all.find((s) => s.id === sourceSpaceId);
  if (!src) return [];
  const machine = src.machine ?? null;
  return all.filter((s) => s.id !== src.id && (s.machine ?? null) === machine);
}

function formatShortcut(raw, mac) {
  const labels = mac
    ? { control: "⌃", alt: "⌥", shift: "⇧", platform: "⌘", function: "Fn" }
    : { control: "Ctrl", alt: "Alt", shift: "⇧", platform: "Super", function: "Fn" };
  const modifier = new Map([
    ["ctrl", "control"], ["alt", "alt"], ["shift", "shift"], ["fn", "function"],
    ["cmd", "platform"], ["super", "platform"], ["win", "platform"],
    ["secondary", mac ? "platform" : "control"],
  ]);
  const keyLabels = new Map([...Object.entries(labels), ["escape", "Esc"], ["pageup", "Page Up"], ["pagedown", "Page Down"]]);
  const lowerAscii = (text) => text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());

  return (raw ?? "").split(/\p{White_Space}+/u).filter(Boolean).map((stroke) => {
    const parts = stroke.split("-");
    const held = new Set();
    let key;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const lower = lowerAscii(part);
      const mod = modifier.get(lower);
      if (mod) {
        held.add(mod);
      } else if (i === parts.length - 1) {
        if (/^[A-Z]$/.test(part)) held.add("shift");
        key = lower;
      } else if (parts[i + 1] === "" && stroke.endsWith("-")) {
        key = "-";
        break;
      } else if (parts[i + 1].length > 1 && parts[i + 1].startsWith(">")) {
        key = part;
        i++;
      } else {
        return stroke;
      }
    }
    if (key === undefined) {
      key = ["shift", "control", "alt", "platform", "function"].find((mod) => held.has(mod));
      if (key === undefined) return stroke;
      held.delete(key);
    }
    const first = [...key][0] ?? "";
    const label = keyLabels.get(key) ?? first.toUpperCase() + key.slice(first.length);
    return [...Object.keys(labels).filter((mod) => held.has(mod)).map((mod) => labels[mod]), label].join(mac ? "" : " ");
  }).join(", ");
}

function shortcut(name) {
  const k = keys().find((b) => b.section === "global" && b.action === name);
  return formatShortcut(k?.keys, window()?.platform === "macos");
}

function mainItems(tg, destinations) {
  const hasTerminals = panes().some((p) => p.tab === tg.id && p.terminal);
  return [
    { label: "Rename", command: "tab.rename", args: { id: tg.id }, icon: "square-pen" },
    { label: "New tab", command: "tab.new", args: { space: tg.space }, icon: "plus" },
    ...(hasTerminals && destinations.length > 0
      ? [{ label: "Move to space", action: "pick-space", icon: "layers", submenu: true }]
      : []),
    { label: "Close", command: "tab.close", args: { id: tg.id }, icon: "x", divider: true },
  ];
}

function spaceItems(destinations) {
  return [
    { label: "Move to space", action: "back", icon: "chevron-left" },
    ...destinations.map((s, idx) => ({
      label: s.name || s.folder || s.id,
      action: "move-to",
      spaceId: s.id,
      icon: "folder",
      hint: String((s.tabs ?? []).length),
      divider: idx === 0,
    })),
  ];
}

export default class TabMenu extends View {
  init(_props, cx) {
    this.at = 0;
    this.pickingSpace = false;
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  currentList() {
    const tg = props()?.target ?? {};
    const destinations = sameMachineSpaces(tg.space);
    return this.pickingSpace ? spaceItems(destinations) : mainItems(tg, destinations);
  }

  choose(i, cx) {
    const tg = props()?.target ?? {};
    const list = this.currentList();
    const it = list[i];
    if (!it) return;
    if (it.action === "pick-space") {
      this.pickingSpace = true;
      this.at = list.length > 0 ? 1 : 0;
      cx.notify();
      return;
    }
    if (it.action === "back") {
      this.pickingSpace = false;
      this.at = 0;
      cx.notify();
      return;
    }
    if (it.action === "move-to") {
      setShared("retropet.move_tab", { tabId: tg.id, targetSpaceId: it.spaceId });
      run("retropet-tabs.move_tab");
      closeOverlay(props()?.overlay);
      return;
    }
    closeOverlay(props()?.overlay);
    run(it.command, it.args);
  }

  render(cx) {
    const t = theme();
    const list = this.currentList();
    if (this.at >= list.length) this.at = Math.max(0, list.length - 1);
    return v_flex()
      .id("retropet-tab-menu")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(5)
      .bg(t.popover)
      .text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "down") this.at = (this.at + 1) % list.length;
        else if (e.key === "up") this.at = (this.at + list.length - 1) % list.length;
        else if (e.key === "right" && !this.pickingSpace && list[this.at]?.action === "pick-space") {
          this.pickingSpace = true;
          this.at = 1;
        } else if ((e.key === "left" || e.key === "backspace") && this.pickingSpace) {
          this.pickingSpace = false;
          this.at = 0;
        } else if (e.key === "enter") {
          this.choose(this.at, cx);
          return;
        } else if (e.key === "escape") {
          if (this.pickingSpace) {
            this.pickingSpace = false;
            this.at = 0;
          } else {
            closeOverlay(props()?.overlay);
            return;
          }
        } else {
          return;
        }
        cx.notify();
      })
      .children(
        list.map((it, i) =>
          v_flex()
            .when(Boolean(it.divider), (el) => el.child(div().mx(7).my(4).h(1).bg(t.border)))
            .child(
              h_flex()
                .id(`mi-${this.pickingSpace ? "sp" : "main"}-${i}`)
                .h(31)
                .px(8)
                .gap(9)
                .rounded(7)
                .items_center()
                .justify_between()
                .text_color(it.action === "back" ? t.muted : t.foreground)
                .when(i === this.at, (el) => el.bg(t.selected))
                .hover((s) => s.bg(t.hover))
                .on_click((_e, cx) => this.choose(i, cx))
                .child(svg(`mods/workspace-chrome/${it.icon}.svg`).size(14).flex_none().text_color(t.muted))
                .child(div().flex_1().min_w(0).truncate().child(it.label))
                .when(Boolean(it.submenu), (el) => el.child(svg("mods/workspace-chrome/chevron-right.svg").size(12).flex_none().text_color(t.dim)))
                .when(!it.submenu && Boolean(it.hint || it.command), (el) =>
                  el.child(div().text_size(11).text_color(t.dim).child(it.hint ?? shortcut(it.command))),
                ),
            ),
        ),
      );
  }
}

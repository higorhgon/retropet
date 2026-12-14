// Modified from Herdr's shipped mod (Apache License 2.0, see LICENSE).
import { View, div, image, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { theme, run, props, window, updates, layout, settings, layoutOptions, keys, openOverlay, spaces } from "herdr";

const PX = "PxPlus IBM VGA 8x16";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

function paletteHint(mac) {
  const binding = keys().find((key) => key.section === "global" && key.action === "app.palette")?.keys;
  const modifiers = mac
    ? { cmd: "⌘", ctrl: "⌃", shift: "⇧", alt: "⌥", secondary: "⌘" }
    : { cmd: "Super", super: "Super", ctrl: "Ctrl", shift: "⇧", alt: "Alt", secondary: "Ctrl" };
  return binding?.split(/\s+/u).map((stroke) => {
    const parts = stroke.endsWith("--") ? [...stroke.slice(0, -2).split("-"), "-"] : stroke.split("-");
    return parts.map((part) => modifiers[part] ?? part.toUpperCase()).join(mac ? "" : " ");
  }).join(", ");
}

export default class WorkspaceChrome extends View {
  button(id, label, action) {
    const t = theme();
    return div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(label);
  }
  render() {
    const retro = layoutOptions().layout_font !== "default";
    const font = retro ? PX : settings().ui_font_family;
    const t = theme();
    const width = find(layout(), "sidebar")?.size?.px ?? 268;
    const collapsed = width < 160;
    if (props()?.footer) {
      const machine = spaces().find(space => space.active)?.machine;
      const label = machine ?? "This computer";
      const icon = svg(`mods/workspace-chrome/${machine ? "server" : "monitor"}.svg`).size(14).flex_none();
      const openMachines = () => openOverlay({ mod: "sheet-side", kind: "popup", width: 220, height: 320, props: { menu: "machines" } });
      const { app, mode } = updates();
      const settingsButton = this.button("settings", svg("mods/retropet-chrome/settings.svg").size(14), () => run("app.settings"))
        .relative().tooltip("Settings")
        .when(Boolean(app.ready || (app.available && !(mode === "auto" && app.downloading))), el => el.child(
          div().absolute().top(3).right(3).size(5).rounded(retro ? 0 : 3).bg(t.accent)));
      const machinesButton = collapsed ? this.button("machine", icon, openMachines).w(22).tooltip(label)
        : h_flex().id("machine").h(28).min_w(0).px(6).gap(7).items_center().rounded(retro ? 0 : 7)
          .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().on_click(openMachines)
          .child(icon)
          .child(div().min_w(0).truncate().font_family(font).text_size(retro ? 16 : 12.5).line_height("16px").child(retro ? label.toUpperCase() : label))
          .child(svg("mods/workspace-chrome/chevron-down.svg").size(12).flex_none());
      return h_flex().size_full().items_center().bg(t.chrome).border_t(1).border_color(t.border)
        .when(collapsed, el => el.justify_center())
        .when(!collapsed, el => el.px(8).justify_between())
        .child(machinesButton).child(settingsButton.when(collapsed, el => el.w(22)));
    }
    const mac = window()?.platform === "macos";
    const hint = paletteHint(mac);
    return h_flex().size_full().bg(t.chrome).pl(collapsed ? 6 : 10).pr(8).gap(4).items_center()
      .when(mac && !window()?.fullscreen && !collapsed, el => el.pl(76))
      .when(!collapsed, el => el.child(h_flex().id("search").h(28).flex_1().min_w(0).items_center().px(8).gap(7).rounded(retro ? 0 : 7)
        .bg(t.hover).text_color(t.dim).hover(s => s.bg(t.selected).text_color(t.foreground)).cursor_pointer()
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => run("app.palette"))
        .child(image("frame/welcome/herdr.png").size(16).rounded(4).flex_none())
        .child(div().flex_1().min_w(0).truncate().font_family(font).text_size(retro ? 16 : 12.5).child(retro ? "SEARCH OR RUN" : "Search or run"))
        .when(Boolean(hint) && width >= (mac ? 275 : 210), row => row.child(div().flex_none().text_size(11).child(hint)))))
      // On the macOS rail the traffic lights fill the row; the agents list's » unfolds it.
      .when(!(collapsed && mac), el => el.child(this.button("sidebar-toggle",
        svg("mods/retropet-chrome/sidebar.svg").size(15), () => run("mod.open", { name: "retropet-sidebar-fold" }))));
  }
}

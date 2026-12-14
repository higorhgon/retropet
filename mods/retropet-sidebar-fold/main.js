// The sidebar button and prefix + b open this invisible popup for one toggle.

import { View, div } from "gpui-kit";
import { run, layout, layoutOptions, props, closeOverlay, shared, setShared, window } from "herdr";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class SidebarFold extends View {
  init(_props, cx) {
    const sidebar = find(layout(), "sidebar");
    if (sidebar) {
      const width = sidebar.size?.px ?? 268;
      const narrow = width < 160;
      const collapsed = sidebar.hidden || narrow;
      setShared("sidebar.collapsed", !collapsed);
      if (collapsed) {
        if (narrow) run("layout.resize", { id: "sidebar", px: shared("sidebar.width") ?? 268 });
        if (sidebar.hidden) run("layout.show", { id: "sidebar" });
      } else {
        setShared("sidebar.width", width);
        if (layoutOptions().sidebar_button === "hide") run("layout.hide", { id: "sidebar" });
        else run("layout.resize", { id: "sidebar", px: window()?.platform === "macos" ? 76 : 44 });
      }
    }
    cx.spawn(async () => closeOverlay(props()?.overlay));
  }

  render() {
    return div();
  }
}

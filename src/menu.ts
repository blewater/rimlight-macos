import { Menu, shell } from "electron";

const ORIGINAL_GAME = "https://claude.ai/artifact/2thuyLYPwWowLF42xUBX9o";

export function installMenu(): void {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: "appMenu" },
      // Player and room names are typed into text fields, which lose copy and
      // paste on macOS when no Edit menu exists.
      { role: "editMenu" },
      { label: "View", submenu: [{ role: "togglefullscreen" }] },
      { role: "windowMenu" },
      {
        role: "help",
        submenu: [
          { label: "The Original RIMLIGHT", click: () => void shell.openExternal(ORIGINAL_GAME) },
        ],
      },
    ]),
  );
}

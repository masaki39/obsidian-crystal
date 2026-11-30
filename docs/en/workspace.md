**English** | [日本語](../ja/workspace.md)

# Workspace

Tools for the Obsidian window itself: a translucent window you can toggle, focus commands that move between panes and into the sidebars, sidebars that hide when the window is narrow, and a status bar you can reorder or trim.

[← Back to the documentation index](README.md)

## Requirements

- Desktop Obsidian. Window opacity uses the desktop window API, and sidebar auto-hide only runs on desktop.

## Quick setup

1. Set **Window opacity** in **Settings → Crystal → General**, for example to 0.9.
2. Assign hotkeys to **Workspace: Toggle window opacity**, **Workspace: Focus left pane**, and **Workspace: Focus right pane**.
3. Optional: turn on **Hide left sidebar** and/or **Hide right sidebar** in **Settings → Crystal → General → Hide sidebars when narrow**. If you use the [Hide Sidebars on Window Resize](https://github.com/NomarCub/obsidian-hide-sidebars-when-narrow) plugin, disable it first so the two don't fight.
4. Optional: arrange the status bar in **Settings → Crystal → Status bar**.

## Commands

| Command | What it does |
|---|---|
| `Workspace: Toggle window opacity` | Switches between fully opaque (1.0) and your last translucent value (0.9 the first time). |
| `Workspace: Focus left pane` | Moves focus to the pane on the left. At the edge of the main area, it continues into the left sidebar. From the right sidebar, it goes back to the main area. |
| `Workspace: Focus right pane` | The same, toward the right. |
| `Workspace: Open home page` | Opens the note set as **Home page** in the current tab (`Space h` with the Vim leader). |

## Settings

**Settings → Crystal → General**

| Setting | Default | Description |
|---|---|---|
| **Home page** | (empty) | Note opened by **Workspace: Open home page**: a note name like `Home` (resolved like a link) or a path like `Notes/Home.md`. |
| **Window opacity** | 1.0 | Opacity of the Obsidian window, from 0.5 to 1.0. It's reset to 1.0 when the plugin is disabled. |

**Settings → Crystal → General**: **Hide sidebars when narrow**

| Setting | Default | Description |
|---|---|---|
| **Hide left sidebar** | Off | Closes the left sidebar when the window gets narrower than **Left sidebar threshold**. |
| **Left sidebar threshold** | 1000 | Window width in pixels. |
| **Hide right sidebar** | Off | Closes the right sidebar when the window gets narrower than **Right sidebar threshold**. |
| **Right sidebar threshold** | 1300 | Window width in pixels. |
| **Show sidebars again** | On | Opens a sidebar hidden this way again when the window gets wider than its threshold. |
| **Also reopen sidebars closed by hand** | Off | When the window gets wider, also opens a sidebar you closed yourself before it got narrow. |

**Settings → Crystal → Status bar**

| Setting | Default | Description |
|---|---|---|
| Item list | (unchanged) | Every status bar item that's been detected, including items from other plugins and core features. Use **↑**/**↓** to reorder an item and the eye button to hide or show it. |
| **Rescan** | — | Looks for status bar items again, for example after another plugin loads. |
| **Reset to default** | — | Clears your order and hidden items. |

## Examples

**Hide sidebars when narrow** with both sidebars on (left 1000, right 1300) and **Show sidebars again** on:

| Window width | Left sidebar | Right sidebar |
|---|---|---|
| 1300px or more | Open | Open |
| 1000–1299px | Open | Closed |
| Under 1000px | Closed | Closed |

How focus moves:

```mermaid
flowchart LR
  L[Left sidebar] <-- "Focus left / right pane" --> M1[Main pane 1]
  M1 <--> M2[Main pane 2]
  M2 <-- "Focus right / left pane" --> R[Right sidebar]
```

## Notes and troubleshooting

- **A status bar item is missing from the list**:
  - Items only show up once the plugin that owns them has loaded. Open the vault fully, then select **Rescan**.
  - Items that are already hidden somewhere else (by their own plugin, a core setting, or a CSS snippet) can't be detected.
- **An item says "not loaded"**: it was saved in your order, but its plugin isn't loaded right now.
- Window opacity has no effect on mobile.
- **Hide sidebars when narrow** acts only when the window crosses a threshold (and once at startup, when it only closes sidebars). A sidebar you open or close by hand stays that way until the window is resized across its threshold again.
- **A sidebar opened with Focus left/right pane while the window is narrow** closes again when you move focus back to the main area.
- The width is the main window's. Pop-out windows don't affect the sidebars.

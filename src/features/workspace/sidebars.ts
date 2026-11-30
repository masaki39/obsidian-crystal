import type { Workspace, WorkspaceMobileDrawer, WorkspaceSidedock } from 'obsidian';

/** Which sidebar. Shared by the focus commands and auto-hide. */
export type SidebarSide = 'left' | 'right';

export type Sidebar = WorkspaceSidedock | WorkspaceMobileDrawer;

export function sidebarOf(workspace: Workspace, side: SidebarSide): Sidebar {
	return side === 'left' ? workspace.leftSplit : workspace.rightSplit;
}

/** Which sidebar the leaf's root is, if any. */
export function sidebarSideOf(workspace: Workspace, root: unknown): SidebarSide | null {
	if (!root) return null;
	if (root === workspace.leftSplit) return 'left';
	if (root === workspace.rightSplit) return 'right';
	return null;
}

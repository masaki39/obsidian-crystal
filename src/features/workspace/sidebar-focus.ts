import type { App, Plugin, WorkspaceLeaf, WorkspaceParent } from 'obsidian';
import { type SidebarSide, sidebarOf, sidebarSideOf } from './sidebars';

type Direction = SidebarSide;

/** The part of auto-hide the focus commands need (see `SidebarAutoHideService`). */
interface SidebarAutoHide {
	isNarrow(side: SidebarSide): boolean;
}

const CORE_FOCUS_COMMAND: Record<Direction, string> = {
	left: 'editor:focus-left',
	right: 'editor:focus-right',
};

/**
 * Obsidian's core "Focus on pane to the left/right" commands (editor:focus-left
 * / editor:focus-right) only move between panes inside the main editor area —
 * the left/right sidebars are never a reachable target, and there's no way
 * back either. These commands wrap the core ones so left/right focus feels
 * like a single continuous chain instead of two separate concepts:
 *
 * - In the main area, defer to the core command first. If it didn't actually
 *   move focus (i.e. we're already at the outer edge), continue on into the
 *   matching sidebar.
 * - In a sidebar, focus toward the main area moves back into it; focus away
 *   from the main area (further out than the sidebar) is a no-op.
 * - Entering a sidebar that auto-hide closed opens it; leaving it again while
 *   the window is still too narrow closes it, so it stays hidden.
 */
export class SidebarFocusCommands {
	/** Sidebars these commands expanded (they were collapsed when focus moved in). */
	private openedByFocus = new Set<SidebarSide>();

	constructor(private app: App, private plugin: Plugin, private autoHide?: SidebarAutoHide) {}

	private async focusDirection(direction: Direction) {
		const { workspace } = this.app;
		const leaf = workspace.activeLeaf;
		const side = sidebarSideOf(workspace, leaf?.getRoot());

		if (side) {
			const backToMain = side !== direction;
			if (backToMain) {
				await this.focusRoot(workspace.rootSplit);
				const openedByFocus = this.openedByFocus.delete(side);
				if (openedByFocus && this.autoHide?.isNarrow(side)) sidebarOf(workspace, side).collapse();
			}
			// Otherwise there's nothing further out than the sidebar; no-op.
			return;
		}

		// In the main area: let the core command try first.
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		(this.app as any).commands.executeCommandById(CORE_FOCUS_COMMAND[direction]);
		if (workspace.activeLeaf && workspace.activeLeaf !== leaf) return;

		// Focus didn't move: we're at the outer edge. Continue into the sidebar.
		const sidebar = sidebarOf(workspace, direction);
		const wasCollapsed = !!sidebar?.collapsed;
		if (await this.focusRoot(sidebar) && wasCollapsed) this.openedByFocus.add(direction);
		else if (!wasCollapsed) this.openedByFocus.delete(direction);
	}

	/** Focus the most recent leaf under `root`; false if there is none. */
	private async focusRoot(root: WorkspaceParent | undefined): Promise<boolean> {
		if (!root) return false;
		const { workspace } = this.app;
		const leaf: WorkspaceLeaf | null = workspace.getMostRecentLeaf(root);
		if (!leaf) return false;
		await workspace.revealLeaf(leaf);
		workspace.setActiveLeaf(leaf, { focus: true });
		return true;
	}

	onload() {
		this.plugin.addCommand({
			id: 'crystal-focus-left',
			name: 'Workspace: Focus left pane',
			icon: 'panel-left',
			callback: () => this.focusDirection('left'),
		});

		this.plugin.addCommand({
			id: 'crystal-focus-right',
			name: 'Workspace: Focus right pane',
			icon: 'panel-right',
			callback: () => this.focusDirection('right'),
		});
	}
}

/** What auto-hide remembers about one sidebar between resizes. */
export interface SidebarAutoHideState {
	/** Whether the window was narrower than the threshold last time; null before the first check. */
	wasNarrow: boolean | null;
	/** Auto-hide collapsed the sidebar (as opposed to the user). */
	autoCollapsed: boolean;
}

export interface SidebarAutoHideInput {
	windowWidth: number;
	/** Collapse below this window width (px). */
	minWidth: number;
	collapsed: boolean;
	/** Open the sidebar again when the window widens past the threshold. */
	reopen: boolean;
	/** ...even if the user collapsed it, not auto-hide. */
	reopenManual: boolean;
}

export type SidebarAutoHideAction = 'collapse' | 'expand' | null;

export const INITIAL_SIDEBAR_STATE: SidebarAutoHideState = { wasNarrow: null, autoCollapsed: false };

/**
 * Decide what to do with one sidebar after a resize. It only acts when the
 * window crosses the threshold (or on the first check, when it only
 * collapses), so a sidebar opened or closed by hand stays that way until the
 * window is resized across the threshold again.
 */
export function decideSidebarAction(
	input: SidebarAutoHideInput,
	state: SidebarAutoHideState,
): { action: SidebarAutoHideAction; state: SidebarAutoHideState } {
	const narrow = input.windowWidth < input.minWidth;
	if (narrow) {
		if (state.wasNarrow !== true && !input.collapsed) {
			return { action: 'collapse', state: { wasNarrow: true, autoCollapsed: true } };
		}
		// Seen open while narrow: the user opened it, so a later close is theirs.
		return { action: null, state: { wasNarrow: true, autoCollapsed: input.collapsed && state.autoCollapsed } };
	}

	const widened = state.wasNarrow === true;
	const next: SidebarAutoHideState = { wasNarrow: false, autoCollapsed: false };
	if (widened && input.collapsed && input.reopen && (state.autoCollapsed || input.reopenManual)) {
		return { action: 'expand', state: next };
	}
	return { action: null, state: widened ? next : { ...state, wasNarrow: false } };
}

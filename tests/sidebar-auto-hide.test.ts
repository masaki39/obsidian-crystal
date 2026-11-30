import { type SidebarAutoHideInput, type SidebarAutoHideState, INITIAL_SIDEBAR_STATE, decideSidebarAction } from '../src/features/workspace/sidebar-auto-hide-logic';

const base: Omit<SidebarAutoHideInput, 'windowWidth' | 'collapsed'> = { minWidth: 1000, reopen: true, reopenManual: false };

/** Feed a sequence of (width, collapsed) checks, collecting the actions. */
function run(steps: [number, boolean][], options: Partial<SidebarAutoHideInput> = {}) {
	let state: SidebarAutoHideState = { ...INITIAL_SIDEBAR_STATE };
	return steps.map(([windowWidth, collapsed]) => {
		const result = decideSidebarAction({ ...base, ...options, windowWidth, collapsed }, state);
		state = result.state;
		return result.action;
	});
}

describe('decideSidebarAction', () => {
	it('collapses an open sidebar on the first check when narrow, but never opens one', () => {
		expect(run([[800, false]])).toEqual(['collapse']);
		expect(run([[1200, true]])).toEqual([null]);
	});

	it('collapses when crossing below and reopens when crossing back', () => {
		expect(run([[1200, false], [900, false], [1100, true]])).toEqual([null, 'collapse', 'expand']);
	});

	it('acts only on crossings, so manual changes stick', () => {
		// Opened by hand while narrow: further narrow resizes leave it open.
		expect(run([[1200, false], [900, false], [850, false]])).toEqual([null, 'collapse', null]);
		// Closed by hand while wide: wide resizes leave it closed.
		expect(run([[1200, false], [1300, true]])).toEqual([null, null]);
	});

	it('does not reopen when reopen is off', () => {
		expect(run([[1200, false], [900, false], [1100, true]], { reopen: false })).toEqual([null, 'collapse', null]);
	});

	it('reopens a sidebar closed by hand only with reopenManual', () => {
		const steps: [number, boolean][] = [[1200, true], [900, true], [1100, true]];
		expect(run(steps)).toEqual([null, null, null]);
		expect(run(steps, { reopenManual: true })).toEqual([null, null, 'expand']);
	});

	it('treats a sidebar reopened while narrow as the user\'s', () => {
		// Auto-collapsed, opened by hand (seen open on a resize), then closed by hand.
		expect(run([[1200, false], [900, false], [850, false], [1100, true]])).toEqual([null, 'collapse', null, null]);
	});

	it('does nothing when already in the target state', () => {
		expect(run([[1200, false], [900, true], [1100, false]])).toEqual([null, null, null]);
	});
});

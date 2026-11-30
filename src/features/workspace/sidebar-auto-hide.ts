import { type App, Platform, type Plugin, debounce } from 'obsidian';
import type { CrystalPluginSettings } from '../../settings';
import { type SidebarAutoHideState, INITIAL_SIDEBAR_STATE, decideSidebarAction } from './sidebar-auto-hide-logic';
import { type SidebarSide, sidebarOf } from './sidebars';

const RESIZE_DEBOUNCE_MS = 100;
const SIDES: SidebarSide[] = ['left', 'right'];

/**
 * Collapses each sidebar when the window gets narrower than its threshold,
 * and (optionally) opens it again when the window widens past it.
 * Acts only when a threshold is crossed; see `decideSidebarAction`.
 * Desktop only: on mobile the sidebars are drawers that start closed anyway.
 */
export class SidebarAutoHideService {
	private states: Record<SidebarSide, SidebarAutoHideState> = { left: { ...INITIAL_SIDEBAR_STATE }, right: { ...INITIAL_SIDEBAR_STATE } };
	/** The settings that affect this feature, to re-check only when one of them changes. */
	private signature = '';
	private readonly onResize = debounce(() => this.evaluate(), RESIZE_DEBOUNCE_MS, true);

	constructor(private app: App, private plugin: Plugin, private settings: CrystalPluginSettings) {}

	onload() {
		if (!Platform.isDesktop) return;
		this.signature = this.settingsSignature();
		this.plugin.registerDomEvent(window, 'resize', () => this.onResize());
		this.plugin.register(() => this.onResize.cancel());
		this.app.workspace.onLayoutReady(() => this.evaluate());
	}

	updateSettings(settings: CrystalPluginSettings) {
		this.settings = settings;
		const signature = this.settingsSignature();
		if (signature === this.signature) return;
		this.signature = signature;
		// Start over so new thresholds apply right away (collapse only; nothing is opened).
		this.resetStates();
		if (Platform.isDesktop && this.app.workspace.layoutReady) this.evaluate();
	}

	/** True while auto-hide keeps this sidebar closed because the window is too narrow. */
	isNarrow(side: SidebarSide): boolean {
		const { enabled, minWidth } = this.rule(side);
		return Platform.isDesktop && enabled && window.innerWidth < minWidth;
	}

	private rule(side: SidebarSide): { enabled: boolean; minWidth: number } {
		const s = this.settings;
		return side === 'left'
			? { enabled: s.sidebarAutoHideLeft, minWidth: s.sidebarAutoHideLeftWidth }
			: { enabled: s.sidebarAutoHideRight, minWidth: s.sidebarAutoHideRightWidth };
	}

	private evaluate() {
		const { workspace } = this.app;
		for (const side of SIDES) {
			const { enabled, minWidth } = this.rule(side);
			const sidebar = sidebarOf(workspace, side);
			if (!enabled || !sidebar) {
				this.states[side] = { ...INITIAL_SIDEBAR_STATE };
				continue;
			}
			const { action, state } = decideSidebarAction({
				windowWidth: window.innerWidth,
				minWidth,
				collapsed: sidebar.collapsed,
				reopen: this.settings.sidebarAutoHideReopen,
				reopenManual: this.settings.sidebarAutoHideReopenManual,
			}, this.states[side]);
			this.states[side] = state;
			if (action === 'collapse') sidebar.collapse();
			else if (action === 'expand') sidebar.expand();
		}
	}

	/** Forget which side of the thresholds the window was on (but not who collapsed what). */
	private resetStates() {
		for (const side of SIDES) this.states[side] = { ...this.states[side], wasNarrow: null };
	}

	private settingsSignature(): string {
		const s = this.settings;
		return JSON.stringify([
			s.sidebarAutoHideLeft, s.sidebarAutoHideLeftWidth, s.sidebarAutoHideRight, s.sidebarAutoHideRightWidth,
			s.sidebarAutoHideReopen, s.sidebarAutoHideReopenManual,
		]);
	}
}

import type { Setting } from 'obsidian';
import type { CrystalPluginHost } from '../../types';
import { addSetting, settingGroup, toggleSetting } from '../components';
import { DEFAULT_SETTINGS } from '../defaults';
import type { CrystalPluginSettings } from '../types';

type NumberKey = 'sidebarAutoHideLeftWidth' | 'sidebarAutoHideRightWidth';
type ToggleKey = 'sidebarAutoHideLeft' | 'sidebarAutoHideRight';

/** "Hide sidebars when narrow" (see `SidebarAutoHideService`), shown in General. */
export function renderSidebarAutoHideSettings(containerEl: HTMLElement, plugin: CrystalPluginHost) {
	const group = settingGroup(containerEl, 'Hide sidebars when narrow');
	const dependents: { setting: Setting; enabled: () => boolean }[] = [];
	const settings = (): CrystalPluginSettings => plugin.settings;
	const refresh = () => dependents.forEach(({ setting, enabled }) => setting.setDisabled(!enabled()));
	const anyOn = () => settings().sidebarAutoHideLeft || settings().sidebarAutoHideRight;

	const sideSettings = (label: string, toggleKey: ToggleKey, widthKey: NumberKey) => {
		addSetting(group, setting => setting
			.setName(`Hide ${label} sidebar`)
			.setDesc(`Close the ${label} sidebar when the window gets narrower than the width below.`)
			.addToggle(toggle => toggle
				.setValue(settings()[toggleKey])
				.onChange(async (value) => {
					settings()[toggleKey] = value;
					await plugin.saveSettings();
					refresh();
				})));
		const width = addSetting(group, setting => setting
			.setName(`${label[0].toUpperCase()}${label.slice(1)} sidebar threshold`)
			.setDesc('Window width in pixels.')
			.addText(text => {
				text.setPlaceholder(String(DEFAULT_SETTINGS[widthKey]))
					.setValue(String(settings()[widthKey]));
				text.inputEl.type = 'number';
				// Apply on Enter or when the field loses focus, not on every keystroke,
				// so half-typed values don't open or close sidebars.
				text.inputEl.addEventListener('change', async () => {
					const parsed = parseInt(text.getValue(), 10);
					if (!Number.isFinite(parsed) || parsed <= 0) {
						text.setValue(String(settings()[widthKey]));
						return;
					}
					settings()[widthKey] = parsed;
					await plugin.saveSettings();
				});
			}));
		dependents.push({ setting: width, enabled: () => settings()[toggleKey] });
	};

	sideSettings('left', 'sidebarAutoHideLeft', 'sidebarAutoHideLeftWidth');
	sideSettings('right', 'sidebarAutoHideRight', 'sidebarAutoHideRightWidth');

	const reopen = addSetting(group, setting => setting
		.setName('Show sidebars again')
		.setDesc('Open a hidden sidebar again when the window gets wider than its threshold.')
		.addToggle(toggle => toggle
			.setValue(settings().sidebarAutoHideReopen)
			.onChange(async (value) => {
				settings().sidebarAutoHideReopen = value;
				await plugin.saveSettings();
				refresh();
			})));
	dependents.push({ setting: reopen, enabled: anyOn });

	const reopenManual = toggleSetting(group, plugin, 'Also reopen sidebars closed by hand', 'When the window gets wider, also open a sidebar you closed yourself, not only ones hidden automatically.', 'sidebarAutoHideReopenManual');
	dependents.push({ setting: reopenManual, enabled: () => anyOn() && settings().sidebarAutoHideReopen });

	refresh();
}

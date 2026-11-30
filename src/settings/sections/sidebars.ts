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
					.setValue(String(settings()[widthKey]))
					.onChange(async (value) => {
						const parsed = parseInt(value, 10);
						settings()[widthKey] = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_SETTINGS[widthKey];
						await plugin.saveSettings();
					});
				text.inputEl.type = 'number';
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

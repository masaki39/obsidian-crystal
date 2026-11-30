import type { App, Setting } from 'obsidian';
import type { CrystalPluginHost } from '../../types';
import { addSetting, settingGroup, toggleSetting } from '../components';
import { renderVimSettings } from './vim';

export function renderEditorSection(containerEl: HTMLElement, app: App, plugin: CrystalPluginHost) {
	const autoBullet = settingGroup(containerEl);

	const triggers: Setting[] = [];
	const refreshTriggers = () => triggers.forEach(setting => setting.setDisabled(!plugin.settings.autoBulletEnabled));

	addSetting(autoBullet, setting => setting
		.setName('Auto bullet')
		.setDesc('Turn a space typed at the start of a line into a "- " bullet, like Cosense. Skipped in frontmatter, code and math blocks, headings, quotes, tables and existing lists. Disable the Auto Bullet plugin if you use it, or bullets are added twice.')
		.addToggle(toggle => toggle
			.setValue(plugin.settings.autoBulletEnabled)
			.onChange(async (value) => {
				plugin.settings.autoBulletEnabled = value;
				await plugin.saveSettings();
				refreshTriggers();
			})));

	triggers.push(
		toggleSetting(autoBullet, plugin, 'Half-width space', 'Trigger auto bullet with a half-width space.', 'autoBulletHalfWidthSpace'),
		toggleSetting(autoBullet, plugin, 'Full-width space', 'Trigger auto bullet with a full-width space (e.g. Space with a Japanese IME on).', 'autoBulletFullWidthSpace'),
		toggleSetting(autoBullet, plugin, 'Tab', 'Trigger auto bullet with Tab. Tab on an existing list item still indents it.', 'autoBulletTab'),
	);
	refreshTriggers();

	const linkTitle = settingGroup(containerEl, 'Link titles');
	const linkTitleOptions: Setting[] = [];
	const refreshLinkTitleOptions = () => linkTitleOptions.forEach(setting => setting.setDisabled(!plugin.settings.autoLinkTitleEnabled));

	addSetting(linkTitle, setting => setting
		.setName('Auto link title')
		.setDesc('Paste or drop a URL to insert [page title](URL). The page is downloaded from its own site to read the title. With text selected, the selection becomes the title. Not applied to image URLs, code, existing links, or Shift+paste. Disable the Auto Link Title plugin if you use it.')
		.addToggle(toggle => toggle
			.setValue(plugin.settings.autoLinkTitleEnabled)
			.onChange(async (value) => {
				plugin.settings.autoLinkTitleEnabled = value;
				await plugin.saveSettings();
				refreshLinkTitleOptions();
			})));

	linkTitleOptions.push(
		toggleSetting(linkTitle, plugin, 'Remove site name', 'Drop the site name from titles, e.g. "Release notes | Example" becomes "Release notes". Uses the name the page declares (og:site_name).', 'autoLinkTitleRemoveSiteName'),
	);
	refreshLinkTitleOptions();

	renderVimSettings(containerEl, app, plugin);
}

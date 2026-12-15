import type { App } from 'obsidian';
import type { CrystalPluginHost } from '../../types';
import { addSetting, addVerifyButton, modelSetting, secretSetting, settingGroup, textSetting } from '../components';
import { verifyGeminiKey, verifyOllama, verifyOpenAIKey } from '../verifiers';

const OPENAI_MODELS = ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol', 'gpt-6.3-astra'];
const GEMINI_MODELS = [
	'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-4-neon', 'gemini-4-hydrogen',
	'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemma-4-31b-it', 'gemma-4-26b-a4b-it',
];

export function renderAiSection(containerEl: HTMLElement, app: App, plugin: CrystalPluginHost) {
	const general = settingGroup(containerEl);
	addSetting(general, setting => setting
		.setName('AI provider')
		.setDesc('Provider used by the AI editor commands.')
		.addDropdown(dropdown => dropdown
			.addOption('openai', 'OpenAI')
			.addOption('gemini', 'Gemini')
			.addOption('ollama', 'Ollama (local)')
			.setValue(plugin.settings.aiProvider)
			.onChange(async (value) => {
				plugin.settings.aiProvider = value as 'gemini' | 'openai' | 'ollama';
				await plugin.saveSettings();
			})));

	const openai = settingGroup(containerEl, 'OpenAI');
	addVerifyButton(
		secretSetting(openai, plugin, 'API key', 'Your OpenAI API key.', 'sk-…', 'OpenAIAPIKey'),
		() => verifyOpenAIKey(plugin.settings.OpenAIAPIKey)
	);
	modelSetting(openai, plugin, 'OpenAI model to use.', 'OpenAIModel', OPENAI_MODELS);

	const gemini = settingGroup(containerEl, 'Gemini');
	addVerifyButton(
		secretSetting(gemini, plugin, 'API key', 'Your Gemini API key.', 'AIza…', 'GeminiAPIKey'),
		() => verifyGeminiKey(plugin.settings.GeminiAPIKey)
	);
	modelSetting(gemini, plugin, 'Gemini model to use.', 'GeminiModel', GEMINI_MODELS);

	const ollama = settingGroup(containerEl, 'Ollama');
	addVerifyButton(
		textSetting(ollama, plugin, 'Base URL', 'Base URL of your local Ollama server. Runs fully offline; no data leaves your machine.', 'OllamaBaseUrl', 'http://localhost:11434'),
		() => verifyOllama(plugin.settings.OllamaBaseUrl)
	);
	textSetting(ollama, plugin, 'Model', 'Name of a model already pulled with `ollama pull` (e.g. llama3.1, gemma3, qwen2.5).', 'OllamaModel', 'llama3.1');
}

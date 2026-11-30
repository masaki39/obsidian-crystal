import { Editor, MarkdownView, Notice } from 'obsidian';
import { AI_KEY_MISSING_NOTICE, type AIService } from './ai-service';
import { getPureTextFromLine } from './line-text';
import { STALE_EDITOR_NOTICE, snapshotLine } from '../../shared/editor-snapshot';

export async function grammarCheckCurrentLine(ai: AIService, editor: Editor, view: MarkdownView): Promise<void> {
	if (!ai.isAvailable()) {
		new Notice(AI_KEY_MISSING_NOTICE);
		return;
	}

	const cursor = editor.getCursor();
	const currentLine = cursor.line;
	const currentLineText = editor.getLine(currentLine);

	if (!currentLineText.trim()) {
		new Notice('⚠️ Current line is empty; nothing to check');
		return;
	}

	// インデント部分を抽出（先頭の空白、タブ、リストマーカーなど）
	const indentMatch = currentLineText.match(/^(\s*(?:[-*+]\s+|\d+\.\s+|>\s*)*)/);
	const indent = indentMatch ? indentMatch[1] : '';
	const pureText = await getPureTextFromLine(currentLineText);

	if (!pureText.trim()) {
		new Notice('⚠️ No text to check');
		return;
	}

	try {
		new Notice('⏳ Checking grammar…');

		const prompt = `以下のテキストの文法をチェックして、より自然で正しい文に校正してください。言語は変更せず、日本語の場合は日本語のまま、英語の場合は英語のまま校正してください。校正結果のみを出力し、余計な説明は含めないでください。

${pureText}`;

		const snapshot = snapshotLine(editor, view, currentLine);
		const correctedText = await ai.generateText(prompt);
		const range = snapshot.resolve();
		if (!range) {
			new Notice(STALE_EDITOR_NOTICE);
			return;
		}

		// インデントを保持して校正結果を適用
		const finalText = indent + correctedText;
		editor.replaceRange(finalText, range.from, range.to);

		new Notice(`✅ Grammar checked: ${correctedText}`);

	} catch (error) {
		console.error('Error checking grammar:', error);
		new Notice(`❌ Grammar check failed: ${error.message}`);
	}
}

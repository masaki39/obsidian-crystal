// Pure check for "Auto link title": where in a note pasting a URL must stay a
// plain URL instead of becoming `[title](url)`.

const FENCE = /^\s*(?:>\s*)*(`{3,}|~{3,})/;

/** True if `lineIndex` lies inside frontmatter (the opening `---` block). */
function inFrontmatter(lines: string[], lineIndex: number): boolean {
	if (lines[0]?.trim() !== '---') return false;
	for (let i = 1; i < lines.length; i++) {
		if (lines[i].trim() === '---' || lines[i].trim() === '...') return lineIndex <= i;
	}
	return true;
}

/** True if `lineIndex` lies inside a fenced code block (``` or ~~~). */
function inCodeBlock(lines: string[], lineIndex: number): boolean {
	let open: string | null = null;
	for (let i = 0; i < lineIndex; i++) {
		const fence = lines[i].match(FENCE)?.[1];
		if (!fence) continue;
		if (open === null) open = fence;
		else if (fence[0] === open[0] && fence.length >= open.length) open = null;
	}
	return open !== null;
}

/**
 * True if a URL inserted at `offset` in `text` must be left as is:
 * frontmatter, code blocks and inline code, the `(…)` of a Markdown link,
 * an `<…>` autolink, a reference definition, a wikilink, or an HTML attribute.
 */
export function isUrlOnlyContext(text: string, offset: number): boolean {
	const before = text.slice(0, offset);
	const lines = before.split('\n');
	const lineIndex = lines.length - 1;
	const lineBefore = lines[lineIndex];
	const allLines = text.split('\n');

	if (inFrontmatter(allLines, lineIndex)) return true;
	if (inCodeBlock(allLines, lineIndex)) return true;
	// Inline code: an odd number of backticks before the cursor on this line.
	if ((lineBefore.match(/`/g)?.length ?? 0) % 2 === 1) return true;
	// Inside the target of `[text](…` or `![alt](…`.
	if (/\]\([^)]*$/.test(lineBefore)) return true;
	// `<https://…>` autolink, or an HTML attribute value such as `href="…`.
	if (/[<"'=]$/.test(lineBefore)) return true;
	// Reference definition `[id]: …`.
	if (/^\s*\[[^\]]+\]:\s*$/.test(lineBefore)) return true;
	// Inside an unclosed wikilink `[[…`.
	if (/\[\[[^\]]*$/.test(lineBefore)) return true;
	return false;
}

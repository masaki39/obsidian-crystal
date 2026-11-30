/**
 * Quote a value as a single POSIX shell word. Everything inside single quotes
 * is literal, so `$(...)`, backticks, `"` and spaces in file names or settings
 * can't be interpreted by the shell. A `'` is written as `'\''`.
 */
export function shellQuote(value: string): string {
	return `'${value.replace(/'/g, `'\\''`)}'`;
}

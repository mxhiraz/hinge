/** Console formatting helpers shared by the CLI scripts. */

export const HR = "=".repeat(80);

/** Print a boxed banner: an HR line, the title, optional detail lines, an HR. */
export function banner(title: string, lines: string[] = []): void {
  console.log(`\n${HR}`);
  console.log(title);
  for (const line of lines) console.log(line);
  console.log(`${HR}\n`);
}

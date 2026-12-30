import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '../..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');

describe('self-hosted font', () => {
  it('is not loaded from Google', () => {
    for (const file of ['index.html', 'src/styles/fonts.css']) {
      expect(read(file), file).not.toMatch(/googleapis|gstatic/);
    }
  });

  it('declares the latin and latin-ext files with every weight used', () => {
    const css = read('src/styles/fonts.css');

    expect(css).toContain('open-sans-latin.woff2');
    expect(css).toContain('open-sans-latin-ext.woff2');
    expect(css.match(/font-weight: 300 800;/g)).toHaveLength(2);
    expect(css.match(/font-display: swap;/g)).toHaveLength(2);
  });

  it('ships the license next to the font files', () => {
    expect(read('src/assets/fonts/OFL.txt')).toContain('SIL OPEN FONT LICENSE');
  });
});

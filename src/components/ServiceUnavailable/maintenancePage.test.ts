import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAINTENANCE_MESSAGE } from './messages';

const root = join(__dirname, '../../..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');

// The page is plain HTML: the words are compared after the line breaks that
// Prettier adds inside a paragraph are collapsed.
const html = read('maintenance.html').replace(/\s+/g, ' ');

describe('maintenance.html', () => {
  it('says the same as the ServiceUnavailable component', () => {
    expect(html).toContain(`>${MAINTENANCE_MESSAGE.eyebrow}<`);
    expect(html).toContain(`>${MAINTENANCE_MESSAGE.title}<`);
    expect(html).toContain(MAINTENANCE_MESSAGE.text);
    expect(html).toContain(`>${MAINTENANCE_MESSAGE.note}<`);
  });

  it('has a language, one heading and a main landmark', () => {
    expect(html).toContain('<html lang="en">');
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html.match(/<main[ >]/g)).toHaveLength(1);
  });

  it('is kept out of the search engines', () => {
    expect(html).toContain('<meta name="robots" content="noindex" />');
  });

  it('has no script, no inline style and no request outside our origin', () => {
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/\sstyle=/i);
    expect(html).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
  });

  it('is never cached by the browser', () => {
    const { headers } = JSON.parse(read('vercel.json'));
    const rule = headers.find(
      (entry: { source: string }) => entry.source === '/maintenance.html',
    );

    expect(rule.headers).toContainEqual({
      key: 'Cache-Control',
      value: 'no-store',
    });
  });
});

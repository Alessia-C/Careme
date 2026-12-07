import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// vitest returns an empty string for ?raw CSS imports, so read the file from
// the project root (npm test runs there).
const tokensCss = readFileSync('src/styles/tokens.css', 'utf8');

// Contrast checks against the colour tokens in tokens.css (WCAG 2.2 AA).
// Values are read from the file, so a change to a token is tested too.

type Rgb = [number, number, number];

function tokenHex(name: string): string {
  const match = tokensCss.match(
    new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6,8});`),
  );
  if (!match) throw new Error(`Token --${name} not found in tokens.css`);
  return match[1];
}

function parseHex(hex: string): { rgb: Rgb; alpha: number } {
  const digits = hex.slice(1);
  const channel = (start: number) =>
    parseInt(digits.slice(start, start + 2), 16);
  const alpha = digits.length === 8 ? channel(6) / 255 : 1;
  return { rgb: [channel(0), channel(2), channel(4)], alpha };
}

// Composes a (possibly transparent) colour over an opaque background.
function resolve(hex: string, background: Rgb): Rgb {
  const { rgb, alpha } = parseHex(hex);
  return rgb.map((c, i) => alpha * c + (1 - alpha) * background[i]) as Rgb;
}

function luminance([r, g, b]: Rgb): number {
  const linear = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(foreground: string, background: string): number {
  const white: Rgb = [255, 255, 255];
  const bg = resolve(background, white);
  const fg = resolve(foreground, bg);
  const [light, dark] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

const WHITE = '#ffffff';
const GREY_100 = tokenHex('color-grey-100');

describe('text contrast (WCAG 1.4.3, 4.5:1)', () => {
  it.each([
    [
      'grey-900 on white (secondary text, links, descriptions)',
      tokenHex('color-grey-900'),
      WHITE,
    ],
    [
      'grey-900 on grey-100 (secondary text on grey surfaces)',
      tokenHex('color-grey-900'),
      GREY_100,
    ],
    [
      'black-60 on white (labels, placeholders, helper text)',
      tokenHex('color-black-60'),
      WHITE,
    ],
    ['black-60 on grey-100', tokenHex('color-black-60'), GREY_100],
    ['red-800 on white (field error text)', tokenHex('color-red-800'), WHITE],
    [
      'green-800 on white (success text, requirement met)',
      tokenHex('color-green-800'),
      WHITE,
    ],
    ['white on red-800 (error button)', WHITE, tokenHex('color-red-800')],
    ['white on red-900 (error button hover)', WHITE, tokenHex('color-red-900')],
    ['white on grey-900 (secondary button)', WHITE, tokenHex('color-grey-900')],
    [
      'white on primary-action (primary button)',
      WHITE,
      tokenHex('color-primary-action'),
    ],
    [
      'white on primary-action-hover (primary button hover)',
      WHITE,
      tokenHex('color-primary-action-hover'),
    ],
    [
      'white on primary-action-press (primary button pressed)',
      WHITE,
      tokenHex('color-primary-action-press'),
    ],
  ])('%s', (_label, foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('non-text contrast (WCAG 1.4.11, 3:1)', () => {
  it.each([
    ['black-60 control border on white', tokenHex('color-black-60'), WHITE],
    ['red-600 error border on white', tokenHex('color-red-600'), WHITE],
    ['green-600 success border on white', tokenHex('color-green-600'), WHITE],
    [
      'primary-900 focus outline on white',
      tokenHex('color-primary-900'),
      WHITE,
    ],
    [
      'grey-900 focus outline on white (secondary button)',
      tokenHex('color-grey-900'),
      WHITE,
    ],
    [
      'red-900 focus outline on white (error button)',
      tokenHex('color-red-900'),
      WHITE,
    ],
  ])('%s', (_label, foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(3);
  });
});

import { expect, it } from 'vitest';

it('fails on purpose to check that ci-success fails (#310)', () => {
  expect(1).toBe(2);
});

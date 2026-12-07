// The relative path is intentional: it must reach the same module as the alias,
// so both styles can live side by side.
import { focusOnMount as relativeFocusOnMount } from './focusOnMount';
import { focusOnMount } from '@/lib/focusOnMount';
import { PASSWORD_MIN_LENGTH } from '@shared/validation';

vi.mock('@/lib/focusOnMount', () => ({ focusOnMount: vi.fn() }));

describe('import aliases', () => {
  it('resolves @shared/ to the shared folder', () => {
    expect(PASSWORD_MIN_LENGTH).toBeGreaterThan(0);
  });

  it('lets vi.mock replace a module through @/', () => {
    expect(vi.isMockFunction(focusOnMount)).toBe(true);
  });

  it('resolves @/ and a relative path to the same module', () => {
    expect(relativeFocusOnMount).toBe(focusOnMount);
  });
});

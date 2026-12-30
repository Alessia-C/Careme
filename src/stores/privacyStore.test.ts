import { beforeEach, describe, expect, it } from 'vitest';
import usePrivacyStore from './privacyStore';

describe('privacyStore', () => {
  beforeEach(() => usePrivacyStore.setState({ isOpen: false }));

  it('starts closed', () => {
    expect(usePrivacyStore.getState().isOpen).toBe(false);
  });

  it('opens and closes the policy', () => {
    usePrivacyStore.getState().open();
    expect(usePrivacyStore.getState().isOpen).toBe(true);

    usePrivacyStore.getState().close();
    expect(usePrivacyStore.getState().isOpen).toBe(false);
  });
});

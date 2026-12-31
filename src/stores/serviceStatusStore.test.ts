import { beforeEach, describe, expect, it } from 'vitest';
import useServiceStatusStore from './serviceStatusStore';

describe('serviceStatusStore', () => {
  beforeEach(() => useServiceStatusStore.setState({ isUnavailable: false }));

  it('starts available', () => {
    expect(useServiceStatusStore.getState().isUnavailable).toBe(false);
  });

  it('flags the service as unavailable', () => {
    useServiceStatusStore.getState().markUnavailable();

    expect(useServiceStatusStore.getState().isUnavailable).toBe(true);
  });
});

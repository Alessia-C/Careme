import useAuthStore, { selectIsAuthenticated } from './authStore';
import { describe, it, expect, beforeEach } from 'vitest';

beforeEach(() => {
  useAuthStore.setState({ user: null, role: null, restoreStatus: 'pending' });
});

describe('authStore', () => {
  it('should set the session correctly', () => {
    const user = {
      id: 'user-1',
      email: 'test@example.com',
      firstName: 'Jane',
      lastName: 'Doe',
    };
    const role = 'user';
    useAuthStore.getState().setSession(user, role);

    const state = useAuthStore.getState();
    expect(state.user).toEqual(user);
    expect(state.role).toEqual(role);
  });

  it('should clear the session correctly', () => {
    const user = {
      id: 'user-1',
      email: 'test@example.com',
      firstName: 'Jane',
      lastName: 'Doe',
    };
    const role = 'user';
    useAuthStore.getState().setSession(user, role);

    useAuthStore.getState().clearSession();

    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.role).toBeNull();
  });

  it('should keep the session expiry and drop it on clear', () => {
    const user = {
      id: 'user-1',
      email: 'test@example.com',
      firstName: 'Jane',
      lastName: 'Doe',
    };
    useAuthStore.getState().setSession(user, 'user', 1790000000);
    expect(useAuthStore.getState().expiresAt).toBe(1790000000);

    useAuthStore.getState().setExpiresAt(1790003600);
    expect(useAuthStore.getState().expiresAt).toBe(1790003600);

    useAuthStore.getState().clearSession();
    expect(useAuthStore.getState().expiresAt).toBeNull();
  });

  it('should derive isAuthenticated from the user in the store', () => {
    const user = {
      id: 'user-1',
      email: 'test@example.com',
      firstName: 'Jane',
      lastName: 'Doe',
    };
    const role = 'user';
    useAuthStore.getState().setSession(user, role);

    expect(selectIsAuthenticated(useAuthStore.getState())).toBe(true);

    useAuthStore.getState().clearSession();

    expect(selectIsAuthenticated(useAuthStore.getState())).toBe(false);
  });

  it('should start with the session restore pending', () => {
    expect(useAuthStore.getState().restoreStatus).toBe('pending');
  });

  it('should not go back to pending when the session is cleared', () => {
    useAuthStore.getState().setRestoreStatus('restored');

    useAuthStore.getState().clearSession();

    expect(useAuthStore.getState().restoreStatus).toBe('restored');
  });

  it('should update only the names of the user, keeping the rest', () => {
    const user = {
      id: 'user-1',
      email: 'test@example.com',
      firstName: 'Jane',
      lastName: 'Doe',
    };
    useAuthStore.getState().setSession(user, 'user', 1790000000);

    useAuthStore.getState().updateUserNames('Janet', 'Roe');

    const state = useAuthStore.getState();
    expect(state.user).toEqual({
      ...user,
      firstName: 'Janet',
      lastName: 'Roe',
    });
    expect(state.role).toBe('user');
    expect(state.expiresAt).toBe(1790000000);
  });

  it('should not pause the renewal of the session by default, and should pause and resume it', () => {
    expect(useAuthStore.getState().isRefreshPaused).toBe(false);

    useAuthStore.getState().setRefreshPaused(true);
    expect(useAuthStore.getState().isRefreshPaused).toBe(true);

    useAuthStore.getState().setRefreshPaused(false);
    expect(useAuthStore.getState().isRefreshPaused).toBe(false);
  });

  it('should not create a user when updating the names without a session', () => {
    useAuthStore.getState().updateUserNames('Janet', 'Roe');

    expect(useAuthStore.getState().user).toBeNull();
  });
});

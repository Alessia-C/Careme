import { create } from 'zustand';

// Set when the API or Supabase is down (502, 503 or 504, including the 503 of
// MAINTENANCE_MODE). A store, not an error thrown to a boundary: React Query
// does not throw by default, and the failing call can be anywhere in the tree.
// RootLayout reads it and shows the unavailable page instead of the app.
// There is no way back on purpose: the user reloads when the site is up again.
interface ServiceStatusState {
  isUnavailable: boolean;
  markUnavailable: () => void;
}

const useServiceStatusStore = create<ServiceStatusState>((set) => ({
  isUnavailable: false,
  markUnavailable: () => set({ isUnavailable: true }),
}));

export default useServiceStatusStore;

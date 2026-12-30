import { create } from 'zustand';

// One modal for the whole app (mounted in RootLayout), opened from the signup
// form, the footers and the profile drawer. A store, not local state: the
// drawer is itself a dialog, and a dialog inside another would let its events
// reach the outer one (see ProfileDrawer).
interface PrivacyState {
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

const usePrivacyStore = create<PrivacyState>((set) => ({
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}));

export default usePrivacyStore;

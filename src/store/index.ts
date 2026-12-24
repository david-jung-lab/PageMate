import { create } from 'zustand';
import { queryClient } from '@/lib/queryClient';
import { storage } from '@/lib/storage';
import type { AuthUser } from '@/features/auth/types';

interface AuthState {
  accessToken: string | null;
  isAuthenticated: boolean;
  isHydrated: boolean;
  user: AuthUser | null;
  setAuth: (accessToken: string, refreshToken: string, user: AuthUser) => Promise<void>;
  updateAccessToken: (accessToken: string) => Promise<void>;
  clearAuth: () => Promise<void>;
  hydrate: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  isAuthenticated: false,
  isHydrated: false,
  user: null,

  setAuth: async (accessToken, refreshToken, user) => {
    await Promise.all([
      storage.setAccessToken(accessToken),
      storage.setRefreshToken(refreshToken),
      storage.setUser(user),
    ]);
    // 앞서 쓰던 계정의 목록이 새 계정에 보이지 않게 비운다
    queryClient.clear();
    set({ accessToken, isAuthenticated: true, user });
  },

  updateAccessToken: async (accessToken) => {
    await storage.setAccessToken(accessToken);
    set({ accessToken });
  },

  clearAuth: async () => {
    await storage.clearTokens();
    queryClient.clear();
    set({ accessToken: null, isAuthenticated: false, user: null });
  },

  hydrate: async () => {
    const [accessToken, user] = await Promise.all([
      storage.getAccessToken(),
      storage.getUser(),
    ]);
    if (accessToken) {
      set({ accessToken, isAuthenticated: true, isHydrated: true, user: user ?? null });
    } else {
      set({ isHydrated: true });
    }
  },
}));

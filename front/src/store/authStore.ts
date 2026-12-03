import { create } from "zustand";
import { persist } from "zustand/middleware";
import api from "../services/api";
import type { AuthUser, Role } from "../types";

type User = AuthUser;

interface AuthState {
  user: User | null;
  token: string | null;
  /** Perfil ativo: só as funções dele ficam disponíveis (o backend confere) */
  activeRole: Role;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  switchRole: (role: Role) => void;
  /** Troca de senha encerra as outras sessões e devolve um token novo para esta */
  setToken: (token: string) => void;
  logout: () => void;
}

// Usuário, token e perfil ativo são persistidos para sobreviver ao recarregar a página
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      activeRole: "AGENTE",
      isAuthenticated: false,

      login: async (email, password) => {
        const response = await api.post("/login", { email, password });
        const { user, token } = response.data;
        set({
          user,
          token,
          isAuthenticated: true,
          // Todo usuário entra como Agente e troca de perfil quando precisar
          activeRole: "AGENTE",
        });
      },

      switchRole: (role: Role) => set({ activeRole: role }),

      setToken: (token: string) => set({ token }),

      logout: () => set({ user: null, token: null, isAuthenticated: false, activeRole: "AGENTE" }),
    }),
    {
      name: "sdp_auth",
      // Sessões de versões anteriores (sem a lista de perfis do novo modelo) são descartadas
      merge: (persisted, current) => {
        const p = persisted as Partial<AuthState> | undefined;
        return p?.token && p?.user && "coordCourseId" in p.user ? { ...current, ...p } : current;
      },
    },
  ),
);

// Remove a chave antiga usada antes da persistência completa
localStorage.removeItem("sdp_token");

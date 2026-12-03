import axios from "axios";
import { useAuthStore } from "../store/authStore";

const api = axios.create({
  // Defina VITE_API_URL no .env do frontend (ex.: https://servidor/api)
  baseURL: import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:3000/api" : "/api"),
  headers: {
    "Content-Type": "application/json",
  },
});

// Anexa o token e o perfil ativo (o backend só aceita um perfil que o usuário possua)
api.interceptors.request.use((config) => {
  const { token, activeRole } = useAuthStore.getState();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
    config.headers["X-Perfil"] = activeRole;
  }
  return config;
});

// Sessão expirada/inválida: encerra a sessão e volta para o login
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isLoginCall = error.config?.url?.endsWith("/login");
    if (error.response?.status === 401 && !isLoginCall && useAuthStore.getState().token) {
      useAuthStore.getState().logout();
      window.location.href = "/";
    }
    console.error("[API Error]:", error.response?.data || error.message);
    return Promise.reject(error);
  },
);

export default api;

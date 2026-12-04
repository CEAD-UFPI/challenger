import {
  BookOpen,
  Banknote,
  Briefcase,
  Building2,
  ChevronDown,
  FileCheck,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Plane,
  Target,
  User,
  BarChart3,
  HelpCircle,
  Contact,
  ListChecks,
  UserCog,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { cn, initials, roleLabel } from "../lib/utils";
import { useAuthStore } from "../store/authStore";
import type { Role } from "../types";
import { Logo } from "./ui";

interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  /** Perfis ativos que veem o item */
  roles: Role[] | "ALL";
  end?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const GESTAO: Role[] = ["ADMIN", "FINANCEIRO", "DIRECAO", "COORDENACAO"];
const CADASTROS: Role[] = ["ADMIN", "FINANCEIRO"];

// Menu por perfil ativo (regras em lib/permissions.ts)
const NAV: NavGroup[] = [
  {
    title: "Visão geral",
    items: [{ label: "Painel", path: "/app", icon: LayoutDashboard, roles: "ALL", end: true }],
  },
  {
    title: "Movimentações",
    items: [
      { label: "Solicitações", path: "/app/solicitacoes", icon: Plane, roles: [...GESTAO, "FADEX"] },
      { label: "Relatórios de viagem", path: "/app/relatorios", icon: FileCheck, roles: "ALL" },
      { label: "Agentes", path: "/app/cadastros/agentes", icon: Users, roles: GESTAO },
    ],
  },
  {
    title: "Qualidade",
    items: [
      { label: "Indicadores de erros", path: "/app/indicadores", icon: BarChart3, roles: GESTAO },
      { label: "Erros frequentes", path: "/app/erros-frequentes", icon: HelpCircle, roles: "ALL" },
    ],
  },
  {
    title: "Cadastros",
    items: [
      { label: "Projetos", path: "/app/cadastros/projetos", icon: Briefcase, roles: [...CADASTROS, "DIRECAO", "FADEX", "COORDENACAO"] },
      { label: "Cursos", path: "/app/cadastros/cursos", icon: GraduationCap, roles: CADASTROS },
      { label: "Polos", path: "/app/cadastros/destinos", icon: MapPin, roles: CADASTROS },
      { label: "Cargos", path: "/app/cadastros/cargos", icon: Contact, roles: CADASTROS },
      { label: "Tipos de diária", path: "/app/cadastros/tipos-diaria", icon: Banknote, roles: CADASTROS },
      { label: "Tipos de erro", path: "/app/cadastros/tipos-erro", icon: ListChecks, roles: CADASTROS },
      { label: "Bancos", path: "/app/cadastros/bancos", icon: Building2, roles: CADASTROS },
      { label: "Objetivos", path: "/app/cadastros/objetivos", icon: Target, roles: CADASTROS },
      { label: "Coordenações", path: "/app/cadastros/solicitantes", icon: UserCog, roles: ["ADMIN"] },
    ],
  },
  {
    title: "Minha conta",
    items: [
      { label: "Meu perfil", path: "/app/perfil", icon: User, roles: "ALL" },
      { label: "Tutoriais", path: "/app/tutoriais", icon: BookOpen, roles: "ALL" },
    ],
  },
];

export default function Layout() {
  const { user, activeRole, switchRole, logout } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const groups = useMemo(
    () =>
      NAV.map((g) => ({
        ...g,
        items: g.items.filter((i) => i.roles === "ALL" || i.roles.includes(activeRole)),
      })).filter((g) => g.items.length > 0),
    [activeRole],
  );

  // Trocar de perfil muda o que a pessoa pode fazer: volta ao painel do novo perfil
  const changeRole = (role: Role) => {
    switchRole(role);
    navigate("/app");
  };

  // Título da seção atual para a barra superior
  const current = useMemo(() => {
    let best: { group: string; item: NavItem } | null = null;
    for (const g of NAV) {
      for (const item of g.items) {
        const match = item.end
          ? location.pathname === item.path
          : location.pathname === item.path || location.pathname.startsWith(item.path + "/");
        if (match && (!best || item.path.length > best.item.path.length)) best = { group: g.title, item };
      }
    }
    return best;
  }, [location.pathname]);

  useEffect(() => setDrawerOpen(false), [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const displayName = user?.name || user?.username || "Usuário";
  const roles = user?.roles ?? [];

  const sidebar = (
    <div className="relative flex h-full flex-col overflow-hidden bg-brand-900 text-brand-50">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: "radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)",
          backgroundSize: "18px 18px",
          maskImage: "linear-gradient(to bottom, black, transparent 45%)",
          WebkitMaskImage: "linear-gradient(to bottom, black, transparent 45%)",
        }}
      />
      <div className="relative flex h-16 shrink-0 items-center px-5">
        <Logo tone="light" size={34} />
      </div>

      <nav aria-label="Navegação principal" className="relative flex-1 space-y-6 overflow-y-auto px-3 pb-6 pt-4">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-brand-300">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] font-medium transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-300 focus-visible:ring-offset-0",
                        isActive
                          ? "bg-white/[0.09] text-white"
                          : "text-brand-100/85 hover:bg-white/[0.05] hover:text-white",
                      )
                    }>
                    {({ isActive }) => (
                      <>
                        <span
                          aria-hidden
                          className={cn(
                            "absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-accent-400 transition-opacity",
                            isActive ? "opacity-100" : "opacity-0",
                          )}
                        />
                        <item.icon
                          size={17}
                          aria-hidden
                          className={cn(isActive ? "text-accent-300" : "text-brand-300 group-hover:text-brand-100")}
                        />
                        {item.label}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="relative border-t border-white/10 px-5 py-4 text-[11px] leading-relaxed text-brand-300">
        Centro de Educação Aberta e a Distância
        <br />
        Universidade Federal do Piauí
      </div>
    </div>
  );

  return (
    <div className="flex h-full bg-ink-50">
      <a
        href="#conteudo"
        className="sr-only z-[70] rounded-md bg-white px-4 py-2 font-semibold text-brand-800 shadow-pop focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Pular para o conteúdo
      </a>

      <aside className="hidden w-[264px] shrink-0 lg:block">{sidebar}</aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div
            className="absolute inset-0 animate-fade-in bg-ink-950/50"
            onClick={() => setDrawerOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] animate-slide-in-left shadow-pop">
            {sidebar}
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Fechar menu"
              autoFocus
              className="absolute right-3 top-4 rounded-md p-2 text-brand-100 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-300">
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-ink-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir menu"
            aria-expanded={drawerOpen}
            className="-ml-1 rounded-md p-2 text-ink-700 hover:bg-ink-100 lg:hidden">
            <Menu size={20} />
          </button>

          <div className="min-w-0 flex-1">
            {current && (
              <p className="truncate text-sm">
                <span className="hidden text-ink-500 sm:inline">{current.group}</span>
                <span className="mx-2 hidden text-ink-300 sm:inline" aria-hidden>
                  /
                </span>
                <span className="font-semibold text-ink-900">{current.item.label}</span>
              </p>
            )}
          </div>

          {roles.length > 1 && (
            <label className="hidden items-center gap-2 text-sm md:flex">
              <span className="text-ink-500">Perfil ativo</span>
              <span className="relative">
                <select
                  value={activeRole}
                  onChange={(e) => changeRole(e.target.value as Role)}
                  className="h-9 appearance-none rounded-lg border border-ink-300 bg-white pl-3 pr-8 text-sm font-semibold text-ink-900 hover:border-ink-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/30">
                  {roles.map((r) => (
                    <option key={r} value={r}>
                      {roleLabel(r)}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={15}
                  aria-hidden
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-500"
                />
              </span>
            </label>
          )}

          <UserMenu
            name={displayName}
            email={user?.email}
            roleText={roleLabel(activeRole || roles[0] || "AGENTE")}
            roles={roles}
            activeRole={activeRole}
            onSwitchRole={changeRole}
            onProfile={() => navigate("/app/perfil")}
            onLogout={handleLogout}
          />
        </header>

        <main id="conteudo" tabIndex={-1} className="flex-1 overflow-y-auto focus:outline-none">
          <div
            key={location.pathname}
            className="mx-auto w-full max-w-7xl animate-fade-up px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

interface UserMenuProps {
  name: string;
  email?: string;
  roleText: string;
  roles: Role[];
  activeRole: Role;
  onSwitchRole: (role: Role) => void;
  onProfile: () => void;
  onLogout: () => void;
}

function UserMenu({
  name,
  email,
  roleText,
  roles,
  activeRole,
  onSwitchRole,
  onProfile,
  onLogout,
}: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const items = Array.from(
          menuRef.current?.querySelectorAll<HTMLElement>("[role=menuitem],[role=menuitemradio]") ?? [],
        );
        const idx = items.indexOf(document.activeElement as HTMLElement);
        const next = e.key === "ArrowDown" ? (idx + 1) % items.length : (idx - 1 + items.length) % items.length;
        items[next]?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    requestAnimationFrame(() =>
      menuRef.current?.querySelector<HTMLElement>("[role=menuitem],[role=menuitemradio]")?.focus(),
    );
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const itemClass =
    "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-ink-800 hover:bg-ink-100 focus:bg-ink-100 focus:outline-none";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-lg py-1.5 pl-1.5 pr-2 hover:bg-ink-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
        <span
          className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800"
          aria-hidden>
          {initials(name)}
        </span>
        <span className="hidden min-w-0 flex-col items-start text-left leading-tight sm:flex">
          <span className="max-w-[160px] truncate text-sm font-semibold text-ink-900">{name}</span>
          <span className="text-xs text-ink-500">
            {roleText}
            
          </span>
        </span>
        <ChevronDown size={15} className="text-ink-500" aria-hidden />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Menu do usuário"
          className="absolute right-0 top-full z-50 mt-2 w-64 animate-scale-in rounded-xl border border-ink-200 bg-white p-1.5 shadow-pop">
          <div className="px-3 pb-2.5 pt-2">
            <p className="truncate text-sm font-semibold text-ink-900">{name}</p>
            {email && <p className="truncate text-xs text-ink-500">{email}</p>}
          </div>

          {roles.length > 1 && (
            <div className="border-t border-ink-100 py-1.5">
              <p className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">
                Atuar como
              </p>
              {roles.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="menuitemradio"
                  aria-checked={r === activeRole}
                  onClick={() => {
                    onSwitchRole(r);
                    setOpen(false);
                  }}
                  className={itemClass}>
                  <span
                    aria-hidden
                    className={cn(
                      "h-2 w-2 rounded-full border",
                      r === activeRole ? "border-brand-700 bg-brand-700" : "border-ink-400",
                    )}
                  />
                  {roleLabel(r)}
                </button>
              ))}
            </div>
          )}

          <div className="border-t border-ink-100 pt-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onProfile();
              }}
              className={itemClass}>
              <User size={16} className="text-ink-500" aria-hidden /> Meu perfil
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={onLogout}
              className={cn(itemClass, "text-red-800 hover:bg-red-50 focus:bg-red-50")}>
              <LogOut size={16} aria-hidden /> Sair do sistema
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

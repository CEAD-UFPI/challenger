import { Building2, GraduationCap, MapPin, Target } from "lucide-react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useAuthStore } from "./store/authStore";

import GenericCadastro from "./components/GenericCadastro";
import Layout from "./components/Layout";
import { ConfirmHost, Toaster } from "./components/ui";
import Agents from "./pages/Cadastros/Agents";
import Cadastro from "./pages/Cadastro";
import Tutoriais from "./pages/Tutoriais";
import CompleteProfile from "./pages/Cadastros/CompleteProfile";
import DailyValues from "./pages/Cadastros/DailyValues";
import Profile from "./pages/Cadastros/Profile";
import Projects from "./pages/Cadastros/Projects";
import Solicitants from "./pages/Cadastros/Solicitants";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import NewSolicitation from "./pages/Movimentacoes/NewSolicitation";
import Solicitations from "./pages/Movimentacoes/Solicitations";
import ErrosFrequentes from "./pages/ErrosFrequentes";
import IndicadoresErros from "./pages/IndicadoresErros";
import MyReports from "./pages/MyReports";
import Cargos from "./pages/Cadastros/Cargos";
import TiposErro from "./pages/Cadastros/TiposErro";
import type { Role } from "./types";
import ResetPassword from "./pages/ResetPassword";

function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/" replace />;
  return children;
}

// Telas restritas ao perfil ativo (o backend também confere cada requisição)
function RoleRoute({ roles, children }: { roles: Role[]; children: JSX.Element }) {
  const { activeRole } = useAuthStore();
  return roles.includes(activeRole) ? children : <Navigate to="/app" replace />;
}

const GESTAO: Role[] = ["ADMIN", "FINANCEIRO", "DIRECAO", "COORDENACAO"];
const CADASTROS: Role[] = ["ADMIN", "FINANCEIRO"];
const guard = (roles: Role[], el: JSX.Element) => <RoleRoute roles={roles}>{el}</RoleRoute>;

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/cadastro" element={<Cadastro />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/completar-registo" element={<CompleteProfile />} />
        <Route
          path="/app"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }>
          <Route index element={<Dashboard />} />
          <Route path="perfil" element={<Profile />} />
          <Route path="tutoriais" element={<Tutoriais />} />

          <Route path="solicitacoes" element={guard([...GESTAO, "FADEX"], <Solicitations />)} />
          <Route path="solicitacoes/nova" element={guard(["COORDENACAO", "ADMIN"], <NewSolicitation />)} />
          <Route path="solicitacoes/:id/editar" element={guard(["COORDENACAO", "ADMIN"], <NewSolicitation />)} />

          <Route path="relatorios" element={<MyReports />} />
          <Route path="indicadores" element={guard(GESTAO, <IndicadoresErros />)} />
          <Route path="erros-frequentes" element={<ErrosFrequentes />} />

          <Route path="cadastros/agentes" element={guard(GESTAO, <Agents />)} />
          <Route path="cadastros/projetos" element={guard([...CADASTROS, "DIRECAO", "FADEX", "COORDENACAO"], <Projects />)} />
          <Route path="cadastros/tipos-diaria" element={guard(CADASTROS, <DailyValues />)} />
          <Route path="cadastros/cargos" element={guard(CADASTROS, <Cargos />)} />
          <Route path="cadastros/tipos-erro" element={guard(CADASTROS, <TiposErro />)} />
          <Route path="cadastros/solicitantes" element={guard(["ADMIN"], <Solicitants />)} />

          <Route
            path="cadastros/bancos"
            element={
              guard(
                CADASTROS,
<GenericCadastro
                key="bancos"
                title="Bancos"
                description="Instituições financeiras disponíveis para os dados bancários dos agentes."
                endpoint="bancos"
                fieldName="nome"
                label="Nome do banco"
                icon={<Building2 size={22} />}
              />
              )
            }
          />
          <Route
            path="cadastros/cursos"
            element={
              guard(
                CADASTROS,
<GenericCadastro
                key="cursos"
                title="Cursos"
                description="Cursos e departamentos aos quais usuários e projetos se vinculam."
                endpoint="cursos"
                fieldName="nome"
                label="Nome do curso"
                icon={<GraduationCap size={22} />}
              />
              )
            }
          />
          <Route
            path="cadastros/destinos"
            element={
              guard(
                CADASTROS,
<GenericCadastro
                key="destinos"
                title="Polos"
                description="Cidades usadas como origem e destino das viagens."
                endpoint="destinos"
                fieldName="nome"
                label="Polo (cidade – UF)"
                icon={<MapPin size={22} />}
              />
              )
            }
          />
          <Route
            path="cadastros/objetivos"
            element={
              guard(
                CADASTROS,
<GenericCadastro
                key="objetivos"
                title="Objetivos"
                description="Finalidades possíveis para uma solicitação de viagem."
                endpoint="objetivos"
                fieldName="objetivo"
                label="Descrição do objetivo"
                icon={<Target size={22} />}
              />
              )
            }
          />
        </Route>
      </Routes>
      <Toaster />
      <ConfirmHost />
    </BrowserRouter>
  );
}

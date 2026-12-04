# Challenger — Sistema de Diárias e Passagens (CEAD/UFPI)

Gestão de solicitações de diárias e passagens do CEAD/UFPI.

Todo usuário é **Agente**; Coordenação, Direção, Financeiro, FADEX e Admin são perfis que ele
ativa trocando de perfil (só as funções do perfil ativo ficam disponíveis).

- **Cadastro:** qualquer pessoa se cadastra em `/cadastro` (sempre como Agente) e aguarda a chancela:
  Admin, Financeiro e Direção liberam qualquer cadastro; a Coordenação, só os do seu curso.
- **Solicitação:** Coordenação lança → Direção dá o aval (ou devolve) → Financeiro dá o aval final
  (ciclo de correções com a Coordenação) → relatórios liberados aos agentes.
- **Prestação de contas:** Agente envia → Coordenação confere → FADEX confere → o Ok da FADEX
  desconta o valor do projeto.
- **Devoluções** são classificadas por tipo de erro e alimentam os indicadores e a página de erros frequentes.

As regras de cada perfil (o que faz e o que vê) estão em `back/src/lib/permissions.ts`.

| Pasta | Conteúdo |
|---|---|
| `back/` | API REST — Node.js, Express 5, Prisma, PostgreSQL |
| `front/` | SPA — React 18, Vite, Tailwind, Zustand |
| `docs/INSTALACAO.md` | **Roteiro de instalação** (banco de dados e aplicação) |
| `docker-compose.yml` | PostgreSQL para desenvolvimento |

Veja [docs/INSTALACAO.md](docs/INSTALACAO.md) para instalar.

/*
 * Seed de DEMONSTRAÇÃO — popula um banco vazio com dados realistas em todas as etapas.
 *
 * As movimentações passam pela API real (login, perfis, fluxo, uploads), então
 * históricos, tipos de erro, descontos nos projetos e indicadores são exatamente
 * os que o sistema geraria em uso. No fim, as datas são espalhadas no passado.
 *
 * Uso (banco de desenvolvimento/homologação, recém-migrado):
 *   npm run db:seed:demo
 * Senha de todos os usuários: DEMO_PASSWORD (padrão 123456).
 */
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import request from "supertest";
import { app } from "../src/app";

if (process.env.NODE_ENV === "production") {
  console.error("❌ O seed de demonstração não roda com NODE_ENV=production.");
  process.exit(1);
}

const prisma = new PrismaClient();
const PASSWORD = process.env.DEMO_PASSWORD || "123456";
const PDF = Buffer.from("%PDF-1.4\n% Comprovante de demonstracao\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n");
const DAY = 86_400_000;

type Session = { Authorization: string; "X-Perfil": Role };
const api = () => request(app);

const ok = async (label: string, req: Promise<request.Response>) => {
  const res = await req;
  if (res.status >= 400) throw new Error(`${label}: HTTP ${res.status} — ${res.text}`);
  return res.body;
};

const login = async (email: string, role: Role = "AGENTE"): Promise<Session> => {
  const body = await ok(`login ${email}`, api().post("/api/login").send({ email, password: PASSWORD }));
  return { Authorization: `Bearer ${body.token}`, "X-Perfil": role };
};

// ---------------------------------------------------------------------------
// Cadastros

async function seedCatalogs() {
  const cursos = Object.fromEntries(
    await Promise.all(
      ["HISTÓRIA", "COMPUTAÇÃO", "MATEMÁTICA", "PEDAGOGIA"].map(async (nome) => [
        nome,
        (await prisma.course.upsert({ where: { nome }, update: {}, create: { nome } })).id,
      ]),
    ),
  ) as Record<string, number>;

  for (const nome of ["TERESINA - PI", "PARNAÍBA - PI", "PICOS - PI", "FLORIANO - PI", "OEIRAS - PI", "BOM JESUS - PI", "CORRENTE - PI"]) {
    await prisma.destination.upsert({ where: { nome }, update: {}, create: { nome } });
  }

  const cargos: Record<string, number> = {};
  for (const [nome, qualquerCurso] of [
    ["TUTOR", false],
    ["PROFESSOR", true],
    ["COORDENADOR DE POLO", true],
  ] as const) {
    cargos[nome] = (await prisma.cargo.upsert({ where: { nome }, update: { qualquerCurso }, create: { nome, qualquerCurso } })).id;
  }

  const bancos: Record<string, number> = {};
  for (const nome of ["Banco do Brasil", "Caixa Econômica Federal", "Bradesco"]) {
    bancos[nome] = (await prisma.bank.upsert({ where: { nome }, update: {}, create: { nome } })).id;
  }

  const objetivos: Record<string, number> = {};
  for (const objetivo of ["ENCONTRO PRESENCIAL NO POLO", "APLICAÇÃO DE AVALIAÇÕES", "PARTICIPAÇÃO EM EVENTO", "VISITA TÉCNICA"]) {
    objetivos[objetivo] = (await prisma.solicitationObjective.upsert({ where: { objetivo }, update: {}, create: { objetivo } })).id;
  }

  const diarias: Record<string, number> = {};
  for (const [nome, valor] of [
    ["NACIONAL - TUTOR", 210],
    ["NACIONAL - PROFESSOR", 320],
    ["NACIONAL - COORDENADOR", 380],
  ] as const) {
    diarias[nome] = (await prisma.dailyRateType.upsert({ where: { nome }, update: {}, create: { nome, valor } })).id;
  }

  const vigencia = { dtInicial: new Date("2025-01-01"), dtFinal: new Date("2027-12-31") };
  const projetos: Record<string, number> = {};
  for (const [chave, nomeDoProjeto, numTed, saldo, curso] of [
    ["GERAL", "APOIO GERAL ÀS ATIVIDADES DO CEAD", "TED-100/2025", 60000, null],
    ["HIST", "FORMAÇÃO DE PROFESSORES EAD – HISTÓRIA", "TED-101/2025", 40000, "HISTÓRIA"],
    ["COMP", "LICENCIATURA EM COMPUTAÇÃO NOS POLOS", "TED-102/2025", 35000, "COMPUTAÇÃO"],
    ["MAT", "MATEMÁTICA NOS POLOS DO PIAUÍ", "TED-103/2025", 25000, "MATEMÁTICA"],
    // Saldo baixo de propósito: os descontos da FADEX o deixam negativo
    ["PED", "PEDAGOGIA – ENCONTROS PRESENCIAIS", "TED-104/2025", 1500, "PEDAGOGIA"],
  ] as const) {
    projetos[chave] = (
      await prisma.project.upsert({
        where: { numTed },
        update: {},
        create: {
          nomeDoProjeto,
          numTed,
          saldo,
          contaCorrente: `${numTed.slice(4, 7)}45-${numTed.slice(-1)}`,
          courseId: curso ? cursos[curso] : null,
          ...vigencia,
        },
      })
    ).id;
  }

  return { cursos, cargos, bancos, objetivos, diarias, projetos };
}

type Catalogs = Awaited<ReturnType<typeof seedCatalogs>>;

async function seedUsers({ cursos, cargos, bancos }: Catalogs) {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  let cpf = 70000000000;
  const users: Record<string, number> = {};

  const add = async (
    key: string,
    email: string,
    nome: string,
    opts: {
      roles?: Role[];
      curso?: string;
      cargo?: string;
      coordena?: string;
      status?: "ATIVO" | "PENDENTE" | "AGUARDANDO_LIBERACAO" | "BLOQUEADO";
      cidade?: string;
    } = {},
  ) => {
    const [firstName, ...rest] = nome.split(" ");
    cpf += 1013;
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        username: email.split("@")[0],
        firstName,
        lastName: rest.join(" "),
        passwordHash,
        roles: ["AGENTE", ...(opts.roles ?? [])],
        status: opts.status ?? "ATIVO",
        cpf: String(cpf),
        courseId: opts.curso ? cursos[opts.curso] : null,
        cargoId: opts.cargo ? cargos[opts.cargo] : null,
        bankId: Object.values(bancos)[cpf % 3],
        agencia: `${1000 + (cpf % 9000)}-${cpf % 10}`,
        conta: `${10000 + (cpf % 90000)}-${(cpf >> 3) % 10}`,
        celular: `(86) 9${String(80000000 + (cpf % 19999999)).slice(0, 4)}-${String(cpf).slice(-4)}`,
        cidade: opts.cidade ?? "Teresina",
        estado: "PI",
      },
    });
    if (opts.coordena) {
      await prisma.solicitant.upsert({
        where: { userId: user.id },
        update: { courseId: cursos[opts.coordena] },
        create: { userId: user.id, courseId: cursos[opts.coordena] },
      });
    }
    users[key] = user.id;
  };

  // Gestão
  await add("admin", "admin@ufpi.edu.br", "Admin Sistema", { roles: ["ADMIN", "FINANCEIRO"] });
  await add("diretora", "diretora@ufpi.edu.br", "Helena Duarte", { roles: ["DIRECAO"], cargo: "PROFESSOR" });
  await add("vice", "vicediretor@ufpi.edu.br", "Marcos Lima", { roles: ["DIRECAO"], curso: "PEDAGOGIA", cargo: "PROFESSOR", coordena: "PEDAGOGIA" });
  await add("financeiro", "financeiro@ufpi.edu.br", "Rita Moura", { roles: ["FINANCEIRO"] });
  await add("fadex", "fadex@ufpi.edu.br", "Sérgio Prado", { roles: ["FADEX"] });
  // Coordenações (também são agentes)
  await add("coordH", "coord.historia@ufpi.edu.br", "Wesley Silva", { curso: "HISTÓRIA", cargo: "PROFESSOR", coordena: "HISTÓRIA" });
  await add("coordC", "coord.computacao@ufpi.edu.br", "Carla Nunes", { curso: "COMPUTAÇÃO", cargo: "PROFESSOR", coordena: "COMPUTAÇÃO" });
  await add("coordM", "coord.matematica@ufpi.edu.br", "João Batista", { curso: "MATEMÁTICA", cargo: "PROFESSOR", coordena: "MATEMÁTICA" });
  // Agentes
  await add("ana", "ana.tutora@ufpi.edu.br", "Ana Clara Sousa", { curso: "HISTÓRIA", cargo: "TUTOR", cidade: "Parnaíba" });
  await add("bruno", "bruno.tutor@ufpi.edu.br", "Bruno Alves", { curso: "HISTÓRIA", cargo: "TUTOR", cidade: "Picos" });
  await add("carlos", "carlos.tutor@ufpi.edu.br", "Carlos Mendes", { curso: "COMPUTAÇÃO", cargo: "TUTOR", cidade: "Floriano" });
  await add("daniela", "daniela.tutora@ufpi.edu.br", "Daniela Rocha", { curso: "MATEMÁTICA", cargo: "TUTOR", cidade: "Oeiras" });
  await add("eduardo", "eduardo.tutor@ufpi.edu.br", "Eduardo Pires", { curso: "MATEMÁTICA", cargo: "TUTOR", cidade: "Bom Jesus" });
  await add("fernanda", "fernanda.prof@ufpi.edu.br", "Fernanda Costa", { curso: "PEDAGOGIA", cargo: "PROFESSOR" });
  await add("gustavo", "gustavo.prof@ufpi.edu.br", "Gustavo Ribeiro", { curso: "COMPUTAÇÃO", cargo: "PROFESSOR" });
  await add("isabel", "isabel.polo@ufpi.edu.br", "Isabel Teixeira", { cargo: "COORDENADOR DE POLO", cidade: "Picos" });
  await add("pendente", "joao.novo@ufpi.edu.br", "João Pedro Novo", { curso: "HISTÓRIA", cargo: "TUTOR", status: "PENDENTE" });
  await add("bloqueado", "karina.ex@ufpi.edu.br", "Karina Souza", { curso: "COMPUTAÇÃO", cargo: "TUTOR", status: "BLOQUEADO" });
  // Autocadastros aguardando a chancela (Coordenação de História / gestão)
  await add("autoH", "lucas.auto@ufpi.edu.br", "Lucas Ferreira", { curso: "HISTÓRIA", cargo: "TUTOR", status: "AGUARDANDO_LIBERACAO" });
  await add("autoSem", "marina.auto@ufpi.edu.br", "Marina Lopes", { status: "AGUARDANDO_LIBERACAO" });

  return users;
}

// ---------------------------------------------------------------------------
// Fluxo pela API

async function runScenarios(c: Catalogs, u: Record<string, number>) {
  const s = {
    coordH: await login("coord.historia@ufpi.edu.br", "COORDENACAO"),
    coordC: await login("coord.computacao@ufpi.edu.br", "COORDENACAO"),
    coordM: await login("coord.matematica@ufpi.edu.br", "COORDENACAO"),
    coordP: await login("vicediretor@ufpi.edu.br", "COORDENACAO"),
    dir: await login("diretora@ufpi.edu.br", "DIRECAO"),
    fin: await login("financeiro@ufpi.edu.br", "FINANCEIRO"),
    fadex: await login("fadex@ufpi.edu.br", "FADEX"),
  };
  const agent: Record<string, Session> = {};
  for (const k of ["ana", "bruno", "carlos", "daniela", "gustavo", "fernanda", "isabel"]) {
    const email = (await prisma.user.findUniqueOrThrow({ where: { id: u[k] } })).email;
    agent[k] = await login(email, "AGENTE");
  }

  const erros = Object.fromEntries((await prisma.tipoErro.findMany()).map((t) => [t.nome, t.id]));
  const errIds = (names: string[]) => names.map((n) => {
    if (!erros[n]) throw new Error(`Tipo de erro inexistente: ${n}`);
    return erros[n];
  });

  type Trip = {
    origem: string;
    destino: string;
    ida: string;
    volta: string;
    agentes: string[];
    projeto: string;
    diaria: string;
    objetivo: string;
    qtd: number;
    motivo: string;
    transporte?: "AEREO" | "TERRESTRE" | "FLUVIAL";
    extra?: Record<string, unknown>;
    /** Datas e diárias próprias de um agente (os demais usam ida/volta/qtd) */
    por?: Record<string, { ida: string; volta: string; qtd: number }>;
  };
  const payload = (t: Trip) => ({
    motivo: t.motivo,
    origem: t.origem,
    destino: t.destino,
    agentes: t.agentes.map((a) => {
      const own = t.por?.[a];
      return { agentId: u[a], dataIda: own?.ida ?? t.ida, dataVolta: own?.volta ?? t.volta, qtdDiarias: own?.qtd ?? t.qtd };
    }),
    projetoId: c.projetos[t.projeto],
    tipoDiariaId: c.diarias[t.diaria],
    objectiveId: c.objetivos[t.objetivo],
    meioTransporte: t.transporte ?? "TERRESTRE",
    tipoViagem: "NACIONAL",
    ...(t.transporte !== "AEREO" && { tipoVeiculo: "OFICIAL", condutor: "Motorista do CEAD", placaVeiculo: "QRS-4E21" }),
    ...t.extra,
  });

  const create = async (coord: Session, t: Trip) => ok("criar", api().post("/api/solicitacoes").set(coord).send(payload(t)));
  const correct = async (coord: Session, id: number, t: Trip, observacao: string) =>
    ok("corrigir", api().put(`/api/solicitacoes/${id}`).set(coord).send({ ...payload(t), observacao }));
  const approve = (who: Session, id: number) => ok("aval", api().patch(`/api/solicitacoes/${id}/status`).set(who).send({ action: "APPROVE" }));
  const reject = (who: Session, id: number, reason: string, tipos: string[]) =>
    ok("devolver", api().patch(`/api/solicitacoes/${id}/status`).set(who).send({ action: "REJECT", reason, tipoErroIds: errIds(tipos) }));
  const reportIdOf = (sol: { details: { agentId: number; report: { id: number } }[] }, agente: string) =>
    sol.details.find((d) => d.agentId === u[agente])!.report.id;
  const send = (agente: string, reportId: number, atividades: string) =>
    ok(
      "enviar relatório",
      api()
        .post(`/api/relatorios/${reportId}/comprovante`)
        .set(agent[agente])
        .field("atividadesRealizadas", atividades)
        .attach("file", PDF, { filename: "comprovantes.pdf", contentType: "application/pdf" }),
    );
  const check = (who: Session, reportId: number) =>
    ok("conferir", api().patch(`/api/relatorios/${reportId}/status`).set(who).send({ action: "APPROVE" }));
  const giveBack = (who: Session, reportId: number, observacao: string, tipos: string[]) =>
    ok("devolver relatório", api().patch(`/api/relatorios/${reportId}/status`).set(who).send({ action: "REJECT", observacao, tipoErroIds: errIds(tipos) }));

  const ATIV = "Ministrei o encontro presencial no polo, acompanhei as atividades dos alunos e apliquei a avaliação prevista.";
  const log = (n: number, txt: string) => console.log(`  #${String(n).padStart(2, "0")} ${txt}`);

  // 1 — Recém-criada: aguarda a Direção
  const t1: Trip = { origem: "TERESINA - PI", destino: "PARNAÍBA - PI", ida: "2027-02-15T07:00", volta: "2027-02-16T19:00", agentes: ["ana"], projeto: "HIST", diaria: "NACIONAL - TUTOR", objetivo: "ENCONTRO PRESENCIAL NO POLO", qtd: 1.5, motivo: "Encontro presencial da disciplina História do Piauí no polo de Parnaíba." };
  log(1, `aguardando Direção — ${(await create(s.coordH, t1)).id}`);

  // 2 — Alterada pela coordenação antes da análise
  const t2: Trip = { origem: "TERESINA - PI", destino: "FLORIANO - PI", ida: "2027-02-20T07:00", volta: "2027-02-21T18:00", agentes: ["carlos", "gustavo"], projeto: "COMP", diaria: "NACIONAL - PROFESSOR", objetivo: "APLICAÇÃO DE AVALIAÇÕES", qtd: 1.5, motivo: "Aplicação das provas presenciais de Algoritmos." };
  const s2 = await create(s.coordC, t2);
  await correct(s.coordC, s2.id, { ...t2, destino: "OEIRAS - PI" }, "Polo de aplicação alterado para Oeiras.");
  log(2, "alterada antes da análise, aguardando Direção");

  // 3 — Devolvida pela Direção
  const t3: Trip = { origem: "TERESINA - PI", destino: "PICOS - PI", ida: "2027-03-05T07:00", volta: "2027-03-05T18:00", agentes: ["bruno"], projeto: "HIST", diaria: "NACIONAL - TUTOR", objetivo: "VISITA TÉCNICA", qtd: 0.5, motivo: "Visita." };
  const s3 = await create(s.coordH, t3);
  await reject(s.dir, s3.id, "Justificativa genérica e a viagem de um dia não cobre a visita aos dois turnos do polo.", ["Justificativa insuficiente", "Datas inconsistentes"]);
  log(3, "devolvida pela Direção (2 tipos de erro)");

  // 4 — Ciclo Coordenação ↔ Financeiro, devolvida pela 2ª vez
  const t4: Trip = { origem: "TERESINA - PI", destino: "OEIRAS - PI", ida: "2027-03-12T07:00", volta: "2027-03-14T12:00", agentes: ["daniela"], projeto: "MAT", diaria: "NACIONAL - TUTOR", objetivo: "ENCONTRO PRESENCIAL NO POLO", qtd: 2.5, motivo: "Encontro presencial de Cálculo I no polo de Oeiras." };
  const s4 = await create(s.coordM, t4);
  await approve(s.dir, s4.id);
  await reject(s.fin, s4.id, "O encontro termina no sábado ao meio-dia: o retorno é no sábado e são 1,5 diária.", ["Quantidade de diárias incorreta", "Datas inconsistentes"]);
  await correct(s.coordM, s4.id, { ...t4, volta: "2027-03-13T14:00", qtd: 1.5 }, "Retorno e diárias ajustados ao fim do encontro.");
  await reject(s.fin, s4.id, "O projeto informado não cobre encontros presenciais; use o TED de apoio geral.", ["Projeto ou TED incorreto"]);
  log(4, "devolvida pelo Financeiro pela 2ª vez (ciclo de correções)");

  // 5 — Com aval da Direção, aguarda o Financeiro (inclui coordenadora de polo de outro curso)
  const t5: Trip = { origem: "TERESINA - PI", destino: "PICOS - PI", ida: "2027-01-25T07:00", volta: "2027-01-26T18:00", agentes: ["gustavo", "isabel"], projeto: "GERAL", diaria: "NACIONAL - PROFESSOR", objetivo: "VISITA TÉCNICA", qtd: 1.5, motivo: "Visita técnica ao laboratório de informática do polo de Picos com a coordenação do polo." };
  await approve(s.dir, (await create(s.coordC, t5)).id);
  log(5, "aval da Direção, aguardando Financeiro");

  // 6 — Devolvida pela Direção, corrigida → foi direto ao Financeiro
  const t6: Trip = { origem: "TERESINA - PI", destino: "BOM JESUS - PI", ida: "2027-02-02T06:00", volta: "2027-02-03T20:00", agentes: ["ana", "bruno"], projeto: "HIST", diaria: "NACIONAL - TUTOR", objetivo: "APLICAÇÃO DE AVALIAÇÕES", qtd: 1.5, motivo: "Aplicação das avaliações finais no polo de Bom Jesus.", transporte: "AEREO" };
  const s6 = await create(s.coordH, t6);
  await reject(s.dir, s6.id, "Não há voo regular para Bom Jesus; informe o transporte terrestre e o veículo.", ["Dados de transporte incompletos"]);
  await correct(s.coordH, s6.id, { ...t6, transporte: "TERRESTRE" }, "Alterado para transporte terrestre em veículo oficial.");
  log(6, "corrigida após devolução da Direção, aguardando Financeiro");

  // 7 — Aprovada, viagem futura: relatórios liberados aguardando os agentes
  const t7: Trip = { origem: "TERESINA - PI", destino: "PARNAÍBA - PI", ida: "2027-01-20T07:00", volta: "2027-01-21T19:00", agentes: ["ana", "bruno"], projeto: "HIST", diaria: "NACIONAL - TUTOR", objetivo: "ENCONTRO PRESENCIAL NO POLO", qtd: 1.5, motivo: "Abertura do semestre no polo de Parnaíba." };
  const s7 = await create(s.coordH, t7);
  await approve(s.dir, s7.id);
  await approve(s.fin, s7.id);
  log(7, "aprovada; relatórios aguardando envio");

  // 8 — Relatório enviado, aguardando a coordenação
  const t8: Trip = { origem: "TERESINA - PI", destino: "FLORIANO - PI", ida: "2026-11-25T07:00", volta: "2026-11-26T18:00", agentes: ["carlos"], projeto: "COMP", diaria: "NACIONAL - TUTOR", objetivo: "ENCONTRO PRESENCIAL NO POLO", qtd: 1.5, motivo: "Encontro presencial de Programação Web no polo de Floriano." };
  const s8 = await create(s.coordC, t8);
  await approve(s.dir, s8.id);
  await approve(s.fin, s8.id);
  await send("carlos", reportIdOf(s8, "carlos"), ATIV);
  log(8, "relatório enviado, aguardando coordenação");

  // 9 — Relatório devolvido pela coordenação
  const t9: Trip = { origem: "TERESINA - PI", destino: "OEIRAS - PI", ida: "2026-11-28T07:00", volta: "2026-11-29T18:00", agentes: ["daniela"], projeto: "MAT", diaria: "NACIONAL - TUTOR", objetivo: "APLICAÇÃO DE AVALIAÇÕES", qtd: 1.5, motivo: "Aplicação da prova de Geometria Analítica no polo de Oeiras." };
  const s9 = await create(s.coordM, t9);
  await approve(s.dir, s9.id);
  await approve(s.fin, s9.id);
  await send("daniela", reportIdOf(s9, "daniela"), "Apliquei a prova.");
  await giveBack(s.coordM, reportIdOf(s9, "daniela"), "Faltam a lista de presença assinada e o bilhete de volta.", ["Falta de comprovantes", "Atividades realizadas insuficientes"]);
  log(9, "relatório devolvido pela coordenação");

  // 10 — Ok da coordenação, aguardando a FADEX
  const t10: Trip = { origem: "TERESINA - PI", destino: "PICOS - PI", ida: "2026-11-18T07:00", volta: "2026-11-19T18:00", agentes: ["bruno"], projeto: "HIST", diaria: "NACIONAL - TUTOR", objetivo: "ENCONTRO PRESENCIAL NO POLO", qtd: 1.5, motivo: "Encontro presencial de Historiografia no polo de Picos." };
  const s10 = await create(s.coordH, t10);
  await approve(s.dir, s10.id);
  await approve(s.fin, s10.id);
  await send("bruno", reportIdOf(s10, "bruno"), ATIV);
  await check(s.coordH, reportIdOf(s10, "bruno"));
  log(10, "Ok da coordenação, aguardando FADEX");

  // 11 — Relatório devolvido pela FADEX (o reenvio volta direto a ela)
  const t11: Trip = { origem: "TERESINA - PI", destino: "PARNAÍBA - PI", ida: "2026-11-29T07:00", volta: "2026-11-30T18:00", agentes: ["gustavo"], projeto: "COMP", diaria: "NACIONAL - PROFESSOR", objetivo: "PARTICIPAÇÃO EM EVENTO", qtd: 1.5, motivo: "Palestra na Semana de Tecnologia do polo de Parnaíba." };
  const s11 = await create(s.coordC, t11);
  await approve(s.dir, s11.id);
  await approve(s.fin, s11.id);
  await send("gustavo", reportIdOf(s11, "gustavo"), ATIV);
  await check(s.coordC, reportIdOf(s11, "gustavo"));
  await giveBack(s.fadex, reportIdOf(s11, "gustavo"), "O cartão de embarque digitalizado está ilegível.", ["Comprovante ilegível"]);
  log(11, "relatório devolvido pela FADEX");

  // 12 — Concluída após devoluções em todas as etapas
  const t12: Trip = { origem: "TERESINA - PI", destino: "PARNAÍBA - PI", ida: "2026-10-14T07:00", volta: "2026-10-15T19:00", agentes: ["ana"], projeto: "HIST", diaria: "NACIONAL - TUTOR", objetivo: "PARTICIPAÇÃO EM EVENTO", qtd: 1.5, motivo: "Evento." };
  const s12 = await create(s.coordH, t12);
  await reject(s.dir, s12.id, "Informe qual evento e a participação da tutora.", ["Justificativa insuficiente"]);
  // A correção recria os itens da solicitação (e os relatórios): usa a versão corrigida
  const s12b = await correct(s.coordH, s12.id, { ...t12, motivo: "Mostra de Extensão do polo de Parnaíba, com apresentação dos projetos dos alunos de História." }, "Justificativa detalhada.");
  await approve(s.fin, s12.id);
  const r12 = reportIdOf(s12b, "ana");
  await send("ana", r12, "Participei da mostra.");
  await giveBack(s.coordH, r12, "Descreva as atividades de cada dia.", ["Atividades realizadas insuficientes"]);
  await send("ana", r12, ATIV);
  await check(s.coordH, r12);
  await giveBack(s.fadex, r12, "Falta a declaração de participação emitida pelo polo.", ["Documentação incompleta"]);
  await send("ana", r12, `${ATIV} Declaração do polo anexada.`);
  await check(s.fadex, r12);
  log(12, "concluída após devoluções em todas as etapas");

  // 13 — Concluída com 2 agentes: o projeto da Pedagogia fica com saldo negativo
  const t13: Trip = { origem: "TERESINA - PI", destino: "CORRENTE - PI", ida: "2026-10-22T06:00", volta: "2026-10-24T20:00", agentes: ["fernanda", "isabel"], projeto: "PED", diaria: "NACIONAL - PROFESSOR", objetivo: "ENCONTRO PRESENCIAL NO POLO", qtd: 2.5, motivo: "Seminário de Práticas Pedagógicas no polo de Corrente, com a coordenação do polo." };
  const s13 = await create(s.coordP, t13);
  await approve(s.dir, s13.id); // o vice-diretor criou: quem dá o aval é a diretora
  await approve(s.fin, s13.id);
  for (const a of ["fernanda", "isabel"]) {
    const r = reportIdOf(s13, a);
    await send(a, r, ATIV);
    await check(s.coordP, r);
    await check(s.fadex, r);
  }
  log(13, "concluída; projeto da Pedagogia com saldo negativo");

  // 14 — Concluída sem devoluções
  const t14: Trip = { origem: "TERESINA - PI", destino: "FLORIANO - PI", ida: "2026-09-08T07:00", volta: "2026-09-09T18:00", agentes: ["carlos"], projeto: "COMP", diaria: "NACIONAL - TUTOR", objetivo: "APLICAÇÃO DE AVALIAÇÕES", qtd: 1.5, motivo: "Aplicação das provas do 1º bimestre no polo de Floriano." };
  const s14 = await create(s.coordC, t14);
  await approve(s.dir, s14.id);
  await approve(s.fin, s14.id);
  const r14 = reportIdOf(s14, "carlos");
  await send("carlos", r14, ATIV);
  await check(s.coordC, r14);
  await check(s.fadex, r14);
  log(14, "concluída sem devoluções");

  // 15 — Excluída pela coordenação (antes da viagem)
  const t15: Trip = { origem: "TERESINA - PI", destino: "PICOS - PI", ida: "2027-04-10T07:00", volta: "2027-04-11T18:00", agentes: ["bruno"], projeto: "HIST", diaria: "NACIONAL - TUTOR", objetivo: "PARTICIPAÇÃO EM EVENTO", qtd: 1.5, motivo: "Feira cultural do polo de Picos." };
  const s15 = await create(s.coordH, t15);
  await ok("excluir", api().delete(`/api/solicitacoes/${s15.id}`).set(s.coordH).send({ motivo: "Evento cancelado pela organização do polo." }));
  log(15, "excluída pela coordenação");

  // 16 — Aprovada e com relatório vencido: agente bloqueado para novas viagens
  const t16: Trip = { origem: "TERESINA - PI", destino: "BOM JESUS - PI", ida: "2026-11-10T06:00", volta: "2026-11-11T20:00", agentes: ["eduardo"], projeto: "MAT", diaria: "NACIONAL - TUTOR", objetivo: "ENCONTRO PRESENCIAL NO POLO", qtd: 1.5, motivo: "Encontro presencial de Álgebra Linear no polo de Bom Jesus." };
  const s16 = await create(s.coordM, t16);
  await approve(s.dir, s16.id);
  await approve(s.fin, s16.id);
  log(16, "relatório vencido: Eduardo bloqueado para novas viagens");

  // 17 — Datas e diárias diferentes por agente (encontro de 04 a 06/12/2026)
  const sexta = "2026-12-04T07:00";
  const t17: Trip = {
    origem: "TERESINA - PI", destino: "OEIRAS - PI", ida: sexta, volta: "2026-12-06T17:00",
    agentes: ["daniela", "isabel", "gustavo"], projeto: "MAT", diaria: "NACIONAL - PROFESSOR", objetivo: "ENCONTRO PRESENCIAL NO POLO", qtd: 2.5,
    motivo: "Encontro presencial de fim de semana do curso de Matemática no polo de Oeiras.",
    por: {
      isabel: { ida: sexta, volta: "2026-12-04T17:00", qtd: 0.5 }, // só a sexta
      gustavo: { ida: sexta, volta: "2026-12-05T17:00", qtd: 1.5 }, // sexta e sábado
    },
  };
  await create(s.coordM, t17);
  log(17, "3 agentes com saída/retorno e diárias diferentes (2,5 · 0,5 · 1,5)");
}

// ---------------------------------------------------------------------------
// Datas realistas: espalha criação, históricos e extratos no passado

async function backdate() {
  const now = Date.now();
  const sols = await prisma.solicitation.findMany({
    include: {
      history: { orderBy: { id: "asc" } },
      details: { include: { report: { include: { history: { orderBy: { id: "asc" } }, movement: true } } } },
    },
  });

  for (const sol of sols) {
    const n = sol.history.length;
    // Criada ~3 semanas antes da viagem, nunca no futuro
    const start = Math.min(sol.dataIda.getTime() - 21 * DAY, now - (n + 2) * DAY);
    const step = Math.min(2 * DAY, (now - DAY - start) / (n + 1));
    let last = start;
    for (const [i, h] of sol.history.entries()) {
      last = start + i * step + (9 + i) * 3_600_000;
      await prisma.solicitationHistory.update({ where: { id: h.id }, data: { data: new Date(last) } });
    }
    await prisma.solicitation.update({ where: { id: sol.id }, data: { createdAt: new Date(start + 9 * 3_600_000) } });

    for (const d of sol.details) {
      const rep = d.report;
      if (!rep?.history.length) continue;
      // Prestação de contas começa após o retorno (e após o último passo da solicitação)
      const rStart = Math.max(sol.dataVolta.getTime() + DAY, last + 3_600_000);
      const rStep = Math.max(3_600_000, Math.min(DAY, (now - 3_600_000 - rStart) / (rep.history.length + 1)));
      for (const [i, h] of rep.history.entries()) {
        const when = new Date(Math.min(rStart + (i + 1) * rStep, now - 60_000));
        await prisma.reportHistory.update({ where: { id: h.id }, data: { data: when } });
        if (h.acao === "APROVADO_FADEX" && rep.movement) {
          await prisma.projectMovement.update({ where: { id: rep.movement.id }, data: { data: when } });
        }
      }
    }
  }
}

async function main() {
  const existing = await prisma.solicitation.count();
  if (existing > 0) {
    console.error(
      `❌ O banco já tem ${existing} solicitação(ões). Rode o seed de demonstração num banco recém-migrado ` +
        "(em desenvolvimento: npx prisma migrate reset --skip-seed && npm run db:seed:demo).",
    );
    process.exit(1);
  }

  console.log("🌱 Cadastros...");
  const catalogs = await seedCatalogs();
  console.log("👥 Usuários...");
  const users = await seedUsers(catalogs);
  console.log("🔄 Movimentações pela API:");
  await runScenarios(catalogs, users);
  console.log("🗓️  Ajustando datas...");
  await backdate();

  const saldo = await prisma.project.findMany({ select: { numTed: true, saldo: true }, orderBy: { numTed: "asc" } });
  console.log("\n✅ Demonstração pronta. Senha de todos:", PASSWORD);
  console.table([
    { perfil: "Admin + Financeiro", email: "admin@ufpi.edu.br" },
    { perfil: "Direção", email: "diretora@ufpi.edu.br" },
    { perfil: "Direção + Coordenação (Pedagogia)", email: "vicediretor@ufpi.edu.br" },
    { perfil: "Financeiro", email: "financeiro@ufpi.edu.br" },
    { perfil: "FADEX", email: "fadex@ufpi.edu.br" },
    { perfil: "Coordenação História", email: "coord.historia@ufpi.edu.br" },
    { perfil: "Coordenação Computação", email: "coord.computacao@ufpi.edu.br" },
    { perfil: "Coordenação Matemática", email: "coord.matematica@ufpi.edu.br" },
    { perfil: "Agente (Tutora, História)", email: "ana.tutora@ufpi.edu.br" },
    { perfil: "Agente (Tutor, Matemática — bloqueado por atraso)", email: "eduardo.tutor@ufpi.edu.br" },
    { perfil: "Agente (Coord. de polo, qualquer curso)", email: "isabel.polo@ufpi.edu.br" },
  ]);
  console.table(saldo.map((p) => ({ projeto: p.numTed, saldo: Number(p.saldo) })));
}

main()
  .catch((e) => {
    console.error("❌", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

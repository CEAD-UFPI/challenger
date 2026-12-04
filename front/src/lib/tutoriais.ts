import type { Role } from "../types";

// Conteúdo dos tutoriais por perfil. Os nomes de menus e botões seguem a interface:
// ao renomear algo na tela, atualize aqui também.

export interface TutorialStep {
  titulo: string;
  passos: string[];
  /** Atalho para a tela correspondente */
  link?: { to: string; label: string };
}

export interface Tutorial {
  role: Role;
  resumo: string;
  secoes: TutorialStep[];
  dicas: string[];
}

// Tutoriais que cada perfil pode ler (quem tem vários perfis vê a soma)
const VISIVEIS: Record<Role, Role[]> = {
  AGENTE: ["AGENTE"],
  FADEX: ["AGENTE", "FADEX"],
  COORDENACAO: ["AGENTE", "COORDENACAO"],
  DIRECAO: ["AGENTE", "COORDENACAO", "DIRECAO"],
  FINANCEIRO: ["AGENTE", "COORDENACAO", "DIRECAO", "FINANCEIRO"],
  ADMIN: ["AGENTE", "COORDENACAO", "DIRECAO", "FINANCEIRO", "FADEX", "ADMIN"],
};

export const tutoriaisVisiveis = (roles: Role[]) => {
  const allowed = new Set(roles.flatMap((r) => VISIVEIS[r] ?? []));
  return TUTORIAIS.filter((t) => allowed.has(t.role));
};

export const FLUXO_GERAL = {
  solicitacao: [
    { quem: "Coordenação", faz: "Lança a solicitação com os agentes e as datas de cada um" },
    { quem: "Direção", faz: "Dá o aval ou devolve com justificativa" },
    { quem: "Financeiro", faz: "Dá o aval final ou devolve à coordenação" },
  ],
  relatorio: [
    { quem: "Agente", faz: "Envia os comprovantes em até 5 dias após o retorno" },
    { quem: "Coordenação", faz: "Confere e dá o Ok ou devolve ao agente" },
    { quem: "FADEX", faz: "Dá o Ok final; o valor é descontado do projeto" },
  ],
};

export const TUTORIAIS: Tutorial[] = [
  {
    role: "AGENTE",
    resumo:
      "Todo usuário é Agente. Você mantém o seu perfil em dia, envia os comprovantes das suas viagens e acompanha a conferência.",
    secoes: [
      {
        titulo: "Mantenha o seu perfil atualizado",
        passos: [
          "Abra Meu perfil no menu lateral.",
          "Atualize telefone, endereço e dados bancários: eles são usados no pagamento das diárias.",
          "Nome, CPF, curso e cargo são alterados pelo Financeiro. Se algo estiver errado, peça a correção.",
          "Na mesma tela você pode trocar a sua senha.",
        ],
        link: { to: "/app/perfil", label: "Ir para Meu perfil" },
      },
      {
        titulo: "Envie os comprovantes da viagem",
        passos: [
          "O relatório aparece em Relatórios de viagem quando a solicitação é aprovada pelo Financeiro.",
          "Clique em Enviar documentos, escolha o arquivo (PDF, JPG ou PNG, até 10 MB) e confirme em Enviar.",
          "O prazo é de 5 dias após a data do SEU retorno, mostrada no relatório.",
          "Enquanto ninguém analisou, você pode usar Trocar documentos para substituir o arquivo.",
        ],
        link: { to: "/app/relatorios", label: "Ir para Relatórios de viagem" },
      },
      {
        titulo: "Quando o relatório for devolvido",
        passos: [
          "O relatório devolvido mostra quem devolveu, os tipos de erro e a descrição do problema.",
          "Corrija o documento e use Corrigir e reenviar.",
          "Se a devolução veio da Coordenação, o reenvio volta para ela. Se veio da FADEX, volta direto para a FADEX.",
          "Consulte Erros frequentes para ver os motivos de devolução mais comuns e como evitá-los.",
        ],
        link: { to: "/app/erros-frequentes", label: "Ver erros frequentes" },
      },
    ],
    dicas: [
      "Relatório com prazo vencido impede que você seja incluído em novas viagens até regularizar.",
      "Se você também tem outro perfil (Coordenação, Direção...), troque em Perfil ativo, no topo da tela.",
    ],
  },
  {
    role: "COORDENACAO",
    resumo:
      "A Coordenação é ligada a um curso. Lança as solicitações de diárias do curso, confere os relatórios dos agentes e libera os cadastros de quem é do curso.",
    secoes: [
      {
        titulo: "Ative o perfil Coordenação",
        passos: [
          "Ao entrar, você está no perfil Agente.",
          "No topo da tela, em Perfil ativo, escolha Coordenação. O menu passa a mostrar as funções da coordenação.",
        ],
      },
      {
        titulo: "Libere os cadastros do seu curso",
        passos: [
          "Quem se cadastra no sistema aguarda uma chancela. O Painel avisa quando há cadastros pendentes.",
          "Em Agentes, a caixa Cadastros aguardando liberação lista as pessoas do seu curso.",
          "Confira nome, CPF, curso e cargo. Use Liberar para ativar o acesso (sempre como Agente) ou Recusar, informando o motivo.",
        ],
        link: { to: "/app/cadastros/agentes", label: "Ir para Agentes" },
      },
      {
        titulo: "Lance uma solicitação de diárias",
        passos: [
          "Em Solicitações, clique em Nova solicitação.",
          "Informe o motivo, a origem e o destino (polos), o projeto, o tipo de diária, o objetivo e o transporte.",
          "O projeto precisa estar em vigência e ser do seu curso (ou geral). O valor da diária é o mesmo para todos os agentes da solicitação.",
          "Adicione os agentes: só aparecem os do seu curso e os de cargos que atuam em qualquer curso.",
          "Cada agente tem a sua saída, o seu retorno e a sua quantidade de diárias. Use Aplicar datas padrão a todos para agilizar e ajuste quem for diferente.",
          "O sistema calcula o máximo de diárias pelo período de cada agente; você pode informar menos, nunca mais.",
          "Clique em Enviar solicitação. Ela segue para a Direção.",
        ],
        link: { to: "/app/solicitacoes/nova", label: "Nova solicitação" },
      },
      {
        titulo: "Alterar, corrigir ou excluir",
        passos: [
          "Alterar: possível enquanto a Direção ainda não analisou (botão Alterar nos detalhes).",
          "Corrigir: quando a Direção ou o Financeiro devolve, o Histórico mostra o motivo e os tipos de erro. Use Corrigir, ajuste e clique em Enviar correção. A correção segue para o Financeiro.",
          "Excluir: só antes da data da viagem, informando o motivo. O registro e o histórico são preservados.",
        ],
        link: { to: "/app/solicitacoes", label: "Ir para Solicitações" },
      },
      {
        titulo: "Confira os relatórios de viagem",
        passos: [
          "Em Relatórios de viagem, os relatórios enviados pelos agentes do curso aguardam a sua conferência.",
          "Abra o documento e confira. Clique em Dar o Ok para enviar à FADEX.",
          "Se houver problema, use Devolver ao agente: marque os tipos de erro e descreva o que corrigir.",
        ],
        link: { to: "/app/relatorios", label: "Ir para Relatórios de viagem" },
      },
    ],
    dicas: [
      "Em Agentes, use Ver dados e relatórios para consultar o cadastro e o histórico de cada agente do curso.",
      "Indicadores de erros mostra as devoluções do curso por etapa e por tipo de erro.",
      "Em Projetos você vê o saldo e o extrato dos projetos do seu curso.",
      "Quem lança a solicitação não pode aprová-la nem conferir o próprio relatório.",
    ],
  },
  {
    role: "DIRECAO",
    resumo:
      "A Direção dá o aval às solicitações de viagem e pode consultar agentes, solicitações, relatórios e projetos. Também libera cadastros de qualquer curso.",
    secoes: [
      {
        titulo: "Ative o perfil Direção",
        passos: ["No topo da tela, em Perfil ativo, escolha Direção."],
      },
      {
        titulo: "Dê o aval às solicitações",
        passos: [
          "O Painel mostra quantas solicitações aguardam o seu aval.",
          "Em Solicitações, clique em Analisar para ver os agentes, as datas, as diárias, o projeto e o histórico.",
          "Clique em Dar o aval para enviar ao Financeiro.",
          "Se algo precisar mudar, use Devolver à coordenação: marque os tipos de erro e escreva a justificativa. Depois de corrigida, a solicitação segue para o Financeiro.",
        ],
        link: { to: "/app/solicitacoes", label: "Ir para Solicitações" },
      },
      {
        titulo: "Libere cadastros",
        passos: [
          "Em Agentes, a caixa Cadastros aguardando liberação lista os cadastros pendentes de todos os cursos.",
          "Confira os dados e use Liberar ou Recusar.",
        ],
        link: { to: "/app/cadastros/agentes", label: "Ir para Agentes" },
      },
    ],
    dicas: [
      "Indicadores de erros mostra onde as solicitações e os relatórios mais voltam, por etapa e por tipo de erro.",
      "Em Projetos você acompanha o saldo e o extrato de cada projeto.",
      "Você não decide sobre uma solicitação em que você mesmo é o solicitante ou um dos agentes.",
    ],
  },
  {
    role: "FINANCEIRO",
    resumo:
      "O Financeiro dá o aval final às solicitações, mantém os cadastros do sistema e os dados dos agentes. Não altera solicitações nem relatórios.",
    secoes: [
      {
        titulo: "Ative o perfil Financeiro",
        passos: ["No topo da tela, em Perfil ativo, escolha Financeiro."],
      },
      {
        titulo: "Dê o aval final",
        passos: [
          "Em Solicitações, clique em Analisar nas solicitações que já têm o aval da Direção.",
          "Clique em Aprovar: os relatórios de viagem são liberados para os agentes enviarem os comprovantes.",
          "Se houver problema, use Devolver à coordenação com os tipos de erro e a justificativa. A correção volta para você, até ficar tudo certo.",
        ],
        link: { to: "/app/solicitacoes", label: "Ir para Solicitações" },
      },
      {
        titulo: "Mantenha os cadastros",
        passos: [
          "Cursos, Polos (origens e destinos), Bancos e Objetivos.",
          "Projetos: TED, conta, vigência, curso (ou geral) e saldo inicial. O Ok da FADEX desconta os valores e gera o extrato.",
          "Cargos: marque “Pode ser incluído em solicitações de qualquer curso” nos cargos que atuam em vários cursos (ex.: coordenador de polo).",
          "Tipos de diária (com o valor) e Tipos de erro (usados nas devoluções e nos indicadores).",
        ],
        link: { to: "/app/cadastros/projetos", label: "Ir para Projetos" },
      },
      {
        titulo: "Cuide dos agentes",
        passos: [
          "Em Agentes, cadastre um agente: ele recebe um convite por e-mail para definir a senha.",
          "Edite nome, CPF, curso, cargo e dados bancários quando necessário.",
          "Libere ou recuse os cadastros feitos pelas próprias pessoas na caixa Cadastros aguardando liberação.",
        ],
        link: { to: "/app/cadastros/agentes", label: "Ir para Agentes" },
      },
    ],
    dicas: [
      "Perfis de acesso (Coordenação, Direção, FADEX...), bloqueio e exclusão de usuários são feitos pelo Administrador.",
      "O saldo do projeto pode ficar negativo: acompanhe pelo Extrato em Projetos.",
    ],
  },
  {
    role: "FADEX",
    resumo:
      "A FADEX faz a conferência final dos relatórios de viagem e consulta solicitações e projetos. Não altera nem exclui nada.",
    secoes: [
      {
        titulo: "Ative o perfil FADEX",
        passos: ["No topo da tela, em Perfil ativo, escolha FADEX."],
      },
      {
        titulo: "Confira os relatórios",
        passos: [
          "Em Relatórios de viagem aparecem os relatórios que já receberam o Ok da Coordenação.",
          "Confira os documentos. Clique em Dar o Ok final: o valor das diárias é descontado do projeto e registrado no extrato.",
          "Se houver problema, use Devolver ao agente com os tipos de erro e a descrição. O reenvio do agente volta direto para você.",
          "Quando todos os relatórios de uma solicitação recebem o Ok final, ela fica Concluída.",
        ],
        link: { to: "/app/relatorios", label: "Ir para Relatórios de viagem" },
      },
    ],
    dicas: [
      "Em Solicitações você consulta os dados e o histórico de cada viagem.",
      "Em Projetos, o Extrato mostra cada desconto feito pelo seu Ok final.",
    ],
  },
  {
    role: "ADMIN",
    resumo: "O Administrador tem controle total: tudo o que os outros perfis fazem, mais os acessos.",
    secoes: [
      {
        titulo: "Perfis de acesso",
        passos: [
          "Em Agentes, edite o usuário e marque os perfis adicionais (Direção, Financeiro, FADEX, Administrador).",
          "Todo usuário continua sendo Agente; os outros perfis aparecem para ele em Perfil ativo.",
          "Alterar perfis encerra as sessões abertas do usuário.",
        ],
        link: { to: "/app/cadastros/agentes", label: "Ir para Agentes" },
      },
      {
        titulo: "Coordenações",
        passos: [
          "Em Cadastros > Coordenações, vincule um usuário ao curso que ele coordena.",
          "O vínculo habilita o perfil Coordenação para esse usuário, ligado àquele curso.",
        ],
        link: { to: "/app/cadastros/solicitantes", label: "Ir para Coordenações" },
      },
      {
        titulo: "Segurança das contas",
        passos: [
          "Bloquear o acesso encerra a sessão do usuário na hora; o histórico é preservado.",
          "Usuários com viagens não podem ser excluídos: bloqueie em vez de excluir.",
          "Só o Administrador altera o e-mail de uma conta já ativada.",
        ],
      },
    ],
    dicas: ["Para agir em uma etapa do fluxo (aval, conferência), troque para o perfil correspondente em Perfil ativo."],
  },
];

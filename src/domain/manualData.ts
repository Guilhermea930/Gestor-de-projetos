export const APP_VERSION = '2.2.0';

export interface ManualNavSection {
  id: string;
  number: string;
  title: string;
  shortTitle: string;
  summary: string;
  keywords: string[];
}

export interface ManualRoleProfile {
  id: string;
  name: string;
  scope: string;
  bullets: string[];
  highlight?: string;
}

export interface PermissionMatrixRow {
  action: string;
  gestor: string;
  operadorResponsavel: string;
  operador: string;
  assistente: string;
  visualizador: string;
}

export interface ListTypeRuleRow {
  name: string;
  versioned: string;
  inReports: string;
  allowedTypes: string;
  recurrence: string;
  whenToUse: string;
}

export interface ActivityFieldGlossaryItem {
  id: string;
  field: string;
  context?: string;
  meaning: string;
  rules: string;
}

export interface SpreadsheetColumnItem {
  column: string;
  required: string;
  acceptedValues: string;
  example: string;
}

export interface ManualFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface ManualScreenButtonGuide {
  name: string;
  whoCanUse: string;
  howToUse: string;
}

export interface ManualScreenGuide {
  id: string;
  sectionId: string;
  screenName: string;
  whereToFind: string;
  purpose: string;
  buttons: ManualScreenButtonGuide[];
}

export interface ManualScreenshot {
  id: string;
  sectionId: string;
  figureNumber: string;
  title: string;
  caption: string;
  imageSrc: string;
  alt: string;
  highlights: string[];
}

export const MANUAL_SECTIONS: ReadonlyArray<ManualNavSection> = [
  {
    id: 'visao-geral',
    number: '01',
    title: 'Visão Geral, Navegação e Botões Globais',
    shortTitle: 'Visão Geral',
    summary:
      'Arquitetura multiempresa, barra esquerda, árvore lateral, cabeçalho do projeto, Visão Geral (Overview), Painel de Notificações, Manual e alternância de tema.',
    keywords: [
      'navegacao',
      'menu',
      'sidebar',
      'barra lateral',
      'botoes',
      'tema',
      'claro',
      'escuro',
      'sistema',
      'multiempresa',
      'organizacao',
      'notificacoes',
      'notificacao',
      'sino',
      'alerta',
      'atribuicao',
      'mencao',
      'mencoes',
      'overview',
      'visao geral',
      'filtros',
      'aplicar',
    ],
  },
  {
    id: 'perfis-permissoes',
    number: '02',
    title: 'Perfis de Usuário, Licenças e Permissões',
    shortTitle: 'Perfis e Permissões',
    summary:
      'SuperAdmin, Gestor, Operador, Operador Responsável, Assistente, Visualizador, cotas e regra do executor único.',
    keywords: [
      'perfil',
      'perfis',
      'permissao',
      'permissoes',
      'superadmin',
      'gestor',
      'operador',
      'responsavel',
      'assistente',
      'visualizador',
      'executor',
      'assumir',
      'licenca',
      'cota',
      'convite',
      'inativo',
    ],
  },
  {
    id: 'estrutura-trabalho',
    number: '03',
    title: 'Equipes, Painel da Equipe, Painel de Entraves, Tarefas, Demandas Próprias e Pontos Focais',
    shortTitle: 'Telas Operacionais',
    summary:
      'Guia completo de Equipes, Painel da Equipe (com Gráfico de Alocação e Superlotação em Horas Úteis e Faixa Ideal), Painel de Entraves, Visão Consolidada de Tarefas, Demandas Próprias e Pontos Focais.',
    keywords: [
      'equipe',
      'equipes',
      'painel da equipe',
      'alocacao',
      'superlotado',
      'superlotacao',
      'subaproveitado',
      'faixa ideal',
      'horas uteis',
      'esforco',
      'parametros',
      'pp',
      'gg',
      'por dia',
      'por semana',
      'entraves',
      'entrave',
      'pendencias',
      'painel de entraves',
      'solucionado',
      'projeto',
      'projetos',
      'pontos focais',
      'contato',
      'visao consolidada',
      'tarefas',
      'demandas proprias',
      'demandas pessoais',
      'mencoes',
      'mencao',
      'arroba',
      '@usuario',
      'filtros',
      'aplicar',
      'limpar',
      'alocado',
      'alocado com',
      'ninguem',
    ],
  },
  {
    id: 'planejamento-pmbok',
    number: '04',
    title: 'Planejamento do Projeto (PMBOK)',
    shortTitle: 'Planejamento PMBOK',
    summary:
      'Escopo, entregáveis, exclusões, stakeholders, premissas, restrições, comunicação, qualidade, riscos, anexos e lembrete mensal.',
    keywords: [
      'planejamento',
      'pmbok',
      'escopo',
      'entregaveis',
      'exclusoes',
      'pessoas',
      'stakeholders',
      'premissas',
      'restricoes',
      'comunicacao',
      'qualidade',
      'riscos',
      'remediacao',
      'lembrete mensal',
      'anexar relatorio',
    ],
  },
  {
    id: 'listas-cronograma',
    number: '05',
    title: 'Tipos de Lista, Exclusão e Governança de Cronograma',
    shortTitle: 'Listas e Cronograma',
    summary:
      'Identificação discreta por círculo colorido (Lista Cronograma, Tarefas adicionais e Ações extras), exclusão de listas, barra compacta de governança e o ciclo Em planejamento → Em vigor → Modificando.',
    keywords: [
      'lista',
      'cronograma',
      'circulo',
      'cor',
      'icone',
      'tarefas adicionais',
      'acoes extras',
      'excluir lista',
      'remover lista',
      'apagar lista',
      'versionamento',
      'em planejamento',
      'em vigor',
      'modificando',
      'justificativa',
      'revisao',
      'snapshot',
      'cancelar',
      'expandir tudo',
      'recolher tudo',
      'exportar pdf',
    ],
  },
  {
    id: 'visualizacoes-progresso',
    number: '06',
    title: 'Visualizações (Árvore, Kanban e Gantt) e Cálculo de Progresso',
    shortTitle: 'Visualizações e Progresso',
    summary:
      'Lista em árvore com destaque sutil de Etapas sobre Tarefas, símbolo ⚠ discreto para entraves, estimativa de esforço em 1 clique, drag-and-drop, ações em lote, Kanban, Gantt interativo e regras de progresso.',
    keywords: [
      'visualizacao',
      'arvore',
      'destaque etapa',
      'esforco',
      'entrave',
      'atencao',
      'drag and drop',
      'arrastar',
      'lote',
      'acoes em lote',
      'kanban',
      'gantt',
      'progresso',
      'percentual',
      'peso',
      'etapa',
      'conclusao automatica',
      'cascata',
      'encerrado',
      'sub-barras proporcionais',
      'pastel',
      'discreto',
    ],
  },
  {
    id: 'glossario-campos',
    number: '07',
    title: 'Painel de Detalhes (4 Abas Inferiores) e Glossário de Campos',
    shortTitle: 'Campos de Atividade',
    summary:
      'Painel organizado em 4 abas compactas inferiores (Registro, Comentários, Entraves e Histórico), estimativa PP/P/M/G/GG/Manual, lembrete para operadores, pop-up de assumir ao concluir, timer, assentamentos, checklist, bloqueios e anexos.',
    keywords: [
      'campo',
      'campos',
      'abas',
      'abas inferiores',
      'registro',
      'atividade',
      'etapa',
      'tarefa',
      'marco',
      'peso',
      'status',
      'prioridade',
      'esforco',
      'estimativa',
      'horas uteis',
      'pp',
      'gg',
      'manual',
      'lembrete',
      'inteligencia de alocacao',
      'data',
      'dd/mm/aaaa',
      'inicio',
      'vencimento',
      'finalizacao',
      'recorrencia',
      'semanal',
      'quinzenal',
      'mensal',
      'responsavel',
      'assumir',
      'popup',
      'timer',
      'tempo',
      'descricao',
      'assentamentos',
      'alocado',
      'alocado com',
      'externo',
      '100%',
      'checklist',
      'checklist obrigatorio',
      'dependencia',
      'bloqueio',
      'fs',
      'ss',
      'ff',
      'sf',
      'anexo',
      '450 kb',
      'entraves',
      'pendencias',
      'pendencias e entraves',
      'conclusao automatica entraves',
      'historico',
      'comentarios',
      'mencoes',
      '@usuario',
    ],
  },
  {
    id: 'modelos-planilha',
    number: '08',
    title: 'Biblioteca de Modelos e Importação via Planilha',
    shortTitle: 'Modelos e Planilha',
    summary:
      'Botões e uso da Biblioteca de Modelos: criar, editar, duplicar, excluir, instanciar, Salvar lista como modelo e importar Planilha Molde Excel/CSV com coluna ASSENTAMENTOS.',
    keywords: [
      'modelo',
      'modelos',
      'template',
      'instanciar',
      'planilha',
      'excel',
      'xlsx',
      'csv',
      'ponto e virgula',
      'molde',
      'importar',
      'importacao',
      'colunas',
      'id_pai',
      'assentamentos',
      'ponderacao',
    ],
  },
  {
    id: 'relatorios-email',
    number: '09',
    title: 'Usuários, Cotas, Relatórios e Resumo Diário por E-mail',
    shortTitle: 'Usuários e Relatórios',
    summary:
      'Gestão de usuários, convites e cotas de licença, Status Report Executivo e Relatório Geral (com opção de incluir ou ocultar Pendências e Entraves) e configuração do Relatório Diário por E-mail.',
    keywords: [
      'usuarios',
      'convite',
      'cotas',
      'inativar',
      'resetar acessos',
      'relatorio',
      'status report',
      'executivo',
      'incluir entraves',
      'pendencias e entraves',
      'pdf',
      'imprimir',
      'mensal',
      'diario',
      'email',
      'e-mail',
      'fuso horario',
    ],
  },
  {
    id: 'perguntas-frequentes',
    number: '10',
    title: 'Perguntas Frequentes e Boas Práticas',
    shortTitle: 'Dúvidas Frequentes',
    summary:
      'Respostas diretas sobre estimativa de esforço e Faixa ideal, Pendências e Entraves, separação de Comentários e Histórico, bloqueios, filtros e boas práticas no dia a dia.',
    keywords: [
      'duvida',
      'duvidas',
      'faq',
      'ajuda',
      'erro',
      'bloqueado',
      'nao consigo',
      'limite',
      'anexo',
      'filtros',
      'aplicar',
      'alocado',
      'entraves',
      'esforco',
      'faixa ideal',
      'comentarios',
      'historico',
    ],
  },
];

export const MANUAL_SCREEN_GUIDES: ReadonlyArray<ManualScreenGuide> = [
  {
    id: 'screen-navegacao-global',
    sectionId: 'visao-geral',
    screenName: 'Navegação Global (Barra Esquerda, Árvore Lateral e Barra Superior)',
    whereToFind: 'Visível permanentemente em todas as telas do sistema',
    purpose:
      'Permite alternar entre módulos, navegar rapidamente por equipes, projetos e listas, consultar notificações em tempo real e ajustar aparência ou conta.',
    buttons: [
      {
        name: 'Projetos / Tarefas / Entraves / Próprias / Equipes / Modelos / Usuários (Barra escura)',
        whoCanUse: 'Conforme perfil (Usuários só Gestor; Entraves só Operador e Gestor; Próprias/Tarefas/Entraves ocultos para Visualizador)',
        howToUse:
          'Clique em qualquer ícone da coluna esquerda para mudar de módulo. O módulo ativo fica destacado na barra lateral.',
      },
      {
        name: '+ Equipe, Visões Rápidas e Círculos Coloridos nas Listas (Árvore lateral)',
        whoCanUse: '+ Equipe: Gestor · Visões Rápidas: Operação/Gestor',
        howToUse:
          'Use "+ Equipe" para criar uma nova área e "Visões Rápidas" para atalhos diretos. Cada lista exibe um pequeno círculo colorido no ícone diferenciando Lista Cronograma (com destaque visual), Tarefas adicionais e Ações extras.',
      },
      {
        name: 'Ações ao passar o mouse na árvore (+ Projeto, + Lista e Lixeira de Lista)',
        whoCanUse: '+ Projeto: Gestor · + Lista: Gestor/Op. Resp. · Excluir Lista: Operador/Gestor/SuperAdmin',
        howToUse:
          'Passe o cursor sobre uma Equipe, Projeto ou Lista na árvore lateral para revelar os atalhos de criação ou exclusão direta.',
      },
      {
        name: 'Notificações (ícone de sino) · Manual (?) · Seletor de Tema',
        whoCanUse: 'Todos os usuários',
        howToUse:
          'O sino abre a gaveta de Atribuições e Menções (com contador de não lidas). O "?" abre este Manual. O ícone de tema alterna entre Claro, Escuro e Automático.',
      },
      {
        name: 'Lembrete de Estimativa para Operadores (ao abrir o sistema)',
        whoCanUse: 'Operadores (exibido 1 vez por sessão quando houver atividades em aberto sem estimativa)',
        howToUse:
          'Ajuda a equipe a alimentar a inteligência de alocação: lista atividades sem horas estimadas e permite atribuir PP, P, M, G, GG ou Manual com apenas 1 clique antes de seguir trabalhando.',
      },
    ],
  },
  {
    id: 'screen-visao-geral-projeto',
    sectionId: 'visao-geral',
    screenName: 'Tela do Projeto — Cabeçalho e Aba Visão Geral (Overview)',
    whereToFind: 'Projetos → selecione um Projeto → aba Overview (ícone i)',
    purpose:
      'Apresenta o resumo executivo do projeto: progresso consolidado, contadores limpos de Etapas/Tarefas/Marcos, andamento por lista, equipe vinculada e demandas por prazo.',
    buttons: [
      {
        name: 'Abas do Projeto (Overview · Planejamento · Listas de tarefas · Pontos Focais)',
        whoCanUse: 'Assistente vê Listas e Pontos Focais; demais perfis veem Overview, Planejamento e Listas',
        howToUse:
          'Clique nos ícones no topo do projeto para alternar entre indicadores (i), roteiro PMBOK (calendário) e execução operacional (lista).',
      },
      {
        name: 'Status Report (documento) · Editar Projeto (lápis) · Excluir Projeto (lixeira) · Nova Lista (+)',
        whoCanUse: 'Status Report: exceto Assistente · Editar/Excluir: Gestor · Nova Lista: Gestor e Op. Resp.',
        howToUse:
          'Ficam no canto superior direito das abas do projeto. Clique no documento para gerar o Status Report em PDF ou no "+" para criar uma nova lista (em branco, modelo ou planilha).',
      },
      {
        name: 'Ir para Planejamento · Marcar relatório como enviado (Faixa de Lembrete)',
        whoCanUse: 'Gestor e Operador Responsável (quando o lembrete mensal estiver ativo)',
        howToUse:
          'Nos 5 dias anteriores ao dia configurado no planejamento (ou em atraso), confirme o envio mensal clicando em "Marcar relatório como enviado" para encerrar o alerta do mês.',
      },
      {
        name: 'Gerar Relatório (no card do projeto)',
        whoCanUse: 'Gestor, Operador e Visualizador',
        howToUse:
          'Abre o gerador de Relatório Geral/Executivo com opção de escolher período e exportar em PDF.',
      },
      {
        name: 'Botão Filtros → Aplicar (em Demandas do Projeto por Prazo)',
        whoCanUse: 'Todos com acesso à Visão Geral',
        howToUse:
          'Clique no ícone "Filtros", selecione a opção desejada (Todas, Em aberto, Vencidas, Próx. 7/15/30 dias) e clique em "Aplicar". Clique no "×" da tag ativa para remover rapidamente.',
      },
    ],
  },
  {
    id: 'screen-equipes-painel',
    sectionId: 'estrutura-trabalho',
    screenName: 'Equipes, Overview da Equipe e Painel da Equipe (Alocação e Superlotação)',
    whereToFind: 'Barra esquerda → Equipes (ou clique em uma Equipe na árvore lateral)',
    purpose:
      'Centraliza projetos, integrantes, produtividade por período e o gráfico de Alocação e Superlotação em Horas Úteis com Faixa ideal (4h–6h/dia).',
    buttons: [
      {
        name: '+ Nova Equipe · Abrir Equipe · Editar (lápis) · Excluir (lixeira)',
        whoCanUse: 'Criar/Editar/Excluir: Gestor · Abrir Equipe: todos os vinculados',
        howToUse:
          'Na listagem de Equipes, clique em "+ Nova Equipe" para cadastrar nome, sigla, cor e membros. Clique no card da equipe para abrir sua visão consolidada.',
      },
      {
        name: 'Abas da Equipe (Overview · Painel da Equipe · Demandas · Pontos Focais)',
        whoCanUse: 'Painel da Equipe: exclusivo Gestor · Demais abas: conforme perfil',
        howToUse:
          'Alterne entre o resumo consolidado da área, o Painel de entregas/alocação por colaborador, a lista completa de demandas da equipe e os contatos-chave.',
      },
      {
        name: 'Gráfico de Alocação e Superlotação (Filtro por funcionário · Por dia / Por semana · Barra clicável)',
        whoCanUse: 'Gestor (na aba Painel da Equipe)',
        howToUse:
          'Combina barras de horas úteis demandadas e linha de carga com a Faixa ideal (4h–6h/dia). Barras em vermelho indicam superlotação (>6h/dia), verde indica Faixa ideal e azul indica subaproveitamento (<4h/dia). Filtre por "Todos os integrantes" ou um funcionário específico, alterne o eixo X entre "Por dia" e "Por semana" e clique em qualquer barra para inspecionar e abrir as atividades que compõem aquela carga.',
      },
      {
        name: 'Botão Parâmetros (PP, P, M, G, GG, Jornada diária e Faixa ideal)',
        whoCanUse: 'Gestor (no card do Gráfico de Alocação)',
        howToUse:
          'Permite ajustar quantas horas úteis valem os tamanhos PP (1h), P (2h), M (4h), G (8h) e GG (16h), a jornada útil diária (padrão 8h) e os limites mínimo e máximo da Faixa ideal (padrão 4h a 6h).',
      },
      {
        name: 'Seletor de Período (Dia · Semana · Quinzena · Mês · Desde sempre) + Data (DD/MM/AAAA)',
        whoCanUse: 'Gestor (na aba Painel da Equipe)',
        howToUse:
          'Escolha a janela de apuração e a data de referência no formato DD/MM/AAAA para atualizar os contadores de entregas concluídas, em aberto, vencidas e tempo dedicado por integrante.',
      },
    ],
  },
  {
    id: 'screen-painel-entraves',
    sectionId: 'estrutura-trabalho',
    screenName: 'Painel de Pendências e Entraves',
    whereToFind: 'Barra esquerda → Entraves (ícone de triângulo de atenção)',
    purpose:
      'Reúne todos os entraves registrados nas atividades (dos projetos vinculados para Operadores e de todos os projetos para Gestores), facilitando acompanhamento, filtragem e resolução rápida.',
    buttons: [
      {
        name: 'Filtros do Painel (Com quem é o entrave · Equipe · Projeto · Status Em aberto/Solucionado · Busca)',
        whoCanUse: 'Operadores (seus projetos) e Gestores (todos os projetos) — oculto para Visualizadores',
        howToUse:
          'Combine os filtros no topo para localizar bloqueios com um ente interno ou externo específico, de determinada equipe ou projeto, ou alternar entre entraves em aberto e solucionados.',
      },
      {
        name: 'Ações em cada entrave (Concluir ✓ · Editar caneta · Excluir lixeira · Abrir atividade)',
        whoCanUse: 'Operadores (nos seus projetos) e Gestores',
        howToUse:
          'Clique em "✓" para marcar o entrave como solucionado (ou reabrir), no ícone de caneta para editar a descrição ou a parte envolvida, na lixeira para remover e no nome da atividade para abrir o Painel de Detalhes diretamente na aba Entraves.',
      },
    ],
  },
  {
    id: 'screen-tarefas-consolidadas',
    sectionId: 'estrutura-trabalho',
    screenName: 'Visão Consolidada de Tarefas (Atividades e Menções)',
    whereToFind: 'Barra esquerda → Tarefas (ou Visões Rápidas na árvore lateral)',
    purpose:
      'Reúne todas as tarefas visíveis ao usuário em uma única lista, com busca instantânea, painel unificado de filtros e a aba Menções para demandas com @usuário.',
    buttons: [
      {
        name: 'Seletor de Escopo (Todos os projetos / Projetos associados · Meus projetos · Minhas tarefas)',
        whoCanUse: 'Gestor e Operador (Assistente visualiza sempre apenas suas demandas)',
        howToUse:
          'Alterna rapidamente entre ver tudo que você acompanha, apenas projetos onde você é Operador Responsável ou somente atividades atribuídas a você.',
      },
      {
        name: 'Campo de Busca em tempo real (com botão ×)',
        whoCanUse: 'Todos com acesso à tela',
        howToUse:
          'Digite parte do nome da tarefa, descrição ou responsável para filtrar instantaneamente e visualizar o contador de resultados.',
      },
      {
        name: 'Botão Filtros (com painel flutuante, Limpar e Aplicar)',
        whoCanUse: 'Todos com acesso à tela',
        howToUse:
          'Clique no ícone "Filtros" para abrir o painel com Equipe, Projeto, Responsável, Alocado com (Todos, Ninguém, Internos ou Externos), Vencimento e Status. Escolha os critérios desejados e clique em "Aplicar" (ou "Limpar" para restaurar o padrão). Tags discretas aparecem ao lado para remover filtros individualmente.',
      },
      {
        name: 'Relatório diário por e-mail',
        whoCanUse: 'Gestor, Operador e Assistente',
        howToUse:
          'Fica no canto direito da barra de filtros. Abre o modal para ativar/desativar, escolher horário, pré-visualizar ou disparar o resumo diário por e-mail.',
      },
      {
        name: 'Abas Atividades e Menções',
        whoCanUse: 'Todos (Visualizador acessa Menções em modo leitura)',
        howToUse:
          'Alterne para "Menções" para ver todas as tarefas onde seu @usuário foi citado — inclusive de projetos externos (selo "Externo") — e clique na linha para responder no histórico.',
      },
    ],
  },
  {
    id: 'screen-demandas-proprias-focais',
    sectionId: 'estrutura-trabalho',
    screenName: 'Demandas Próprias e Pontos Focais',
    whereToFind: 'Demandas Próprias: Barra esquerda → Próprias · Pontos Focais: aba da Equipe ou do Projeto',
    purpose:
      'Demandas Próprias funciona como checklist privado de tarefas rápidas do colaborador; Pontos Focais concentra os contatos-chave dos projetos em consulta rápida.',
    buttons: [
      {
        name: 'Campo "Nova demanda própria" + Botão Adicionar (ou tecla Enter)',
        whoCanUse: 'Gestor, Operador e Assistente',
        howToUse:
          'Digite o título da demanda pessoal e pressione Enter ou clique em "+ Adicionar" para incluir imediatamente na sua lista individual.',
      },
      {
        name: 'Botão Filtros → Aplicar (Demandas Próprias)',
        whoCanUse: 'Gestor, Operador e Assistente',
        howToUse:
          'Clique em "Filtros", escolha Todas, Pendentes ou Concluídas e confirme em "Aplicar" (ou "Limpar" para voltar a ver todas).',
      },
      {
        name: 'Checkbox de conclusão · Editar (lápis ou duplo clique) · Excluir (lixeira)',
        whoCanUse: 'Dono da lista de Demandas Próprias',
        howToUse:
          'Marque a caixa à esquerda para concluir (registra a data em DD/MM/AAAA). Clique no lápis ou dê duplo clique no título para renomear e use a lixeira para remover.',
      },
      {
        name: 'Busca "Filtrar ponto focal..." (Tela de Pontos Focais)',
        whoCanUse: 'Todos os participantes vinculados (inclusive Assistentes e Visualizadores)',
        howToUse:
          'Digite nome, área, função, contato ou projeto para localizar instantaneamente qualquer stakeholder cadastrado no Planejamento PMBOK.',
      },
    ],
  },
  {
    id: 'screen-planejamento-pmbok',
    sectionId: 'planejamento-pmbok',
    screenName: 'Aba Planejamento do Projeto (PMBOK)',
    whereToFind: 'Projeto → aba Planejamento (ícone de calendário)',
    purpose:
      'Documenta toda a governança do projeto segundo boas práticas PMBOK e controla o lembrete automático de envio do relatório mensal.',
    buttons: [
      {
        name: 'Gerar Relatório de Planejamento · Anexar Relatório',
        whoCanUse: 'Gerar: todos com acesso à aba · Anexar: Gestor e Operador Responsável',
        howToUse:
          'Clique em "Gerar Relatório de Planejamento" para compilar todas as seções preenchidas em PDF/impressão, ou em "Anexar Relatório" para guardar documentos externos (até 450 KB).',
      },
      {
        name: 'Lembrete de Relatório Mensal (Ativar · Dia 1–31 · Marcar relatório como enviado)',
        whoCanUse: 'Gestor e Operador Responsável',
        howToUse:
          'Ative o interruptor e selecione o dia do mês. O sistema exibirá o alerta no projeto 5 dias antes da data até que você clique em "Marcar relatório como enviado".',
      },
      {
        name: 'Abas Internas (Escopo · Pessoas · Premissas e Restrições · Comunicação · Qualidade · Riscos) + Botões + Adicionar / Lixeira',
        whoCanUse: 'Edição: Gestor e Operador Responsável · Leitura: Operador e Visualizador',
        howToUse:
          'Navegue pelas 6 áreas e use "+ Adicionar" para inserir entregáveis, exclusões, stakeholders (que alimentam Pontos Focais), itens de comunicação, qualidade ou riscos com plano de mitigação.',
      },
    ],
  },
  {
    id: 'screen-listas-governanca',
    sectionId: 'listas-cronograma',
    screenName: 'Aba Listas de Tarefas — Governança Discreta, Círculos de Tipo e Cabeçalho da Lista',
    whereToFind: 'Projeto → aba Listas de tarefas (ícone de lista)',
    purpose:
      'Controla o versionamento das Listas Cronograma de forma discreta na própria barra do cronograma e identifica os tipos de lista por pequenos círculos coloridos.',
    buttons: [
      {
        name: 'Indicador discreto de governança na barra (Em planejamento · Em vigor · Modificando)',
        whoCanUse: 'Visualização: todos · Finalizar / Modificar / Salvar Nova Versão / Cancelar: Gestor e Operador Responsável',
        howToUse:
          'Integrado de forma limpa junto aos botões da barra (sem banners extensos). Mostra se o cronograma está em edição ou em vigor e oferece as ações de finalizar planejamento, abrir modificação com justificativa ou cancelar revisão.',
      },
      {
        name: 'Seletores de Lista com círculo colorido por tipo (Todas as listas / Nome de cada lista)',
        whoCanUse: 'Todos os participantes do projeto',
        howToUse:
          'O pequeno círculo colorido no ícone da lista (e no modal de seleção de tipo) associa rapidamente Lista Cronograma (com destaque visual próprio), Tarefas adicionais e Ações extras.',
      },
      {
        name: 'Editar Lista (lápis) e Excluir Lista (lixeira vermelha)',
        whoCanUse: 'Editar: Gestor e Op. Resp. · Excluir: Operador (projetos vinculados), Gestor e SuperAdmin',
        howToUse:
          'Ficam ao lado do nome da lista. Clique no lápis para renomear ou trocar o tipo; clique na lixeira para remover a lista e suas atividades após confirmação.',
      },
      {
        name: 'Expandir tudo · Recolher tudo · Salvar como modelo · Exportar PDF · Modo de visualização (olho) · + Adicionar item',
        whoCanUse: 'Expandir/Recolher/PDF/Modo: todos · Salvar modelo: Gestor/Operador · + Item: Gestor/Op. Resp.',
        howToUse:
          'Ficam no canto direito do cabeçalho da lista. Use o ícone de olho para alternar entre Lista, Kanban e Gantt; clique no botão "+" para criar Etapa, Marco ou Tarefa (em Ações extras, apenas Tarefa).',
      },
    ],
  },
  {
    id: 'screen-visualizacoes-arvore-kanban-gantt',
    sectionId: 'visualizacoes-progresso',
    screenName: 'Ações nas Linhas da Árvore, Estimativa 1 Clique, Indicador ⚠, Kanban e Gantt',
    whereToFind: 'Projeto → Listas de tarefas → alternar pelo ícone Modo de visualização (olho)',
    purpose:
      'Oferece três formas complementares de operar o cronograma, com destaque sutil de Etapas sobre Tarefas, sinalização discreta de entraves e estimativa de esforço em 1 clique.',
    buttons: [
      {
        name: 'Ações na linha da Árvore (Esforço 1 clique · Símbolo ⚠ de entrave · Arrastar ⋮⋮ · Lote · Checkbox ✓ · Alocado com · Assumir)',
        whoCanUse: 'Conforme perfil e governança do cronograma (⚠ e Entraves ocultos para Visualizador)',
        howToUse:
          'Etapas têm destaque visual sutil sobre Tarefas. Clique no indicador discreto de esforço (ex.: "M · 4h" ou "+ h") para definir PP, P, M, G, GG ou Manual em 1 clique. Atividades com entraves em aberto exibem um discreto símbolo de atenção (⚠) ao lado do título. Use a caixa de seleção para abrir a Barra de Ações em Lote.',
      },
      {
        name: 'Quadro Kanban (Botão + em Pendente · Arrastar cartão · Esforço 1 clique · Símbolo ⚠)',
        whoCanUse: 'Movimentação conforme regra do executor único e bloqueios',
        howToUse:
          'Arraste cartões entre Pendente, Em andamento, Em revisão, Concluído e Encerrado. Cada cartão exibe o símbolo discreto ⚠ quando há entrave em aberto (para Operadores/Gestores) e permite ajustar a estimativa de esforço em 1 clique no rodapé.',
      },
      {
        name: 'Linha do Tempo Gantt (Hoje · Dia/Semana/Mês · Expandir/Recolher tudo · + Nova Etapa · + Nova Tarefa)',
        whoCanUse: 'Navegação/escala: todos · + Nova Etapa/Tarefa: Gestor e Operador Responsável',
        howToUse:
          'Clique em "Hoje" para centralizar a linha vermelha da data atual, ajuste o zoom entre Dia, Semana ou Mês e clique em qualquer barra, sub-barra de assentamento ou marco para abrir os detalhes.',
      },
    ],
  },
  {
    id: 'screen-painel-detalhes',
    sectionId: 'glossario-campos',
    screenName: 'Painel Lateral de Detalhes da Atividade (4 Abas Inferiores)',
    whereToFind: 'Clique sobre qualquer Etapa, Tarefa, Marco ou notificação em qualquer tela',
    purpose:
      'Organiza a visualização da atividade em 4 abas compactas na parte inferior (apenas ícones, com nome exibido ao passar o mouse): Registro, Comentários, Entraves e Histórico.',
    buttons: [
      {
        name: 'Barra Inferior de 4 Abas Compactas (Registro · Comentários · Entraves · Histórico)',
        whoCanUse: 'Registro, Comentários e Histórico: todos conforme perfil · Entraves: oculta para Visualizador',
        howToUse:
          'Passe o cursor sobre cada ícone compacto no rodapé do painel para ver o nome da aba e clique para alternar sem poluir a tela: Registro (dados e execução), Comentários (@menções e notificações), Entraves (bloqueios operacionais) e Histórico (linha do tempo e registros sem menção).',
      },
      {
        name: 'Aba Registro — Esforço Estimado em 1 Clique (PP · P · M · G · GG · Manual) e Cronômetro',
        whoCanUse: 'Perfis operacionais (Gestor, Operador, Assistente)',
        howToUse:
          'Clique em um dos tamanhos pré-parametrizados (ou Manual para digitar horas personalizadas) para informar o esforço em horas úteis. O cronômetro registra o tempo trabalhado, que é descontado automaticamente do saldo restante no Painel da Equipe.',
      },
      {
        name: 'Aba Registro — Conclusão (✓) com Pop-up de Assumir sob demanda, Assentamentos, Checklist, Bloqueios e Anexos',
        whoCanUse: 'Concluir: executor atribuído · Demais campos conforme perfil',
        howToUse:
          'Se tentar concluir ou encerrar sem ser o executor, um pop-up pergunta se deseja assumir a atividade para concluir (sem avisos fixos na tela). Ao concluir a atividade, todos os entraves em aberto são automaticamente marcados como concluídos.',
      },
      {
        name: 'Aba Comentários — Conversa com @menções e notificações',
        whoCanUse: 'Perfis operacionais e colaboradores mencionados (Visualizador em leitura)',
        howToUse:
          'Exclusiva para comunicação com @usuário e autocompletar. Mencionar alguém envia notificação no sino e exibe a atividade na aba Menções da tela Tarefas.',
      },
      {
        name: 'Aba Entraves — Registrar, Editar (caneta), Concluir (✓) e Excluir (lixeira) com Parte Envolvida',
        whoCanUse: 'Operadores, Gestores e SuperAdmin (invisível para Visualizadores)',
        howToUse:
          'Crie um ou mais registros de entrave informando opcionalmente com quem ocorreu (Ninguém, ente Interno ou ente Externo, no mesmo padrão de "Alocado com"). Use a caneta para editar, "✓" para concluir e a lixeira para excluir.',
      },
      {
        name: 'Aba Histórico — Registro cronológico puro (sem @menções)',
        whoCanUse: 'Perfis operacionais (leitura para Visualizador)',
        howToUse:
          'Mantém a trilha de auditoria automática e permite gravar notas de registro operacional sem disparar menções ou notificações.',
      },
    ],
  },
  {
    id: 'screen-biblioteca-modelos',
    sectionId: 'modelos-planilha',
    screenName: 'Biblioteca de Modelos e Modal de Importação via Planilha',
    whereToFind: 'Barra esquerda → Modelos (ou dentro do modal "Nova Lista")',
    purpose:
      'Permite criar, manter, importar por Excel/CSV e aplicar estruturas padronizadas de cronograma em novos projetos com poucos cliques.',
    buttons: [
      {
        name: 'Planilha Molde (.xlsx)',
        whoCanUse: 'Gestor e Operador',
        howToUse:
          'Faz o download imediato do arquivo oficial "planilha_molde_cronograma.xlsx" já formatado com as 8 colunas (incluindo ASSENTAMENTOS) e exemplos prontos.',
      },
      {
        name: 'Importar Excel / CSV',
        whoCanUse: 'Gestor e Operador',
        howToUse:
          'Abre o modal para selecionar um arquivo .xlsx, .xls ou .csv (inclusive separado por ponto e vírgula em UTF-8), validar automaticamente hierarquia/IDs/assentamentos e importar como novo modelo ou lista.',
      },
      {
        name: '+ Novo Modelo · Editar · Duplicar · Excluir',
        whoCanUse: 'Criar/Editar/Duplicar: Gestor e Operador · Excluir: exclusivo Gestor',
        howToUse:
          'Monte manualmente a árvore de Etapas, Tarefas, Marcos, prazos relativos (+Nd) e assentamentos no construtor visual ou duplique um modelo existente para adaptá-lo.',
      },
      {
        name: 'Criar Lista a partir do Modelo (Instanciar)',
        whoCanUse: 'Gestor e Operador Responsável do projeto de destino',
        howToUse:
          'Selecione o modelo na coluna esquerda, escolha o Projeto de destino e o nome da nova lista na área "Instanciar Modelo como Nova Lista" e clique no botão para gerar toda a estrutura automaticamente.',
      },
    ],
  },
  {
    id: 'screen-usuarios-relatorios',
    sectionId: 'relatorios-email',
    screenName: 'Usuários e Convites · Status Report Executivo · Relatório Diário',
    whereToFind: 'Usuários: Barra esquerda → Usuários · Relatórios: Cabeçalho do Projeto/Equipe ou Tela Tarefas',
    purpose:
      'Administra licenças e acessos da empresa e oferece comunicação executiva em PDF e resumos automáticos diários por e-mail.',
    buttons: [
      {
        name: 'Enviar Convite · Alterar Perfil/Cargo · Reenviar convite · Ativar/Inativar · Resetar acessos dos convidados',
        whoCanUse: 'Gestor e SuperAdmin (na tela Usuários)',
        howToUse:
          'Acompanhe as barras de cota (Operação e Visualizadores), convide novos usuários por e-mail, ajuste perfis diretamente na tabela ou inative uma conta para liberar a vaga sem perder o histórico.',
      },
      {
        name: 'Imprimir / Salvar PDF · Exportar PDF Oficial · Opção "Incluir Pendências e Entraves"',
        whoCanUse: 'Gestor, Operador e Visualizador (opção de entraves disponível para Operadores e Gestores)',
        howToUse:
          'No modal de Status Report (botão documento no projeto) ou Gerar Relatório, escolha o período desejado e marque ou desmarque a opção de incluir Pendências e Entraves antes de gerar o documento consolidado (Ações extras permanecem fora dos relatórios).',
      },
      {
        name: 'Abas Meu Relatório / Equipe · Ativar envio · Pré-visualizar · Salvar e Enviar Agora (Relatório Diário)',
        whoCanUse: 'Meu Relatório: Gestor, Operador e Assistente · Aba Equipe: Gestor',
        howToUse:
          'Abra pelo botão "Relatório diário por e-mail" na tela Tarefas, configure horário, fuso e conteúdo, visualize a prévia exata do e-mail e salve ou dispare imediatamente.',
      },
    ],
  },
];

export const MANUAL_ROLE_PROFILES: ReadonlyArray<ManualRoleProfile> = [
  {
    id: 'superadmin',
    name: 'SuperAdmin',
    scope: 'Administrador da Plataforma',
    bullets: [
      'Gerencia todas as empresas (ambientes) cadastradas na plataforma.',
      'Define validade contratual, limite de licenças operacionais, limite de visualizadores e status ativo/desativado de cada empresa.',
      'Cadastra o Gestor inicial de cada empresa e acompanha a operação global da plataforma, podendo entrar em qualquer ambiente com privilégios plenos de gestão (incluindo excluir listas).',
    ],
  },
  {
    id: 'gestor',
    name: 'Gestor',
    scope: 'Administrador da Empresa',
    bullets: [
      'Controle completo dentro da empresa: cria, edita e exclui Equipes, Projetos, Listas e Atividades.',
      'Convida novos usuários, altera perfis/cargos e ativa ou inativa contas dentro das cotas contratadas.',
      'Gerencia o ciclo de vida do cronograma, dependências, Biblioteca de Modelos (único perfil que pode excluir modelos), Painel de Entraves de todos os projetos e Relatório Diário da equipe.',
      'Acessa o Painel da Equipe com o Gráfico de Alocação e Superlotação em Horas Úteis e configura os parâmetros de esforço (PP, P, M, G, GG, jornada útil e Faixa ideal).',
    ],
  },
  {
    id: 'operador',
    name: 'Operador',
    scope: 'Execução, Entraves e Modelos (+ autonomia total se for Responsável de Projeto)',
    bullets: [
      'Visualiza todos os projetos aos quais está vinculado, acessa o Painel de Entraves desses projetos e pode excluir listas mediante confirmação.',
      'Edita campos operacionais (status, prioridade, esforço estimado PP/P/M/G/GG/Manual, descrição, checklist, assentamentos e Alocado com, timer, anexos, Comentários, Entraves e Histórico) e conclui ou reabre suas tarefas.',
      'Recebe lembrete amigável ao abrir o sistema quando há atividades em aberto sem estimativa de esforço, podendo preencher com 1 clique.',
      'Cria, edita, duplica e importa Modelos de Cronograma (não pode excluir modelos), acessa Demandas Próprias e configura seu Relatório Diário por E-mail.',
    ],
    highlight:
      'Operador Responsável de Projeto: quando designado pelo Gestor em um projeto específico, ganha autonomia completa naquele projeto para editar Planejamento PMBOK, criar/editar/excluir listas, finalizar/modificar cronograma, criar/excluir tarefas, ajustar datas/pesos/dependências, reatribuir responsáveis e usar o botão Assumir.',
  },
  {
    id: 'assistente',
    name: 'Assistente',
    scope: 'Execução Direcionada',
    bullets: [
      'Visualiza exclusivamente as atividades atribuídas diretamente a ele e a lista de Pontos Focais dos projetos vinculados.',
      'Não acessa a aba Visão Geral nem Planejamento PMBOK, e não vê tarefas atribuídas a outros colegas.',
      'Pode atualizar status, prioridade, esforço estimado, data de finalização (DD/MM/AAAA), recorrência (em listas não-cronograma), descrição, assentamentos (e Alocado com), checklist, cronômetro, anexos, Comentários e Histórico, além de concluir/reabrir suas próprias atividades.',
      'Possui acesso às Demandas Próprias e ao próprio Relatório Diário por E-mail.',
    ],
  },
  {
    id: 'visualizador',
    name: 'Visualizador',
    scope: 'Consulta (Somente Leitura)',
    bullets: [
      'Acesso somente leitura aos projetos vinculados: Visão Geral, Planejamento, Pontos Focais, Lista, Kanban e Gantt.',
      'Pode usar o botão Filtros, pesquisar e consultar detalhes, anexos e relatórios.',
      'Não visualiza Pendências e Entraves (nem o ícone ⚠, nem a aba Entraves, nem o Painel de Entraves).',
      'Não pode criar, editar, concluir ou excluir registros, nem registrar tempo, estimar esforço, usar Demandas Próprias, ser atribuído como responsável ou aparecer na lista de Alocado com.',
    ],
  },
];

export const PERMISSION_MATRIX_ROWS: ReadonlyArray<PermissionMatrixRow> = [
  {
    action: 'Gerenciar usuários e convites',
    gestor: 'Sim',
    operadorResponsavel: 'Não',
    operador: 'Não',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Criar, editar e excluir Equipes e Projetos',
    gestor: 'Sim',
    operadorResponsavel: 'Não',
    operador: 'Não',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Acessar Painel da Equipe (entregas e horas por período)',
    gestor: 'Sim',
    operadorResponsavel: 'Não',
    operador: 'Não',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Ver Visão Geral e Planejamento do Projeto',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Leitura',
    assistente: 'Não',
    visualizador: 'Leitura',
  },
  {
    action: 'Editar Planejamento (PMBOK) e confirmar Relatório Mensal',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Não',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Gerenciar Pontos Focais do Projeto',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Consulta',
    assistente: 'Consulta',
    visualizador: 'Consulta',
  },
  {
    action: 'Criar e renomear Listas do Projeto',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Não',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Excluir Listas do Projeto (com confirmação)',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Sim (vinculados)',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Gerenciar Ciclo do Cronograma (Finalizar / Modificar)',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Não',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Criar/excluir atividades e editar estrutura, prazos e bloqueios',
    gestor: 'Sim*',
    operadorResponsavel: 'Sim*',
    operador: 'Não',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Reatribuir responsável / clicar no ícone Assumir',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Não',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Editar campos operacionais (status, assentamentos, Alocado com, checklist, timer, anexos)',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Suas tarefas',
    assistente: 'Suas tarefas',
    visualizador: 'Não',
  },
  {
    action: 'Concluir, encerrar ou reabrir atividade',
    gestor: 'Só executor',
    operadorResponsavel: 'Só executor',
    operador: 'Só executor',
    assistente: 'Só executor',
    visualizador: 'Não',
  },
  {
    action: 'Criar, editar, duplicar e importar Modelos',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Sim',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Excluir Modelos de Cronograma',
    gestor: 'Sim',
    operadorResponsavel: 'Não',
    operador: 'Não',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Usar Demandas Próprias',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Sim',
    assistente: 'Sim',
    visualizador: 'Não',
  },
  {
    action: 'Gerar Status Report Executivo / PDF',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Sim',
    assistente: 'Não',
    visualizador: 'Consulta',
  },
  {
    action: 'Configurar Relatório Diário por E-mail',
    gestor: 'Próprio + Equipe',
    operadorResponsavel: 'Próprio',
    operador: 'Próprio',
    assistente: 'Próprio',
    visualizador: 'Não',
  },
  {
    action: 'Definir estimativa de esforço em horas úteis (PP, P, M, G, GG ou Manual)',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Sim',
    assistente: 'Suas tarefas',
    visualizador: 'Não',
  },
  {
    action: 'Configurar parâmetros de esforço (PP–GG / Faixa ideal) e ver gráfico de alocação',
    gestor: 'Sim',
    operadorResponsavel: 'Não',
    operador: 'Não',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Registrar Pendências e Entraves e acessar o Painel de Entraves',
    gestor: 'Sim (todos projetos)',
    operadorResponsavel: 'Sim (seus projetos)',
    operador: 'Sim (seus projetos)',
    assistente: 'Não',
    visualizador: 'Não (oculto)',
  },
  {
    action: 'Receber notificações e responder em @Menções na aba Comentários (inclusive projetos externos)',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Sim',
    assistente: 'Sim',
    visualizador: 'Leitura',
  },
];

export const LIST_TYPE_RULES: ReadonlyArray<ListTypeRuleRow> = [
  {
    name: 'Lista Cronograma',
    versioned: 'Sim (trava quando Em vigor)',
    inReports: 'Sim',
    allowedTypes: 'Etapa, Tarefa e Marco',
    recurrence: 'Não',
    whenToUse:
      'Cronograma principal e entregas formais acordadas. Protegida contra mudanças acidentais quando o planejamento entra em vigor.',
  },
  {
    name: 'Tarefas adicionais',
    versioned: 'Não (sempre editável)',
    inReports: 'Sim',
    allowedTypes: 'Etapa, Tarefa e Marco',
    recurrence: 'Sim (em Tarefas)',
    whenToUse:
      'Demandas complementares ou rotinas periódicas que entram nos relatórios, mas precisam de agilidade sem abrir revisão de cronograma.',
  },
  {
    name: 'Ações extras',
    versioned: 'Não (sempre editável)',
    inReports: 'Não (fora dos relatórios)',
    allowedTypes: 'Somente Tarefa',
    recurrence: 'Sim (em Tarefas)',
    whenToUse:
      'Ações paralelas, controles internos ou tarefas pontuais que não devem impactar os relatórios enviados ao cliente.',
  },
];

export const ACTIVITY_FIELD_GLOSSARY: ReadonlyArray<ActivityFieldGlossaryItem> = [
  {
    id: 'conclusao',
    field: 'Caixa de Conclusão (✓) e Pop-up Assumir para Concluir',
    meaning:
      'Marca a atividade como Concluída ou a reabre. Quando existe uma dependência impedindo a conclusão, o botão exibe um ícone de cadeado. Ao concluir uma atividade (individualmente, em lote ou por cascata), todos os entraves ainda em aberto registrados nela são automaticamente marcados como concluídos.',
    rules:
      'Somente o responsável atribuído (executor) pode concluir, encerrar ou reabrir. Não há alertas fixos no painel: se outro colaborador com permissão tentar concluir sem ser o executor, o sistema exibe um pop-up perguntando se deseja assumir a atividade para concluir.',
  },
  {
    id: 'nome',
    field: 'Nome da atividade',
    meaning: 'Título principal exibido nas listas, Kanban, Gantt e relatórios (até 240 caracteres).',
    rules:
      'Campo estrutural: editável por Gestor ou Operador Responsável (em Lista Cronograma, apenas nos estados Em planejamento ou Modificando).',
  },
  {
    id: 'nivel-hierarquico',
    field: 'Nível hierárquico',
    meaning:
      'Define a natureza do item: Etapa (fase/agrupador macro na raiz que aceita peso), Tarefa (ação executável com suporte a sub-tarefas, checklist, assentamentos e recorrência em listas não-cronograma) ou Marco (evento pontual sem data de início separada nem filhos).',
    rules:
      'Campo estrutural. Listas do tipo Ações extras aceitam somente Tarefa. Alterar uma Tarefa para Etapa ou Marco remove eventual recorrência configurada.',
  },
  {
    id: 'peso-etapa',
    field: 'Peso da etapa',
    context: 'Somente Etapa',
    meaning:
      'Número maior que zero (padrão 1, aceita decimais como 1.5 ou 2.5) que define a representatividade desta etapa no cálculo de progresso total da lista e do projeto.',
    rules: 'Campo estrutural: editável por Gestor ou Operador Responsável.',
  },
  {
    id: 'status',
    field: 'Status',
    meaning:
      'Situação atual da atividade exibida de forma discreta (ponto colorido + texto): Pendente, Em andamento, Em revisão, Concluído ou Encerrado (fechada/cancelada sem entrega normal).',
    rules:
      'Campo operacional. Concluído, Encerrado e reabertura exigem ser o executor atribuído. Bloqueios de início impedem avançar para Em andamento/Em revisão; bloqueios de término impedem Concluído/Encerrado.',
  },
  {
    id: 'prioridade',
    field: 'Prioridade',
    meaning: 'Nível de urgência: Baixa, Normal, Alta ou Urgente.',
    rules: 'Campo operacional. Utilizada em ordenação e destaque visual nas listas e no Relatório Diário.',
  },
  {
    id: 'data-inicio',
    field: 'Data de início (DD/MM/AAAA)',
    context: 'Oculto para Marco',
    meaning:
      'Data prevista para iniciar a execução da etapa ou tarefa no padrão brasileiro DD/MM/AAAA. Alimenta a barra da atividade na visualização Gantt.',
    rules:
      'Campo estrutural. Aceita digitação direta ou seleção no calendário. Se preenchida com data posterior ao vencimento, o vencimento é ajustado automaticamente.',
  },
  {
    id: 'vencimento',
    field: 'Vencimento / Término (ou Data do marco) — DD/MM/AAAA',
    meaning:
      'Prazo final previsto de entrega ou data exata do Marco no padrão DD/MM/AAAA. Base para sinalização de atrasos, filtros de prazo e alertas no Relatório Diário.',
    rules:
      'Campo estrutural. Se preenchida com data anterior ao início, a data de início é ajustada automaticamente.',
  },
  {
    id: 'data-finalizacao',
    field: 'Data de finalização (DD/MM/AAAA)',
    context: 'Oculto para Visualizador',
    meaning:
      'Registro operacional da data efetiva em que a atividade foi realmente entregue no padrão DD/MM/AAAA (pode ser diferente do vencimento planejado).',
    rules:
      'Campo operacional. Preenchida automaticamente ao concluir e ajustável manualmente para controle de entregas.',
  },
  {
    id: 'recorrencia',
    field: 'Recorrência automática',
    context: 'Exclusiva para Tarefas em listas não-cronograma',
    meaning:
      'Permite repetir tarefas rotineiras automaticamente em listas Tarefas adicionais e Ações extras nas frequências Semanal (+7 dias), Quinzenal (+15 dias) ou Mensal (+1 mês calendário ajustado ao último dia do mês).',
    rules:
      'Campo operacional — nunca disponível em Lista Cronograma. Ao concluir, gera automaticamente o próximo ciclo (ex.: Ciclo #2) com status Pendente, datas recalculadas, checklist e assentamentos zerados, sem copiar anexos antigos e com proteção contra duplicidade.',
  },
  {
    id: 'responsavel',
    field: 'Responsável + Ícone Assumir + Sugestão de menor carga',
    meaning:
      'Define o colaborador executor da atividade. Apenas contas ativas dos perfis Gestor, Operador ou Assistente podem ser atribuídas (Visualizadores não aparecem).',
    rules:
      'Gestor e Operador Responsável podem atribuir ou reatribuir. Na Lista em Árvore, o botão Assumir aparece como um ícone discreto ao lado do responsável; no Painel de Detalhes, a Sugestão de menor carga indica automaticamente o Assistente com menos atividades abertas.',
  },
  {
    id: 'esforco-estimado',
    field: 'Esforço estimado em horas úteis (PP · P · M · G · GG · Manual)',
    context: '1 clique na Lista, Kanban, Lembrete e Aba Registro',
    meaning:
      'Define a quantidade estimada de horas úteis que a atividade demanda usando os tamanhos parametrizados pelo Gestor (padrão: PP = 1h, P = 2h, M = 4h, G = 8h, GG = 16h) ou um valor Manual personalizado. Alimenta o Gráfico de Alocação e Superlotação no Painel da Equipe.',
    rules:
      'Campo operacional de preenchimento discreto em 1 clique. O sistema desconta automaticamente as horas já registradas no cronômetro e divide o saldo restante pelos dias úteis (seg–sex, 8h/dia) até o vencimento. Operadores recebem um lembrete ao abrir o sistema quando há tarefas abertas sem estimativa.',
  },
  {
    id: 'tempo-dedicado',
    field: 'Tempo dedicado (Timer)',
    meaning:
      'Cronômetro opcional por colaborador com ações Iniciar, Pausar, Retomar, Finalizar e Descartar. Mantém a contagem correta mesmo quando pausado e retomado em dias diferentes.',
    rules:
      'Campo operacional. Ao Finalizar, registra o tempo no Histórico, acumula no Total dedicado da atividade e reduz automaticamente as horas restantes consideradas no Gráfico de Alocação do Painel da Equipe.',
  },
  {
    id: 'descricao',
    field: 'Descrição',
    meaning:
      'Texto livre para instruções detalhadas, escopo operacional, links externos e orientações da tarefa. Aceita @menções com autocompletar para chamar qualquer colaborador ativo da empresa.',
    rules:
      'Campo operacional. Salva automaticamente ao sair do campo e dispara notificação na aba Menções para novos colaboradores mencionados com @usuário.',
  },
  {
    id: 'assentamentos',
    field: 'Divisão em Assentamentos e campo "Alocado com"',
    context: 'Atividades sem filhos que não sejam Etapa',
    meaning:
      'Fraciona o progresso da tarefa em sub-entregas com peso percentual (ex.: Levantamento 30%, Execução 50%, Validação 20%) e campo opcional "Alocado com" (colaborador interno ativo — exceto Visualizador — ou pessoa/entidade externa) para indicar rapidamente com quem está ou de quem depende cada fatia. Também pode ser filtrada pelo botão Filtros ("Alocado com": Todos, Ninguém, Internos ou Externos) e importada em lote pela coluna ASSENTAMENTOS da Planilha Molde fechando 100%.',
    rules:
      'Campo operacional. Quando ativada, a soma dos percentuais deve fechar exatamente 100% — o painel bloqueia o fechamento até totalizar 100% ou desativar a opção. O campo "Alocado com" é opcional, editável a qualquer momento no painel ou direto na Lista em Árvore, e serve apenas para controle visual (não transfere a tarefa nem aparece nas atividades do alocado). A conclusão automática respeita bloqueios de dependência e o Checklist obrigatório.',
  },
  {
    id: 'checklist',
    field: 'Checklist obrigatório',
    meaning:
      'Lista de verificação obrigatória de passos da atividade (ex.: Confirmar pauta, Enviar convite, Registrar ata). Quando cadastrada, todos os itens precisam ser marcados antes de finalizar a atividade.',
    rules:
      'Campo operacional. Enquanto houver qualquer item pendente no checklist obrigatório, o sistema bloqueia a finalização da atividade (inclusive na conclusão automática por assentamentos ou etapas). Em tarefas recorrentes, todos os itens são copiados desmarcados para o novo ciclo.',
  },
  {
    id: 'dependencias',
    field: 'Dependências / Bloqueios (FS, SS, FF, SF)',
    meaning:
      'Vínculos lógicos entre atividades do projeto: FS (Término → Início: só inicia e conclui após a predecessora concluir), SS (Início → Início: só inicia após a predecessora iniciar), FF (Término → Término: só conclui após a predecessora concluir) e SF (Início → Término: só conclui após a predecessora iniciar).',
    rules:
      'Campo estrutural: gerenciado por Gestor ou Operador Responsável. O sistema impede automaticamente ciclos circulares entre tarefas.',
  },
  {
    id: 'anexos',
    field: 'Anexos',
    meaning:
      'Documentos e evidências anexados à atividade (PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, CSV, TXT, MD, PNG, JPG, WEBP, ZIP).',
    rules:
      'Campo operacional. Limite máximo de 450 KB por arquivo para armazenamento seguro na nuvem. Disponível para download direto por quem tem acesso à atividade.',
  },
  {
    id: 'comentarios',
    field: 'Aba Comentários (com @Menções e Notificações)',
    context: 'Aba inferior Comentários',
    meaning:
      'Espaço dedicado para conversa e alinhamento da equipe na atividade, sendo o único canal de registro com suporte a @menções com autocompletar e disparo de notificações no sino e na aba Menções.',
    rules:
      'Separada do Histórico para manter conversas limpas. Qualquer colaborador com permissão operacional — ou citado com @usuário mesmo sem pertencer ao projeto — pode comentar e mencionar colegas.',
  },
  {
    id: 'entraves',
    field: 'Aba Pendências e Entraves',
    context: 'Aba inferior Entraves · Invisível para Visualizador',
    meaning:
      'Permite criar um ou mais registros de entraves/pendências na atividade, informando opcionalmente com quem ocorreu (Ninguém, ente Interno ou ente Externo, no mesmo formato de "Alocado com"), com botões de editar (caneta), concluir (✓) e excluir (lixeira). Sinaliza a atividade com um discreto símbolo de atenção (⚠) na Lista e no Kanban.',
    rules:
      'Visível apenas para Operadores, Gestores e SuperAdmin (nunca aparece para Visualizadores). Consolidado no Painel de Entraves, opcional na geração de relatórios e solucionado automaticamente quando a atividade é concluída.',
  },
  {
    id: 'historico',
    field: 'Aba Histórico (Registro Cronológico)',
    context: 'Aba inferior Histórico',
    meaning:
      'Linha do tempo cronológica com eventos automáticos da atividade (criação, status, prazo, responsável, esforço, tempo registrado, recorrência) e anotações manuais de registro operacional.',
    rules:
      'Focado apenas em registro e auditoria: não aceita @menções nem dispara notificações (para chamar ou notificar colegas, utilize a aba Comentários).',
  },
];

export const SPREADSHEET_MOLDE_COLUMNS: ReadonlyArray<SpreadsheetColumnItem> = [
  {
    column: 'ID',
    required: 'Recomendada',
    acceptedValues: 'Código único da linha para montar a hierarquia (ex.: 1, 2, E1, T1). Não pode repetir.',
    example: '1',
  },
  {
    column: 'ID_PAI',
    required: 'Opcional',
    acceptedValues: 'ID da Etapa ou Tarefa pai. Deixe vazio para itens na raiz. Etapas ficam sempre na raiz.',
    example: '1',
  },
  {
    column: 'TIPO',
    required: 'Sim',
    acceptedValues: 'Etapa, Tarefa ou Marco (listas "Ações extras" aceitam somente Tarefa).',
    example: 'Tarefa',
  },
  {
    column: 'NOME',
    required: 'Sim',
    acceptedValues: 'Título da etapa, tarefa ou marco (até 240 caracteres).',
    example: 'Validar documentação',
  },
  {
    column: 'PRIORIDADE',
    required: 'Opcional',
    acceptedValues: 'Baixa, Normal, Alta ou Urgente (padrão: Normal).',
    example: 'Alta',
  },
  {
    column: 'PRAZO_DIAS_OU_DATA',
    required: 'Opcional',
    acceptedValues: 'Número de dias a partir de hoje (0 a 3650, ex.: 7 ou +7) OU data (DD/MM/AAAA, AAAA-MM-DD ou data Excel).',
    example: '7 ou 20/12/2026',
  },
  {
    column: 'DESCRICAO',
    required: 'Opcional',
    acceptedValues: 'Descrição operacional detalhada da atividade (até 4.000 caracteres).',
    example: 'Revisar entregas técnicas',
  },
  {
    column: 'ASSENTAMENTOS',
    required: 'Opcional',
    acceptedValues:
      'Assentamentos da atividade separados por vírgula (,) ou quebra de linha (até 50 itens). A ponderação é dividida igualmente arredondando para totalizar 100% (não aplicável a Etapas ou itens com subitens).',
    example: 'Levantamento, Execução, Validação',
  },
];

export const MANUAL_FAQ_ITEMS: ReadonlyArray<ManualFaqItem> = [
  {
    id: 'faq-filtros-popover',
    question: 'Como funcionam os novos botões de Filtros e o botão Aplicar nas telas?',
    answer:
      'Em todas as telas com filtragem (Tarefas, Listas/Kanban/Gantt do Projeto, Visão Geral de Projetos e Equipes, Todas as Demandas da Equipe e Demandas Próprias), clique no botão com ícone "Filtros" para abrir o painel flutuante. Selecione quantas opções quiser (como Equipe, Projeto, Responsável, Alocado com, Vencimento ou Status) e clique em "Aplicar" para confirmar. Quando houver filtros ativos, o botão mostra o contador e tags discretas aparecem ao lado para remover cada filtro com um clique (ou use "Limpar" dentro do painel).',
  },
  {
    id: 'faq-alocado-com',
    question: 'Para que serve o campo "Alocado com" nos assentamentos e ele aparece nas tarefas da pessoa?',
    answer:
      'O campo "Alocado com" permite registrar com quem está ou de quem depende cada assentamento — podendo ser um colaborador interno ativo (exceto Visualizador) ou uma pessoa/órgão externo (ex.: "Órgão Regulador"). Ele é opcional, editável a qualquer momento no Painel de Detalhes ou direto na Lista em Árvore, e serve apenas para controle visual e filtragem (via botão Filtros → "Alocado com", incluindo a opção "Ninguém"). Ele não transfere a responsabilidade da tarefa nem aparece nas atividades do alocado.',
  },
  {
    id: 'faq-esforco-alocacao',
    question: 'Como funciona a estimativa PP/P/M/G/GG/Manual e o Gráfico de Alocação e Superlotação?',
    answer:
      'Cada atividade pode receber uma estimativa de esforço em horas úteis com 1 clique (PP 1h, P 2h, M 4h, G 8h, GG 16h ou valor Manual — padrões ajustáveis pelo Gestor no botão Parâmetros). Para evitar que fique sem preenchimento, Operadores veem um lembrete amigável ao abrir o sistema listando atividades em aberto sem estimativa. No Painel da Equipe, o gráfico desconta as horas já registradas no cronômetro, divide o saldo restante pelos dias úteis (seg–sex, 8h/dia) até o vencimento e plota barras + linha de carga sobre a Faixa ideal (4h a 6h/dia): vermelho indica superlotado (>6h/dia), verde indica Faixa ideal e azul indica subaproveitado (<4h/dia), com filtro por funcionário e visualização Por dia ou Por semana.',
  },
  {
    id: 'faq-entraves',
    question: 'Quem vê Pendências e Entraves, como funciona o Painel de Entraves e o que ocorre ao concluir a atividade?',
    answer:
      'Pendências e Entraves (aba Entraves no Painel de Detalhes, ícone ⚠ discreto na Lista/Kanban e Painel de Entraves na barra esquerda) são exclusivos de Operadores (nos seus projetos) e Gestores (em todos os projetos) — Visualizadores não têm acesso. Cada entrave pode indicar com quem ocorreu (Ninguém, ente Interno ou ente Externo) e possui botões de editar (caneta), concluir (✓) e excluir (lixeira). Ao concluir a atividade, todos os seus entraves em aberto são automaticamente marcados como concluídos. Na geração de relatórios, quem exporta escolhe se deseja incluir ou omitir os entraves.',
  },
  {
    id: 'faq-comentarios-vs-historico',
    question: 'Qual a diferença entre as abas Comentários e Histórico no Painel de Detalhes?',
    answer:
      'O Painel de Detalhes foi dividido em 4 abas compactas inferiores (Registro, Comentários, Entraves e Histórico). A aba Comentários é dedicada à troca de mensagens com @menções e disparo de notificações no sino e em Tarefas → Menções. Já a aba Histórico serve exclusivamente para o registro cronológico de eventos e anotações operacionais, sem disparar menções ou notificações.',
  },
  {
    id: 'faq-concluir',
    question: 'Por que não consigo clicar no botão de concluir uma tarefa?',
    answer:
      'Verifique três regras: (1) Regra do Executor Único — somente o responsável atribuído pode concluir ou encerrar a atividade (se você tiver permissão para assumir e tentar concluir a tarefa de outro colega, um pop-up perguntará se deseja assumi-la para concluir); (2) Dependência ativa — se aparecer um cadeado, abra Dependências / Bloqueios para ver qual predecessora precisa concluir ou iniciar antes; (3) Checklist obrigatório — todos os itens do checklist precisam estar marcados antes de finalizar. Ao concluir, todos os entraves abertos da atividade são solucionados automaticamente.',
  },
  {
    id: 'faq-encerrado-voltar',
    question: 'Qual a diferença entre Concluído e Encerrado — e consigo voltar atrás se encerrei sem querer?',
    answer:
      'Concluído indica que a entrega foi realizada (conta como 100% no progresso e aparece levemente esmaecida na lista). Encerrado indica cancelamento ou arquivamento administrativo sem entrega (fica oculto por padrão no filtro "Não encerradas"). Para voltar atrás, abra o botão "Filtros", troque Status para "Todas" ou "Encerradas", clique em "Aplicar", abra a atividade e altere o status de volta para Pendente ou Em andamento (pelo responsável ou após clicar em Assumir).',
  },
  {
    id: 'faq-editar-cronograma',
    question: 'Por que não consigo alterar o nome, prazo ou excluir um item da lista?',
    answer:
      'Provavelmente o item está em uma "Lista Cronograma" cujo status está "Em vigor". Para alterar estrutura, datas (DD/MM/AAAA), pesos ou bloqueios, um Gestor ou Operador Responsável deve usar o indicador discreto de governança na barra do cronograma para clicar em "Modificar", aplicar os ajustes e salvar informando a justificativa da revisão.',
  },
  {
    id: 'faq-recorrencia',
    question: 'Por que o campo de Recorrência Automática não aparece na minha atividade?',
    answer:
      'A recorrência automática é exclusiva para atividades do tipo Tarefa criadas em listas "Tarefas adicionais" ou "Ações extras". Listas do tipo "Lista Cronograma" não possuem recorrência para preservar o controle de versões.',
  },
  {
    id: 'faq-fechar-painel',
    question: 'Por que o sistema impede fechar o painel de detalhes de uma tarefa?',
    answer:
      'Quando a "Divisão em Assentamentos" está ativada, a soma dos percentuais cadastrados precisa fechar exatamente 100%. Ajuste os pesos até totalizar 100% ou desative a divisão em assentamentos para fechar normalmente.',
  },
  {
    id: 'faq-planilha',
    question: 'Por que minha planilha foi rejeitada ao importar?',
    answer:
      'Use sempre a Planilha Molde oficial (planilha_molde_cronograma.xlsx) preservando os nomes das colunas na primeira linha, sem ultrapassar 100 itens nem 5 MB, sem IDs duplicados ou ciclos em ID_PAI. Em listas "Ações extras", todas as linhas devem ter TIPO = Tarefa.',
  },
  {
    id: 'faq-planilha-assentamentos',
    question: 'Como funciona a coluna ASSENTAMENTOS e posso importar CSV separado por ponto e vírgula (;)?',
    answer:
      'Na coluna ASSENTAMENTOS da Planilha Molde, informe os assentamentos separados por vírgula (ex.: Levantamento, Execução, Validação). O sistema ativa a divisão automaticamente e divide os pesos de forma igualitária arredondando para fechar exatamente 100% (ex.: 3 itens = 33,33%, 33,33% e 33,34%). Arquivos .csv separados por ponto e vírgula (;) em UTF-8 são detectados automaticamente e combinam perfeitamente com as vírgulas internas dos assentamentos.',
  },
  {
    id: 'faq-anexos',
    question: 'Qual é o limite de tamanho para anexos?',
    answer:
      'Cada arquivo anexado em atividades ou no planejamento pode ter até 450 KB. Para arquivos maiores (como vídeos ou pastas compactadas), recomenda-se hospedar no drive corporativo e colar o link na Descrição, nos Comentários ou no Histórico.',
  },
  {
    id: 'faq-notificacoes',
    question: 'Como funciona o Painel de Notificações e como excluir alertas?',
    answer:
      'Clique no ícone de sino na barra superior para abrir o Painel de Notificações. Ele reúne duas abas: "Atribuições" (quando alguém atribui uma atividade para você) e "Menções" (quando alguém chama você com @usuário na Descrição ou na aba Comentários). Clique em qualquer notificação para abrir diretamente a atividade correspondente, ou clique no ícone de lixeira para excluir a notificação.',
  },
  {
    id: 'faq-mencoes',
    question: 'Posso mencionar alguém que não tem acesso ao projeto da atividade?',
    answer:
      'Sim! Ao digitar @ seguido do nome ou usuário na Descrição ou na aba Comentários da atividade, você pode mencionar qualquer colaborador ativo do ambiente. A pessoa mencionada recebe um alerta na aba "Menções" do Painel de Notificações e também visualiza a atividade na aba "Menções" da tela de Tarefas, podendo abri-la e responder nos Comentários mesmo sem pertencer ao projeto.',
  },
  {
    id: 'faq-excluir-lista',
    question: 'Quem pode excluir uma lista de tarefas e o que acontece com as atividades dela?',
    answer:
      'A exclusão de listas é permitida para Operadores (nos projetos aos quais estão vinculados), Gestores e SuperAdmin. Assistentes e Visualizadores não têm permissão para excluir listas. Para excluir, clique no ícone de lixeira no cabeçalho da lista, no menu lateral (ao passar o mouse sobre a lista) ou no botão "Excluir Lista" dentro de Editar Lista. Após confirmar, a lista e todas as suas etapas, tarefas e marcos são removidos permanentemente.',
  },
];

export const MANUAL_SCREENSHOTS: ReadonlyArray<ManualScreenshot> = [
  {
    id: 'print-visao-geral',
    sectionId: 'visao-geral',
    figureNumber: '01',
    title: 'Navegação Principal e Visão Geral do Projeto (Overview)',
    caption:
      'Layout atualizado do MainProject com barra escura à esquerda, árvore de equipes/projetos, barra superior (Notificações, Manual e Tema), botões rápidos do projeto, indicadores limpos e Demandas por Prazo com o novo botão Filtros.',
    imageSrc: '/manual-prints/visao-geral-navegacao.svg',
    alt: 'Print atualizado da navegação principal e aba Visão Geral do projeto Neoconsig no MainProject',
    highlights: [
      'Na barra superior direita ficam Notificações (sino com contador), Manual (?) e Tema (Claro/Escuro/Sistema); logo abaixo, os ícones de Status Report, Editar, Excluir Projeto e Nova Lista (+).',
      'Os cards de Etapas, Tarefas, Marcos e Atenção de Prazo exibem os números de forma limpa e direta, acompanhados da tabela clicável de Andamento por Lista.',
      'Em Demandas do Projeto por Prazo, clique no botão Filtros para escolher o recorte e confirmar em Aplicar, ou clique no × da tag ativa para remover rapidamente.',
    ],
  },
  {
    id: 'print-painel-notificacoes',
    sectionId: 'visao-geral',
    figureNumber: '02',
    title: 'Painel de Notificações (Atribuições e Menções)',
    caption:
      'Gaveta lateral aberta pelo ícone de sino na barra superior, separando alertas de atividades atribuídas a você e menções com @usuário — com clique direto para a atividade, exclusão individual e atalho para Menções.',
    imageSrc: '/manual-prints/painel-notificacoes.svg',
    alt: 'Print atualizado do Painel de Notificações aberto com abas Atribuições e Menções, indicador Externo e ícone de lixeira',
    highlights: [
      'Alterne entre Atribuições e Menções ou clique em "Marcar como lidas" para zerar os alertas não lidos da aba atual.',
      'Clique em qualquer cartão para abrir imediatamente o Painel de Detalhes da atividade — inclusive de projetos fora do seu vínculo (marcados como Externo).',
      'Use a lixeira no canto direito de cada cartão para excluir um alerta específico ou o botão inferior para abrir a aba Menções em Tarefas.',
    ],
  },
  {
    id: 'print-equipes-painel',
    sectionId: 'estrutura-trabalho',
    figureNumber: '03',
    title: 'Painel da Equipe — Gráfico de Alocação e Superlotação (Horas Úteis)',
    caption:
      'Aba Painel da Equipe (exclusiva para Gestores) exibindo o gráfico combinado de barras e linha de carga com Faixa ideal (4h–6h/dia), barras vermelhas de superlotação, filtro por funcionário, alternância Por dia / Por semana, botão Parâmetros e inspetor clicável de atividades.',
    imageSrc: '/manual-prints/equipes-e-painel.svg',
    alt: 'Print do Painel da Equipe mostrando o Gráfico de Alocação e Superlotação em horas úteis com Faixa ideal de 4h a 6h, barras vermelhas, filtro por funcionário e inspetor de atividades',
    highlights: [
      'A faixa sombreada verde delimita a Faixa ideal (4h–6h/dia); barras em vermelho destacam dias/semanas superlotados (>6h/dia) e barras em azul apontam subaproveitamento (<4h/dia).',
      'O cálculo desconta as horas já registradas no cronômetro e distribui o esforço restante pelos dias úteis (8h/dia, seg–sex) até o vencimento de cada atividade.',
      'Filtre por funcionário específico ou toda a equipe, alterne o eixo X entre Por dia e Por semana, clique em qualquer barra para abrir as atividades daquele período e ajuste PP/P/M/G/GG no botão Parâmetros.',
    ],
  },
  {
    id: 'print-painel-entraves',
    sectionId: 'estrutura-trabalho',
    figureNumber: '04',
    title: 'Painel de Pendências e Entraves (Operadores e Gestores)',
    caption:
      'Tela dedicada acessível pela barra esquerda (ícone Entraves) consolidando os entraves de todos os projetos (Gestores) ou dos projetos vinculados (Operadores), com filtros por parte envolvida, equipe, projeto e status.',
    imageSrc: '/manual-prints/painel-entraves.svg',
    alt: 'Print do Painel de Entraves com filtros por parte envolvida, equipe, projeto e status, contadores de entraves e ações concluir, editar e excluir',
    highlights: [
      'Filtre rapidamente por com quem ocorreu o entrave (Interno, Externo ou Sem vínculo), Equipe, Projeto e Status (Em aberto ou Solucionado).',
      'Use os botões de concluir (✓), editar (caneta) e excluir (lixeira) diretamente na linha ou clique no nome da atividade para abrir seus detalhes.',
      'O Painel de Entraves, a aba Entraves e o ícone discreto ⚠ nunca aparecem para o perfil Visualizador.',
    ],
  },
  {
    id: 'print-tarefas-consolidado-filtros',
    sectionId: 'estrutura-trabalho',
    figureNumber: '05',
    title: 'Visão Consolidada de Tarefas — Painel de Filtros (Aplicar) e Aba Menções',
    caption:
      'Tela de Tarefas exibindo o seletor de escopo, busca em tempo real, o painel flutuante aberto pelo botão Filtros (com Equipe, Projeto, Responsável, Alocado com, Vencimento, Status, Limpar e Aplicar), botão Relatório diário por e-mail e abas Atividades/Menções.',
    imageSrc: '/manual-prints/tarefas-consolidado-filtros.svg',
    alt: 'Print da tela Tarefas com o painel flutuante de Filtros aberto mostrando Equipe, Projeto, Responsável, Alocado com, Vencimento, Status e botões Limpar e Aplicar',
    highlights: [
      'Clique no botão Filtros para combinar múltiplos critérios (incluindo "Alocado com" por Ninguém, Internos ou Externos) e confirme tudo de uma vez em Aplicar.',
      'Cada filtro ativo aparece como uma tag discreta ao lado do botão com um "×" para remoção imediata.',
      'No topo direito fica o botão Relatório diário por e-mail; abaixo, as abas Atividades e Menções alternam entre suas tarefas e todas as atividades em que você foi citado com @usuário.',
    ],
  },
  {
    id: 'print-demandas-proprias',
    sectionId: 'estrutura-trabalho',
    figureNumber: '06',
    title: 'Demandas Próprias com Criação Rápida e Popover de Filtros',
    caption:
      'Lista individual de tarefas rápidas com contadores de Pendentes e Concluídas, campo de inclusão rápida (+ Adicionar / Enter), botão Filtros com opções Todas/Pendentes/Concluídas + Aplicar e ações de editar e excluir em cada item.',
    imageSrc: '/manual-prints/demandas-proprias.svg',
    alt: 'Print da tela Demandas Próprias mostrando criação rápida, painel de filtros com Aplicar e ações de concluir, editar e excluir',
    highlights: [
      'Digite a demanda no campo superior e pressione Enter ou clique em "+ Adicionar" para cadastrá-la instantaneamente.',
      'Use o botão Filtros para escolher entre Todas, Pendentes ou Concluídas e clique em Aplicar.',
      'Marque o checkbox para concluir (registrando a data em DD/MM/AAAA), clique no lápis (ou duplo clique) para renomear e na lixeira para remover.',
    ],
  },
  {
    id: 'print-planejamento-pmbok',
    sectionId: 'planejamento-pmbok',
    figureNumber: '07',
    title: 'Planejamento do Projeto (PMBOK) e Lembrete Mensal',
    caption:
      'Aba Planejamento com botões de Gerar Relatório PMBOK e Anexar Relatório, régua de Lembrete de Relatório Mensal e as 6 abas internas (Escopo, Pessoas/Pontos Focais, Premissas e Restrições, Comunicação, Qualidade e Riscos).',
    imageSrc: '/manual-prints/planejamento-pmbok.svg',
    alt: 'Print da aba Planejamento PMBOK com botões de relatório, lembrete mensal e abas de Escopo, Pessoas, Premissas, Comunicação, Qualidade e Riscos',
    highlights: [
      'Use "Gerar Relatório PMBOK" para exportar todas as seções preenchidas ou "Anexar Relatório" para guardar documentos de apoio (até 450 KB).',
      'Ative o Lembrete de Relatório Mensal para receber alertas 5 dias antes da data definida e confirme o envio no botão "Marcar relatório como enviado".',
      'Os contatos cadastrados na aba Pessoas alimentam automaticamente a tela de Pontos Focais acessível a todos os membros do projeto.',
    ],
  },
  {
    id: 'print-lista-cronograma',
    sectionId: 'listas-cronograma',
    figureNumber: '08',
    title: 'Lista em Árvore — Círculos por Tipo, Governança Discreta, Destaque de Etapas, ⚠ e Esforço 1 Clique',
    caption:
      'Tela de Listas exibindo os pequenos círculos coloridos que identificam o tipo de lista, o indicador discreto de governança na barra superior, o destaque sutil das Etapas sobre Tarefas, o seletor de esforço em 1 clique (PP–GG/Manual) e o símbolo ⚠ discreto para entraves abertos.',
    imageSrc: '/manual-prints/lista-cronograma-governanca.svg',
    alt: 'Print da Lista em Árvore mostrando círculos coloridos por tipo de lista, governança discreta na barra, destaque sutil de etapas, seletor de esforço em 1 clique e ícone de entrave aberto',
    highlights: [
      'Os pequenos círculos coloridos nos ícones identificam imediatamente Lista Cronograma (com destaque visual), Tarefas adicionais e Ações extras — sem poluição visual.',
      'O status de governança do cronograma fica de forma discreta na própria barra de ferramentas junto aos modos de visualização.',
      'Etapas recebem destaque sutil sobre Tarefas; atividades com entrave aberto exibem o ícone discreto ⚠ e a coluna Esforço permite escolher PP, P, M, G, GG ou Manual em 1 clique.',
    ],
  },
  {
    id: 'print-kanban',
    sectionId: 'visualizacoes-progresso',
    figureNumber: '09',
    title: 'Quadro Kanban por Status com Esforço 1 Clique e Indicador de Entrave (⚠)',
    caption:
      'Visualização Kanban por colunas de status exibindo nos cartões o símbolo discreto ⚠ quando há entrave em aberto (para Operadores e Gestores) e a etiqueta clicável de esforço em horas úteis.',
    imageSrc: '/manual-prints/visao-kanban.svg',
    alt: 'Print da visualização Kanban com colunas de status, símbolo discreto de entrave aberto e seletor de esforço em 1 clique nos cartões',
    highlights: [
      'Arraste cartões entre colunas respeitando bloqueios de dependência, checklist obrigatório e a regra do executor único.',
      'Cartões com entraves em aberto exibem um discreto ícone de atenção (⚠) ao lado do título para rápida triagem operacional.',
      'Clique na tag de esforço no rodapé do cartão para definir ou ajustar PP, P, M, G, GG ou Manual sem precisar abrir o painel.',
    ],
  },
  {
    id: 'print-gantt',
    sectionId: 'visualizacoes-progresso',
    figureNumber: '10',
    title: 'Linha do Tempo Gantt com Assentamentos e Dependências',
    caption:
      'Cronograma visual em escala de Dia, Semana ou Mês com botões Hoje, Expandir/Recolher tudo, + Nova Etapa e + Nova Tarefa, sub-barras proporcionais dos Assentamentos, losangos de Marcos e setas vermelhas de bloqueio.',
    imageSrc: '/manual-prints/visao-gantt.svg',
    alt: 'Print da visualização Gantt com botões Hoje, escala Dia/Semana/Mês, Expandir/Recolher, sub-barras proporcionais de assentamentos, marco e seta de dependência FS',
    highlights: [
      'Clique em "Hoje" para centralizar a linha vertical vermelha da data atual e alterne a escala entre Dia, Semana e Mês.',
      'Atividades divididas em Assentamentos projetam sub-barras proporcionais ao peso de cada fatia dentro da janela da tarefa.',
      'Setas vermelhas conectam predecessoras e sucessoras (FS, SS, FF, SF), deixando imediato o impacto de atrasos no cronograma.',
    ],
  },
  {
    id: 'print-painel-detalhes',
    sectionId: 'glossario-campos',
    figureNumber: '11',
    title: 'Painel de Detalhes — Aba Registro, Esforço 1 Clique, Pop-up Assumir e 4 Abas Inferiores',
    caption:
      'Painel lateral limpo com seletor de Esforço estimado em horas úteis (PP–GG/Manual), Data de finalização sem textos auxiliares, 4 abas compactas por ícone na base (Registro, Comentários, Entraves e Histórico) e pop-up Assumir sob demanda.',
    imageSrc: '/manual-prints/painel-detalhes-atividade.svg',
    alt: 'Print do Painel de Detalhes da atividade mostrando aba Registro com esforço estimado em 1 clique, 4 abas compactas inferiores e regra do pop-up Assumir para concluir',
    highlights: [
      'As 4 abas compactas no rodapé (Registro, Comentários, Entraves e Histórico) exibem ícones enxutos e revelam o nome ao passar o mouse, mantendo a visualização limpa.',
      'O bloco Esforço estimado permite clicar direto em PP, P, M, G, GG ou Manual e já mostra o saldo restante descontando as horas registradas no cronômetro.',
      'Se outro colaborador tentar concluir a atividade sem ser o executor, surge o pop-up "Assumir atividade para concluir" sob demanda — sem banners fixos na tela.',
    ],
  },
  {
    id: 'print-entraves-e-lembrete-esforco',
    sectionId: 'glossario-campos',
    figureNumber: '12',
    title: 'Lembrete de Estimativa para Operadores × Aba Pendências e Entraves',
    caption:
      'À esquerda, o lembrete exibido ao Operador ao abrir o sistema ("Ajude a sua equipe a melhorar sua inteligência de alocação") com estimativa inline em 1 clique. À direita, a aba Entraves com vínculo de parte envolvida, ações concluir/editar/excluir e regra de conclusão automática.',
    imageSrc: '/manual-prints/entraves-e-lembrete-esforco.svg',
    alt: 'Print comparativo mostrando o modal de lembrete de estimativa de esforço para Operadores e a aba Pendências e Entraves no Painel de Detalhes',
    highlights: [
      'No lembrete inicial do Operador, cada atividade sem estimativa pode ser classificada em 1 clique (PP, P, M, G, GG ou Manual) diretamente na janela.',
      'Na aba Entraves, registre múltiplos entraves indicando opcionalmente se ocorreu com Ninguém, ente Interno ou ente Externo, com botões de concluir (✓), editar (caneta) e excluir (lixeira).',
      'Ao concluir a atividade, todos os entraves ainda em aberto são solucionados automaticamente.',
    ],
  },
  {
    id: 'print-painel-checklist',
    sectionId: 'glossario-campos',
    figureNumber: '13',
    title: 'Checklist Obrigatório, Dependências (FS/SS/FF/SF) e Anexos',
    caption:
      'Seção operacional da aba Registro destacando o Checklist obrigatório pendente, o vínculo de predecessoras (FS, SS, FF, SF) e a lista de Anexos (até 450 KB) com botões Anexar, Baixar e Excluir.',
    imageSrc: '/manual-prints/painel-assentamentos-checklist.svg',
    alt: 'Print do Checklist obrigatório, Dependências FS/SS/FF/SF e Anexos de até 450 KB no Painel de Detalhes',
    highlights: [
      'Enquanto houver qualquer item desmarcado no Checklist obrigatório, o sistema bloqueia a conclusão da tarefa (inclusive automática por assentamentos).',
      'Em Dependências e Bloqueios, escolha o predecessor, selecione o tipo (FS, SS, FF ou SF) e clique em "Vincular" — com proteção automática contra ciclos.',
      'Em Anexos, clique em "+ Anexar arquivo" para enviar evidências de até 450 KB e use Baixar ou Excluir em cada item.',
    ],
  },
  {
    id: 'print-historico-comentarios-mencoes',
    sectionId: 'glossario-campos',
    figureNumber: '14',
    title: 'Separação: Aba Comentários (@Menções e Notificações) × Aba Histórico (Registro)',
    caption:
      'Comparação direta entre a aba Comentários (exclusiva para conversas com autocompletar @usuário e disparo de notificações) e a aba Histórico (linha do tempo cronológica e anotações de registro sem menções).',
    imageSrc: '/manual-prints/historico-comentarios-mencoes.svg',
    alt: 'Print mostrando a separação entre a aba Comentários com autocompletar @usuário e notificações e a aba Histórico para registro cronológico',
    highlights: [
      'Apenas a aba Comentários (e a Descrição) dispara @menções com autocompletar e notifica o colega no sino e em Tarefas → Menções.',
      'A aba Histórico concentra os eventos automáticos do sistema e registros manuais operacionais sem gerar notificações.',
      'Ambas ficam acessíveis rapidamente pela barra compacta de 4 abas na parte inferior do Painel de Detalhes.',
    ],
  },
  {
    id: 'print-biblioteca-modelos',
    sectionId: 'modelos-planilha',
    figureNumber: '15',
    title: 'Biblioteca de Modelos, Planilha Molde (.xlsx) e Instanciação Rápida',
    caption:
      'Tela de Modelos reunindo os botões Planilha Molde (.xlsx), Importar Excel / CSV e + Novo Modelo, ações Editar/Duplicar/Excluir, prévia da árvore com prazos relativos (+Nd) e assentamentos 100%, e o painel Instanciar Modelo como Nova Lista.',
    imageSrc: '/manual-prints/biblioteca-modelos.svg',
    alt: 'Print da Biblioteca de Modelos com botões Planilha Molde, Importar Excel/CSV, Novo Modelo, prévia hierárquica e Instanciar Modelo como Nova Lista',
    highlights: [
      'Use "Planilha Molde (.xlsx)" para baixar o arquivo oficial com as 8 colunas (incluindo ASSENTAMENTOS) e "Importar Excel / CSV" para validar e importar arquivos .xlsx, .xls ou .csv (ponto e vírgula UTF-8).',
      'A prévia à direita detalha todas as Etapas, Tarefas, Marcos, prazos relativos (+Nd) e a divisão igualitária de assentamentos fechando 100%.',
      'Em "Instanciar Modelo como Nova Lista", selecione o Projeto de destino, dê um nome à lista e clique em "Criar Lista a partir do Modelo".',
    ],
  },
  {
    id: 'print-usuarios-relatorios',
    sectionId: 'relatorios-email',
    figureNumber: '16',
    title: 'Gestão de Usuários/Cotas, Status Report (com opção de Entraves) e Relatório Diário',
    caption:
      'Painel de Usuários e Convites (exclusivo Gestor) com barras de cota de Operação e Visualização, ao lado do Status Report Executivo (PDF) com caixa opcional "Incluir Pendências e Entraves" e da configuração do Relatório Diário por E-mail.',
    imageSrc: '/manual-prints/usuarios-relatorios.svg',
    alt: 'Print mostrando a tela Usuários e Cotas de Licença, o Status Report Executivo com opção de incluir Pendências e Entraves e a configuração do Relatório Diário por E-mail',
    highlights: [
      'Em Usuários, monitore as cotas de Operação e Visualizadores, envie convites, altere perfis/cargos ou inative contas para liberar vagas sem perder o histórico.',
      'Nos relatórios (Status Report Executivo e Relatório Geral), quem está gerando pode marcar ou desmarcar "Incluir Pendências e Entraves no relatório" conforme o público.',
      'No Relatório Diário por E-mail, configure horário, fuso e conteúdo, consulte a prévia e use "Salvar e Enviar Agora" (Gestores gerenciam também a aba Equipe).',
    ],
  },
];

export function getManualScreenshotsBySection(sectionId: string): ManualScreenshot[] {
  return MANUAL_SCREENSHOTS.filter((shot) => shot.sectionId === sectionId);
}

export function getManualScreenGuidesBySection(sectionId: string): ManualScreenGuide[] {
  return MANUAL_SCREEN_GUIDES.filter((guide) => guide.sectionId === sectionId);
}

export function normalizeManualQuery(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function matchesTokens(haystack: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const normalized = normalizeManualQuery(haystack);
  return tokens.every((tok) => normalized.includes(tok));
}

export interface FilteredManualResult {
  query: string;
  isFiltering: boolean;
  matchedSectionIds: string[];
  matchedGlossaryItems: ActivityFieldGlossaryItem[];
  matchedFaqItems: ManualFaqItem[];
  matchedPermissionRows: PermissionMatrixRow[];
  matchedRoleIds: string[];
  matchedScreenGuideIds: string[];
  totalMatches: number;
}

export function filterManualContent(rawQuery: string): FilteredManualResult {
  const normalized = normalizeManualQuery(rawQuery);
  const tokens = normalized ? normalized.split(/\s+/).filter(Boolean) : [];

  if (tokens.length === 0) {
    return {
      query: rawQuery,
      isFiltering: false,
      matchedSectionIds: MANUAL_SECTIONS.map((s) => s.id),
      matchedGlossaryItems: [...ACTIVITY_FIELD_GLOSSARY],
      matchedFaqItems: [...MANUAL_FAQ_ITEMS],
      matchedPermissionRows: [...PERMISSION_MATRIX_ROWS],
      matchedRoleIds: MANUAL_ROLE_PROFILES.map((r) => r.id),
      matchedScreenGuideIds: MANUAL_SCREEN_GUIDES.map((g) => g.id),
      totalMatches: MANUAL_SECTIONS.length,
    };
  }

  const matchedGlossaryItems = ACTIVITY_FIELD_GLOSSARY.filter((item) =>
    matchesTokens(`${item.field} ${item.context ?? ''} ${item.meaning} ${item.rules}`, tokens)
  );

  const matchedFaqItems = MANUAL_FAQ_ITEMS.filter((faq) =>
    matchesTokens(`${faq.question} ${faq.answer}`, tokens)
  );

  const matchedPermissionRows = PERMISSION_MATRIX_ROWS.filter((row) =>
    matchesTokens(
      `${row.action} ${row.gestor} ${row.operadorResponsavel} ${row.operador} ${row.assistente} ${row.visualizador}`,
      tokens
    )
  );

  const matchedRoleIds = MANUAL_ROLE_PROFILES.filter((role) =>
    matchesTokens(
      `${role.name} ${role.scope} ${role.bullets.join(' ')} ${role.highlight ?? ''}`,
      tokens
    )
  ).map((r) => r.id);

  const matchedScreenGuides = MANUAL_SCREEN_GUIDES.filter((guide) =>
    matchesTokens(
      `${guide.screenName} ${guide.whereToFind} ${guide.purpose} ${guide.buttons
        .map((b) => `${b.name} ${b.whoCanUse} ${b.howToUse}`)
        .join(' ')}`,
      tokens
    )
  );

  const sectionIdSet = new Set<string>();

  for (const sec of MANUAL_SECTIONS) {
    if (matchesTokens(`${sec.title} ${sec.summary} ${sec.keywords.join(' ')}`, tokens)) {
      sectionIdSet.add(sec.id);
    }
  }

  for (const guide of matchedScreenGuides) {
    sectionIdSet.add(guide.sectionId);
  }

  if (matchedRoleIds.length > 0 || matchedPermissionRows.length > 0) {
    sectionIdSet.add('perfis-permissoes');
  }
  if (
    LIST_TYPE_RULES.some((r) =>
      matchesTokens(
        `${r.name} ${r.versioned} ${r.inReports} ${r.allowedTypes} ${r.recurrence} ${r.whenToUse}`,
        tokens
      )
    )
  ) {
    sectionIdSet.add('listas-cronograma');
  }
  if (matchedGlossaryItems.length > 0) {
    sectionIdSet.add('glossario-campos');
  }
  if (
    SPREADSHEET_MOLDE_COLUMNS.some((col) =>
      matchesTokens(`${col.column} ${col.acceptedValues} ${col.example}`, tokens)
    )
  ) {
    sectionIdSet.add('modelos-planilha');
  }
  if (matchedFaqItems.length > 0) {
    sectionIdSet.add('perguntas-frequentes');
  }
  for (const shot of MANUAL_SCREENSHOTS) {
    if (
      matchesTokens(
        `${shot.title} ${shot.caption} ${shot.highlights.join(' ')}`,
        tokens
      )
    ) {
      sectionIdSet.add(shot.sectionId);
    }
  }

  const matchedSectionIds = MANUAL_SECTIONS.filter((s) => sectionIdSet.has(s.id)).map((s) => s.id);

  return {
    query: rawQuery,
    isFiltering: true,
    matchedSectionIds,
    matchedGlossaryItems,
    matchedFaqItems,
    matchedPermissionRows,
    matchedRoleIds,
    matchedScreenGuideIds: matchedScreenGuides.map((g) => g.id),
    totalMatches: matchedSectionIds.length,
  };
}

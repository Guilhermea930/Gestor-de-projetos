export const APP_VERSION = '2.0.0';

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
    title: 'Visão Geral e Navegação',
    shortTitle: 'Visão Geral',
    summary: 'Arquitetura multiempresa, barra lateral, cabeçalho do projeto, Painel de Notificações e alternância de tema Claro/Escuro/Sistema.',
    keywords: ['navegacao', 'menu', 'sidebar', 'tema', 'claro', 'escuro', 'sistema', 'multiempresa', 'organizacao', 'notificacoes', 'notificacao', 'sino', 'alerta', 'atribuicao', 'mencao', 'mencoes'],
  },
  {
    id: 'perfis-permissoes',
    number: '02',
    title: 'Perfis de Usuário, Licenças e Permissões',
    shortTitle: 'Perfis e Permissões',
    summary: 'SuperAdmin, Gestor, Operador, Operador Responsável, Assistente, Visualizador, cotas e regra do executor único.',
    keywords: ['perfil', 'perfis', 'permissao', 'permissoes', 'superadmin', 'gestor', 'operador', 'responsavel', 'assistente', 'visualizador', 'executor', 'assumir', 'licenca', 'cota', 'convite', 'inativo'],
  },
  {
    id: 'estrutura-trabalho',
    number: '03',
    title: 'Equipes, Projetos e Visões Globais',
    shortTitle: 'Equipes e Projetos',
    summary: 'Organização por equipes e projetos, Pontos Focais, Visão Consolidada de Tarefas (com aba Menções) e Demandas Próprias.',
    keywords: ['equipe', 'equipes', 'projeto', 'projetos', 'pontos focais', 'contato', 'visao consolidada', 'demandas proprias', 'demandas pessoais', 'mencoes', 'mencao', 'arroba', '@usuario'],
  },
  {
    id: 'planejamento-pmbok',
    number: '04',
    title: 'Planejamento do Projeto (PMBOK)',
    shortTitle: 'Planejamento PMBOK',
    summary: 'Escopo, entregáveis, exclusões, stakeholders, premissas, restrições, comunicação, qualidade, riscos e lembrete mensal.',
    keywords: ['planejamento', 'pmbok', 'escopo', 'entregaveis', 'exclusoes', 'pessoas', 'stakeholders', 'premissas', 'restricoes', 'comunicacao', 'qualidade', 'riscos', 'remediacao', 'lembrete mensal'],
  },
  {
    id: 'listas-cronograma',
    number: '05',
    title: 'Tipos de Lista e Governança de Cronograma',
    shortTitle: 'Listas e Cronograma',
    summary: 'Diferença entre Lista Cronograma, Tarefas adicionais e Ações extras, e o ciclo Em planejamento → Em vigor → Modificando.',
    keywords: ['lista', 'cronograma', 'tarefas adicionais', 'acoes extras', 'versionamento', 'em planejamento', 'em vigor', 'modificando', 'justificativa', 'revisao', 'snapshot', 'cancelar'],
  },
  {
    id: 'visualizacoes-progresso',
    number: '06',
    title: 'Visualizações, Hierarquia e Cálculo de Progresso',
    shortTitle: 'Visualizações e Progresso',
    summary: 'Lista em árvore com drag-and-drop e ações em lote, Kanban, Gantt interativo e regras de cálculo percentual.',
    keywords: ['visualizacao', 'arvore', 'drag and drop', 'arrastar', 'lote', 'kanban', 'gantt', 'progresso', 'percentual', 'peso', 'etapa'],
  },
  {
    id: 'glossario-campos',
    number: '07',
    title: 'Glossário Completo dos Campos de uma Atividade',
    shortTitle: 'Campos de Atividade',
    summary: 'Significado e regras de todos os campos: tipo, peso, status, prioridade, datas, recorrência, responsável, timer, assentamentos, checklist, bloqueios e anexos.',
    keywords: ['campo', 'campos', 'atividade', 'etapa', 'tarefa', 'marco', 'peso', 'status', 'prioridade', 'data', 'inicio', 'vencimento', 'finalizacao', 'recorrencia', 'semanal', 'quinzenal', 'mensal', 'responsavel', 'timer', 'tempo', 'descricao', 'assentamentos', '100%', 'checklist', 'dependencia', 'bloqueio', 'fs', 'ss', 'ff', 'sf', 'anexo', '450 kb', 'historico'],
  },
  {
    id: 'modelos-planilha',
    number: '08',
    title: 'Biblioteca de Modelos e Importação via Planilha',
    shortTitle: 'Modelos e Planilha',
    summary: 'Criação, edição e duplicação de modelos, Salvar lista como modelo, Planilha Molde Excel/CSV e regras de importação.',
    keywords: ['modelo', 'modelos', 'template', 'planilha', 'excel', 'xlsx', 'csv', 'molde', 'importar', 'importacao', 'colunas', 'id_pai'],
  },
  {
    id: 'relatorios-email',
    number: '09',
    title: 'Relatórios e Resumo Diário por E-mail',
    shortTitle: 'Relatórios e E-mail',
    summary: 'Status Report Executivo (impressão e PDF), Relatório Geral/Mensal e configuração do Relatório Diário por E-mail.',
    keywords: ['relatorio', 'status report', 'executivo', 'pdf', 'imprimir', 'mensal', 'diario', 'email', 'e-mail', 'fuso horario'],
  },
  {
    id: 'perguntas-frequentes',
    number: '10',
    title: 'Perguntas Frequentes e Boas Práticas',
    shortTitle: 'Dúvidas Frequentes',
    summary: 'Respostas diretas para os bloqueios e dúvidas mais comuns no dia a dia da operação.',
    keywords: ['duvida', 'duvidas', 'faq', 'ajuda', 'erro', 'bloqueado', 'nao consigo', 'limite', 'anexo'],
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
      'Cadastra o Gestor inicial de cada empresa e acompanha a operação global da plataforma.',
    ],
  },
  {
    id: 'gestor',
    name: 'Gestor',
    scope: 'Administrador da Empresa',
    bullets: [
      'Controle completo dentro da empresa: cria, edita e exclui Equipes, Projetos, Listas e Atividades.',
      'Convida novos usuários, altera perfis/cargos e ativa ou inativa contas dentro das cotas contratadas.',
      'Gerencia o ciclo de vida do cronograma, dependências, Biblioteca de Modelos (único perfil que pode excluir modelos) e Relatório Diário da equipe.',
      'Gera Status Report Executivo, acompanha relatórios mensais e visualiza o tempo total dedicado nas entregas.',
    ],
  },
  {
    id: 'operador',
    name: 'Operador',
    scope: 'Execução e Modelos (+ autonomia total se for Responsável de Projeto)',
    bullets: [
      'Visualiza todos os projetos aos quais está vinculado.',
      'Edita campos operacionais (status, prioridade, descrição, checklist, assentamentos, timer, anexos e histórico) e conclui ou reabre suas tarefas.',
      'Cria, edita, duplica e importa Modelos de Cronograma (não pode excluir modelos).',
      'Possui acesso às Demandas Próprias e ao próprio Relatório Diário por E-mail.',
    ],
    highlight:
      'Operador Responsável de Projeto: quando designado pelo Gestor em um projeto específico, ganha autonomia completa naquele projeto para editar Planejamento PMBOK, criar/editar listas, finalizar/modificar cronograma, criar/excluir tarefas, ajustar datas/pesos/dependências, reatribuir responsáveis e usar o botão Assumir.',
  },
  {
    id: 'assistente',
    name: 'Assistente',
    scope: 'Execução Direcionada',
    bullets: [
      'Visualiza exclusivamente as atividades atribuídas diretamente a ele e a lista de Pontos Focais dos projetos vinculados.',
      'Não acessa a aba Visão Geral nem Planejamento PMBOK, e não vê tarefas atribuídas a outros colegas.',
      'Pode atualizar status, prioridade, data de finalização, recorrência (em listas não-cronograma), descrição, assentamentos, checklist, cronômetro, anexos, histórico manual e concluir/reabrir suas próprias atividades.',
      'Possui acesso às Demandas Próprias e ao próprio Relatório Diário por E-mail.',
    ],
  },
  {
    id: 'visualizador',
    name: 'Visualizador',
    scope: 'Consulta (Somente Leitura)',
    bullets: [
      'Acesso somente leitura aos projetos vinculados: Visão Geral, Planejamento, Pontos Focais, Lista, Kanban e Gantt.',
      'Pode filtrar, pesquisar e consultar detalhes, anexos e relatórios.',
      'Não pode criar, editar, concluir ou excluir registros, nem registrar tempo, usar Demandas Próprias ou ser atribuído como responsável.',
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
    action: 'Reatribuir responsável / clicar em Assumir',
    gestor: 'Sim',
    operadorResponsavel: 'Sim',
    operador: 'Não',
    assistente: 'Não',
    visualizador: 'Não',
  },
  {
    action: 'Editar campos operacionais (status, descrição, checklist, timer, anexos)',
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
    field: 'Caixa de Conclusão (✓)',
    meaning:
      'Marca a atividade como Concluída ou a reabre. Quando existe uma dependência impedindo a conclusão, o botão exibe um ícone de cadeado.',
    rules:
      'Somente o responsável atribuído (executor) pode concluir, encerrar ou reabrir. Gestores e Operadores Responsáveis devem clicar em Assumir primeiro se a tarefa pertencer a outra pessoa.',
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
      'Situação atual da atividade: Pendente (não iniciada), Em andamento (em execução), Em revisão (em validação), Concluído (entregue) ou Encerrado (fechada/cancelada sem entrega normal).',
    rules:
      'Campo operacional. Concluído, Encerrado e reabertura exigem ser o executor atribuído. Bloqueios de início impedem avançar para Em andamento/Em revisão; bloqueios de término impedem Concluído/Encerrado.',
  },
  {
    id: 'prioridade',
    field: 'Prioridade',
    meaning: 'Nível de urgência: Baixa, Normal, Alta ou Urgente.',
    rules: 'Campo operacional. Utilizada em filtros, ordenação e destaque no Relatório Diário.',
  },
  {
    id: 'data-inicio',
    field: 'Data de início',
    context: 'Oculto para Marco',
    meaning:
      'Data prevista para iniciar a execução da etapa ou tarefa. Alimenta a barra da atividade na visualização Gantt.',
    rules:
      'Campo estrutural. Se preenchida com data posterior ao vencimento, o vencimento é ajustado automaticamente.',
  },
  {
    id: 'vencimento',
    field: 'Vencimento / Término (ou Data do marco)',
    meaning:
      'Prazo final previsto de entrega ou data exata do Marco. Base para sinalização de atrasos, metas da semana e alertas no Relatório Diário.',
    rules:
      'Campo estrutural. Se preenchida com data anterior ao início, a data de início é ajustada automaticamente.',
  },
  {
    id: 'data-finalizacao',
    field: 'Data de finalização',
    context: 'Oculto para Visualizador',
    meaning:
      'Registro operacional da data efetiva em que a atividade foi realmente entregue (pode ser diferente do vencimento planejado).',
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
    field: 'Responsável + Assumir + Sugestão de menor carga',
    meaning:
      'Define o colaborador executor da atividade. Apenas contas ativas dos perfis Gestor, Operador ou Assistente podem ser atribuídas (Visualizadores não aparecem).',
    rules:
      'Gestor e Operador Responsável podem atribuir ou reatribuir. O botão Assumir transfere a tarefa rapidamente para si mesmo; a Sugestão de menor carga indica automaticamente o Assistente com menos atividades abertas.',
  },
  {
    id: 'tempo-dedicado',
    field: 'Tempo dedicado (Timer)',
    meaning:
      'Cronômetro opcional por colaborador com ações Iniciar, Pausar, Retomar, Finalizar e Descartar. Mantém a contagem correta mesmo quando pausado e retomado em dias diferentes.',
    rules:
      'Campo operacional. Ao Finalizar, registra o tempo no histórico e acumula no Total dedicado da atividade (exibido por colaborador e no resumo gerencial).',
  },
  {
    id: 'descricao',
    field: 'Descrição',
    meaning:
      'Texto livre para instruções detalhadas, escopo operacional, links externos e orientações da tarefa.',
    rules: 'Campo operacional. Salva automaticamente ao sair do campo.',
  },
  {
    id: 'assentamentos',
    field: 'Divisão em Assentamentos',
    context: 'Atividades sem filhos que não sejam Etapa',
    meaning:
      'Fraciona o progresso da tarefa em sub-entregas com peso percentual (ex.: Levantamento 30%, Execução 50%, Validação 20%). Marcar assentamentos atualiza o percentual da tarefa automaticamente.',
    rules:
      'Campo operacional. Quando ativada, a soma dos percentuais cadastrados deve totalizar exatamente 100% — o painel bloqueia o fechamento até fechar 100% ou desativar a opção.',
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
    id: 'historico',
    field: 'Histórico / Movimentações',
    meaning:
      'Linha do tempo cronológica com registros automáticos de alterações (criação, status, prazo, responsável, tempo registrado, recorrência) e notas manuais da equipe.',
    rules:
      'Qualquer colaborador com permissão operacional na atividade pode registrar movimentações manuais para documentar retornos e decisões.',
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
    acceptedValues: 'Número de dias a partir de hoje (0 a 3650, ex.: 7 ou +7) OU data (AAAA-MM-DD, DD/MM/AAAA ou data Excel).',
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
    id: 'faq-concluir',
    question: 'Por que não consigo clicar no botão de concluir uma tarefa?',
    answer:
      'Verifique duas regras: (1) Regra do Executor Único — somente o responsável atribuído pode concluir ou encerrar a atividade (Gestores e Operadores Responsáveis devem clicar em "Assumir" primeiro); (2) Dependência ativa — se aparecer um cadeado, abra a seção Dependências / Bloqueios para ver qual atividade predecessora precisa ser concluída ou iniciada antes.',
  },
  {
    id: 'faq-editar-cronograma',
    question: 'Por que não consigo alterar o nome, prazo ou excluir um item da lista?',
    answer:
      'Provavelmente o item está em uma "Lista Cronograma" cujo status está "Em vigor". Para alterar estrutura, datas, pesos ou bloqueios, um Gestor ou Operador Responsável deve clicar em "Modificar Planejamento", aplicar os ajustes e finalizar informando a justificativa da revisão.',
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
    id: 'faq-anexos',
    question: 'Qual é o limite de tamanho para anexos?',
    answer:
      'Cada arquivo anexado em atividades ou no planejamento pode ter até 450 KB. Para arquivos maiores (como vídeos ou pastas compactadas), recomenda-se hospedar no drive corporativo e colar o link na Descrição ou em uma Movimentação.',
  },
  {
    id: 'faq-notificacoes',
    question: 'Como funciona o Painel de Notificações e como excluir alertas?',
    answer:
      'Clique no ícone de sino na barra superior para abrir o Painel de Notificações. Ele reúne duas abas: "Atribuições" (quando alguém atribui uma atividade para você) e "Menções" (quando alguém chama você com @usuário em uma atividade). Clique em qualquer notificação para abrir diretamente a atividade correspondente, ou clique no ícone de lixeira para excluir a notificação.',
  },
  {
    id: 'faq-mencoes',
    question: 'Posso mencionar alguém que não tem acesso ao projeto da atividade?',
    answer:
      'Sim! Ao digitar @ seguido do nome ou usuário na Descrição ou em uma Movimentação da atividade, você pode mencionar qualquer colaborador ativo do ambiente. A pessoa mencionada recebe um alerta na aba "Menções" do Painel de Notificações e também visualiza a atividade na aba "Menções" da tela de Tarefas, podendo abri-la e responder no histórico mesmo sem pertencer ao projeto.',
  },
];

export const MANUAL_SCREENSHOTS: ReadonlyArray<ManualScreenshot> = [
  {
    id: 'print-visao-geral',
    sectionId: 'visao-geral',
    figureNumber: '01',
    title: 'Navegação principal e Visão Geral do Projeto',
    caption:
      'Layout completo do MainProject com barra lateral de navegação, árvore de equipes/projetos, cabeçalho com acesso ao Manual e painel de indicadores do projeto.',
    imageSrc: '/manual-prints/visao-geral-navegacao.png',
    alt: 'Captura de tela da navegação principal e aba Visão Geral do projeto Neoconsig no MainProject',
    highlights: [
      'À esquerda, a barra escura alterna entre Projetos, Tarefas, Demandas Próprias, Equipes, Modelos e Usuários; ao lado, a árvore navega por Equipes, Projetos e Listas.',
      'No topo direito ficam os botões do Manual (?) e de alternância de tema Claro/Escuro/Automático, além das ações rápidas do projeto.',
      'O corpo da Visão Geral resume progresso percentual, contagem de Etapas/Tarefas/Marcos, alertas de prazo e andamento por lista.',
    ],
  },
  {
    id: 'print-planejamento-pmbok',
    sectionId: 'planejamento-pmbok',
    figureNumber: '02',
    title: 'Planejamento do Projeto (PMBOK) e Lembrete Mensal',
    caption:
      'Aba Planejamento com seções estruturadas de Escopo, Pessoas, Premissas, Comunicação, Qualidade e Riscos, além da régua de lembrete de relatório mensal.',
    imageSrc: '/manual-prints/planejamento-pmbok.png',
    alt: 'Captura de tela da aba Planejamento PMBOK com escopo, entregáveis, exclusões e lembrete de relatório mensal',
    highlights: [
      'Use os botões superiores para compilar o Relatório de Planejamento ou anexar documentos de referência.',
      'O Lembrete de relatório mensal exibe alerta automático 5 dias antes do dia configurado até que o envio seja confirmado.',
      'As abas internas organizam Escopo, Entregáveis, Exclusões, Pessoas, Premissas, Comunicação, Qualidade e Riscos.',
    ],
  },
  {
    id: 'print-lista-cronograma',
    sectionId: 'listas-cronograma',
    figureNumber: '03',
    title: 'Lista em Árvore, Governança de Cronograma e Assentamentos',
    caption:
      'Tela de Listas de Tarefas exibindo filtros combinados, faixa de governança do cronograma, botões de expandir/recolher tudo, assentamentos pendurados na tarefa e bloqueio por checklist obrigatório.',
    imageSrc: '/manual-prints/lista-cronograma-governanca.png',
    alt: 'Captura de tela da visão de Lista em Árvore mostrando barra de governança do cronograma, assentamentos listados abaixo da tarefa e avisos de checklist obrigatório',
    highlights: [
      'A faixa azul acima das listas indica o estado da governança (Em planejamento, Em vigor ou Modificando) e controla o botão Finalizar / Modificar Planejamento.',
      'No canto direito do cabeçalho de cada lista ficam os ícones de Expandir tudo, Recolher tudo, Salvar como modelo, Exportar PDF, Modo de visualização e Novo item.',
      'Atividades com Divisão em Assentamentos exibem suas sub-entregas (40%, 40%, 20%) penduradas logo abaixo, enquanto itens com Checklist obrigatório pendente mostram cadeado e contador.',
    ],
  },
  {
    id: 'print-kanban',
    sectionId: 'visualizacoes-progresso',
    figureNumber: '04',
    title: 'Quadro Kanban por Status',
    caption:
      'Visualização Kanban distribuindo as atividades em Pendente, Em andamento, Em revisão, Concluído e Encerrado com sinalização de bloqueios e regra do executor.',
    imageSrc: '/manual-prints/visao-kanban.png',
    alt: 'Captura de tela da visualização Kanban com cinco colunas de status, barras de progresso e indicadores de bloqueio',
    highlights: [
      'Arraste cartões entre colunas ou altere o seletor de status na base de cada cartão para mover atividades rapidamente.',
      'Cartões bloqueados por dependência ou por checklist obrigatório exibem cadeado vermelho e impedem conclusão antecipada.',
      'A barra de filtros no topo atua em tempo real sobre todas as colunas — inclusive para exibir itens em Encerrado quando necessário.',
    ],
  },
  {
    id: 'print-gantt',
    sectionId: 'visualizacoes-progresso',
    figureNumber: '05',
    title: 'Linha do Tempo Gantt com Assentamentos e Dependências',
    caption:
      'Cronograma visual em escala de Dia, Semana ou Mês exibindo barras proporcionais das Etapas, Tarefas, Assentamentos pendurados, losangos de Marcos e setas de bloqueio.',
    imageSrc: '/manual-prints/visao-gantt.png',
    alt: 'Captura de tela da visualização Gantt com barras de etapas, tarefas, assentamentos proporcionais, marco em losango e seta vermelha de dependência',
    highlights: [
      'A linha vertical vermelha marca o dia atual (Hoje), enquanto a legenda superior diferencia Etapa, Tarefa, Marco e Bloqueio.',
      'Atividades divididas em Assentamentos projetam sub-barras proporcionais ao peso de cada item dentro da janela da tarefa.',
      'Setas vermelhas conectam predecessoras e sucessoras (como FS), facilitando identificar impactos imediatos no cronograma.',
    ],
  },
  {
    id: 'print-painel-detalhes',
    sectionId: 'glossario-campos',
    figureNumber: '06',
    title: 'Painel de Detalhes da Atividade — Campos Principais e Assentamentos',
    caption:
      'Painel lateral aberto em uma Tarefa exibindo nível hierárquico, status, prioridade, datas, responsável com sugestão de menor carga, cronômetro e divisão em assentamentos.',
    imageSrc: '/manual-prints/painel-detalhes-atividade.png',
    alt: 'Captura de tela do painel lateral de detalhes da atividade com campos de status, prioridade, datas, responsável, timer e divisão em assentamentos',
    highlights: [
      'A sugestão em verde abaixo do Responsável recomenda automaticamente o Assistente com menor carga ativa para agilizar a distribuição.',
      'O bloco Tempo dedicado permite iniciar, pausar, retomar e finalizar o cronômetro sem perder o tempo acumulado entre dias.',
      'Em Dividir em assentamentos, o indicador Soma: 100% / 100% confirma que os percentuais fecham corretamente e alimentam a barra de progresso.',
    ],
  },
  {
    id: 'print-painel-checklist',
    sectionId: 'glossario-campos',
    figureNumber: '07',
    title: 'Dependências, Checklist Obrigatório, Anexos e Histórico',
    caption:
      'Seção inferior do Painel de Detalhes mostrando vínculos de bloqueio (FS/SS/FF/SF), o alerta do Checklist obrigatório pendente, anexos e histórico cronológico.',
    imageSrc: '/manual-prints/painel-assentamentos-checklist.png',
    alt: 'Captura de tela da parte inferior do painel de detalhes exibindo dependências FS, aviso de checklist obrigatório pendente, anexos e histórico de alterações',
    highlights: [
      'Em Dependências e Bloqueios, marque Associar predecessor para criar vínculos FS, SS, FF ou SF sem gerar ciclos.',
      'O Checklist obrigatório exibe aviso destacado e impede a conclusão da atividade enquanto restar qualquer item desmarcado.',
      'Anexos (até 450 KB por arquivo) e Histórico de Alterações mantêm evidências e movimentações registradas na própria tarefa.',
    ],
  },
  {
    id: 'print-biblioteca-modelos',
    sectionId: 'modelos-planilha',
    figureNumber: '08',
    title: 'Biblioteca de Modelos e Importação via Planilha',
    caption:
      'Tela de Modelos reunindo estruturas padronizadas reutilizáveis, prévia hierárquica com prazos relativos (+Nd) e botões da Planilha Molde (.xlsx) e Importação Excel/CSV.',
    imageSrc: '/manual-prints/biblioteca-modelos.png',
    alt: 'Captura de tela da Biblioteca de Modelos com botões de Planilha Molde, Importar Excel/CSV, Novo Modelo e prévia de estrutura hierárquica',
    highlights: [
      'Use Planilha Molde (.xlsx) para baixar o arquivo oficial com as 8 colunas e Importar Excel/CSV para criar um modelo a partir da planilha.',
      'À direita, revise a estrutura completa do modelo (Etapas, Tarefas, Marcos, prioridades e prazos relativos) antes de aplicá-lo.',
      'Em Instanciar Modelo como Nova Lista, escolha o projeto de destino e crie uma lista pronta em poucos segundos.',
    ],
  },
];

export function getManualScreenshotsBySection(sectionId: string): ManualScreenshot[] {
  return MANUAL_SCREENSHOTS.filter((shot) => shot.sectionId === sectionId);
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

  const sectionIdSet = new Set<string>();

  for (const sec of MANUAL_SECTIONS) {
    if (matchesTokens(`${sec.title} ${sec.summary} ${sec.keywords.join(' ')}`, tokens)) {
      sectionIdSet.add(sec.id);
    }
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
    totalMatches: matchedSectionIds.length,
  };
}

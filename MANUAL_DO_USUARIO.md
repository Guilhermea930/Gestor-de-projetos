# Manual do Usuário — MainProject

**Gestão de Projetos, Cronogramas e Tarefas**  
*Versão do aplicativo: 1.0.0 · Guia oficial de operação, permissões, governança e referência de campos*

---

## Sumário

1. [Visão Geral e Navegação](#1-visão-geral-e-navegação)
2. [Perfis de Usuário, Licenças e Matriz de Permissões](#2-perfis-de-usuário-licenças-e-matriz-de-permissões)
3. [Estrutura de Trabalho: Equipes, Projetos e Visões Globais](#3-estrutura-de-trabalho-equipes-projetos-e-visões-globais)
4. [Planejamento do Projeto (PMBOK)](#4-planejamento-do-projeto-pmbok)
5. [Tipos de Lista e Governança de Cronograma](#5-tipos-de-lista-e-governança-de-cronograma)
6. [Visualizações, Hierarquia e Cálculo de Progresso](#6-visualizações-hierarquia-e-cálculo-de-progresso)
7. [Glossário Completo dos Campos de uma Atividade](#7-glossário-completo-dos-campos-de-uma-atividade)
8. [Biblioteca de Modelos e Importação via Planilha (Excel/CSV)](#8-biblioteca-de-modelos-e-importação-via-planilha-excelcsv)
9. [Relatórios e Resumo Diário por E-mail](#9-relatórios-e-resumo-diário-por-e-mail)
10. [Perguntas Frequentes e Boas Práticas](#10-perguntas-frequentes-e-boas-práticas)

---

## 1. Visão Geral e Navegação

O **MainProject** é uma plataforma colaborativa de gestão de projetos, cronogramas estruturados, planejamento e execução de tarefas. Ele organiza a operação em **ambientes isolados por empresa (organização)**, garantindo que equipes, projetos, documentos e usuários de uma organização nunca se misturem com os de outra.

### Elementos principais da tela
- **Barra Lateral Esquerda (Menu de Navegação)**:
  - **Visão Consolidada de Tarefas**: painel centralizado com todas as atividades visíveis para o seu perfil em todos os projetos.
  - **Demandas Pessoais**: espaço privado para organizar lembretes e tarefas individuais (disponível para perfis operacionais).
  - **Equipes e Projetos**: navegação em árvore das equipes cadastradas e dos projetos vinculados a cada equipe.
  - **Modelos de Cronograma**: biblioteca reutilizável de estruturas de cronograma e planilhas molde.
  - **Usuários** *(exclusivo para Gestor)*: convite, gestão de perfis, status e acompanhamento de licenças da empresa.
  - **Administração de Empresas** *(exclusivo para SuperAdmin)*: gestão global de clientes/organizações, validade contratual e limites de usuários.
- **Cabeçalho do Projeto**:
  - Exibe o nome do projeto, equipe, **status do cronograma**, ações de governança, acesso ao **Status Report Executivo** e às abas internas (**Visão Geral**, **Planejamento**, **Pontos Focais** e **Listas do Projeto**).
- **Tema de Aparência (Claro / Escuro / Sistema)**:
  - O seletor de tema permite alternar a qualquer momento entre modo **Claro**, modo **Escuro** ou seguir automaticamente o tema do sistema operacional. A preferência fica salva no navegador.

---

## 2. Perfis de Usuário, Licenças e Matriz de Permissões

O acesso ao MainProject é controlado por **5 perfis de usuário**, além da designação especial de **Operador Responsável** dentro de um projeto específico.

### 2.1 Descrição dos Perfis

1. **SuperAdmin (Administrador da Plataforma)**
   - Gerencia as **empresas (organizações)** cadastradas na plataforma.
   - Define a **data de validade do contrato**, o **limite de licenças operacionais** (Gestores, Operadores e Assistentes) e o **limite de licenças de Visualizadores**, além de poder ativar/desativar empresas e cadastrar o **Gestor inicial**.
   - Atua na administração da plataforma e pode entrar em qualquer empresa com privilégios plenos de gestão (incluindo exclusão de listas).

2. **Gestor (Administrador da Empresa)**
   - Possui controle completo dentro da sua empresa.
   - Cria, edita e exclui **Equipes** e **Projetos**, define quais membros participam de cada projeto e designa **Operadores Responsáveis**.
   - Convida novos usuários, altera perfis/cargos e ativa ou inativa contas dentro das cotas contratadas.
   - Gerencia todo o ciclo de vida do cronograma (`Finalizar planejamento`, `Modificar planejamento`, `Cancelar modificação`), cria/edita/exclui listas, atividades, dependências e **Modelos de Cronograma** (único perfil que pode excluir modelos).
   - Gera **Status Report Executivo**, acompanha relatórios gerais/mensais, visualiza o **tempo total dedicado** em tarefas concluídas e gerencia os envios de **Relatório Diário por E-mail** da equipe.

3. **Operador**
   - Visualiza os projetos aos quais está vinculado e pode **excluir listas** desses projetos mediante confirmação.
   - Pode atualizar campos operacionais (status, prioridade, descrição, checklist, assentamentos, timer, anexos, histórico manual) e **concluir ou reabrir** as atividades atribuídas a ele.
   - Pode criar, editar, duplicar e importar **Modelos de Cronograma** na Biblioteca de Modelos (não pode excluir modelos).
   - Pode usar a área de **Demandas Pessoais** e configurar seu próprio **Relatório Diário por E-mail**.

   > **Operador Responsável de Projeto**: Um Gestor pode marcar um ou mais Operadores como **Responsáveis** de um projeto específico. Nesse projeto, o Operador Responsável recebe autonomia ampliada: pode editar todo o **Planejamento PMBOK**, criar/editar/excluir listas, gerenciar o ciclo de vida do cronograma (`Finalizar` / `Modificar`), editar estrutura/prazos/pesos/dependências, criar/excluir atividades, reatribuir responsáveis, clicar em **Assumir** e gerenciar pontos focais. Mesmo como Responsável de um projeto, continua sem permissão para criar/excluir equipes, criar/excluir projetos ou convidar usuários.

4. **Assistente**
   - Perfil focado em execução direcionada.
   - Visualiza **exclusivamente as atividades atribuídas diretamente a ele** (além da lista de **Pontos Focais** dos projetos em que atua).
   - Não visualiza a aba **Visão Geral** nem a aba **Planejamento** dos projetos, e não vê atividades atribuídas a outros colegas.
   - Nas suas atividades atribuídas, pode atualizar status, prioridade, data de finalização, recorrência (em listas não-cronograma), descrição, divisão em assentamentos, checklist, cronômetro (timer), anexos, anotações no histórico e concluir/reabrir a tarefa.
   - Possui acesso às **Demandas Pessoais** e ao próprio **Relatório Diário por E-mail**.

5. **Visualizador (Somente Leitura)**
   - Acesso estritamente de consulta nos projetos aos quais está vinculado.
   - Pode consultar **Visão Geral**, **Planejamento**, **Pontos Focais**, **Listas (Árvore, Kanban e Gantt)**, usar filtros e visualizar detalhes de atividades.
   - **Não pode** criar, editar, concluir ou excluir nada; não pode anexar arquivos, registrar tempo, editar assentamentos, criar demandas pessoais ou ser atribuído como responsável de uma atividade.

---

### 2.2 Regra do Executor Único (Conclusão e Encerramento)

> **Regra obrigatória de governança:** Somente o **responsável atribuído** à atividade pode marcá-la como **Concluída** ou **Encerrada**, ou reabri-la após concluída.

- Mesmo um **Gestor** ou um **Operador Responsável** não consegue concluir diretamente uma atividade atribuída a outra pessoa.
- Caso precise finalizar uma tarefa que pertence a outro colega (ou que está sem responsável), o Gestor ou Operador Responsável deve primeiro clicar no botão **Assumir** (ou atribuir a atividade a si mesmo) e só então concluir/encerrar.
- Essa regra garante rastreabilidade real de quem efetivamente entregou cada atividade.

---

### 2.3 Gestão de Usuários e Cotas de Licenças

Na tela **Usuários** (acessível ao **Gestor**):
- As licenças da empresa são divididas em duas cotas independentes:
  1. **Usuários de Operação**: soma de contas ativas/convidadas com perfil **Gestor**, **Operador** ou **Assistente**.
  2. **Visualizadores**: soma de contas ativas/convidadas com perfil **Visualizador**.
- **Ciclo de vida de uma conta**:
  - **Convidado (Pendente)**: usuário pré-cadastrado pelo Gestor com e-mail, nome, cargo e perfil; quando fizer o primeiro login com esse e-mail, a conta é ativada automaticamente.
  - **Ativo**: usuário com acesso liberado ao sistema.
  - **Inativo**: acesso bloqueado imediatamente sem apagar o histórico de atividades realizadas. Contas inativas liberam vaga na cota da empresa.

---

### 2.4 Matriz Resumida de Permissões

| Funcionalidade / Ação | Gestor | Operador Responsável (no projeto) | Operador (comum) | Assistente | Visualizador |
|---|:---:|:---:|:---:|:---:|:---:|
| Gerenciar usuários e convites | Sim | Não | Não | Não | Não |
| Criar, editar e excluir Equipes e Projetos | Sim | Não | Não | Não | Não |
| Ver Visão Geral e Planejamento do Projeto | Sim | Sim | Sim (leitura) | Não | Sim (leitura) |
| Editar Planejamento (PMBOK) e confirmar Relatório Mensal | Sim | Sim | Não | Não | Não |
| Gerenciar Pontos Focais do Projeto | Sim | Sim | Consulta | Consulta | Consulta |
| Criar e renomear Listas do Projeto | Sim | Sim | Não | Não | Não |
| Excluir Listas do Projeto (com confirmação) | Sim | Sim | Sim (projetos vinculados) | Não | Não |
| Gerenciar Ciclo do Cronograma (`Finalizar` / `Modificar`) | Sim | Sim | Não | Não | Não |
| Criar/excluir atividades e editar estrutura/prazos/dependências | Sim* | Sim* | Não | Não | Não |
| Reatribuir responsável / clicar em **Assumir** | Sim | Sim | Não | Não | Não |
| Editar campos operacionais (status, descrição, checklist, timer, anexos) | Sim | Sim | Nas suas tarefas | Nas suas tarefas | Não |
| Concluir, encerrar ou reabrir atividade | Somente se for o executor | Somente se for o executor | Somente se for o executor | Somente se for o executor | Não |
| Criar, editar, duplicar e importar Modelos | Sim | Sim | Sim | Não | Não |
| Excluir Modelos de Cronograma | Sim | Não | Não | Não | Não |
| Usar Demandas Pessoais | Sim | Sim | Sim | Sim | Não |
| Gerar Status Report Executivo / PDF | Sim | Sim | Sim | Não | Consulta |
| Configurar Relatório Diário por E-mail | Próprio + Equipe | Próprio | Próprio | Próprio | Não |

*\*Em listas do tipo **Lista Cronograma**, alterações estruturais (criar/excluir itens, renomear, mudar nível, peso, datas ou bloqueios) só são liberadas quando o cronograma está **Em planejamento** ou **Modificando**.*

---

## 3. Estrutura de Trabalho: Equipes, Projetos e Visões Globais

### 3.1 Equipes e Projetos
- **Equipes** agrupam projetos de uma mesma área, cliente ou frente de negócio.
- **Projetos** pertencem a uma equipe e reúnem:
  - Membros vinculados e Operadores Responsáveis;
  - Visão Geral com indicadores e gráficos de progresso;
  - Planejamento PMBOK;
  - Pontos Focais;
  - Listas de atividades (Cronograma, Tarefas adicionais e Ações extras).

### 3.2 Pontos Focais
- Aba dedicada ao cadastro rápido de **contatos-chave do projeto** (nome, papel/área, e-mail, telefone e observações).
- Fica visível para todos os membros do projeto — inclusive **Assistentes** e **Visualizadores** — facilitando o alinhamento direto com clientes e áreas envolvidas.

### 3.3 Visão Consolidada de Tarefas
- Reúne em uma única tela todas as atividades dos projetos aos quais o usuário tem acesso.
- Oferece filtros combinados por **equipe, projeto, status, prioridade, responsável, prazo/atraso e busca por texto**, permitindo priorizar o trabalho diário sem precisar entrar projeto por projeto.

### 3.4 Demandas Pessoais
- Painel individual de tarefas rápidas que não pertencem necessariamente a um cronograma formal de projeto.
- Permite registrar título, prioridade, prazo, observações e marcar como concluído.
- Disponível para **Gestor, Operador e Assistente** (não disponível para Visualizador).

---

## 4. Planejamento do Projeto (PMBOK)

A aba **Planejamento** oferece um roteiro estruturado de governança baseado nas boas práticas do **PMBOK**. Todos os campos são opcionais e podem ser preenchidos gradualmente pelo **Gestor** ou **Operador Responsável**.

### Seções disponíveis
1. **Escopo**:
   - *Declaração de Escopo*: texto livre com objetivos e limites macro do projeto.
   - *Entregáveis de Escopo*: lista numerada de entregas que fazem parte do projeto.
   - *Exclusões do Escopo*: lista explícita do que **não** está incluído no projeto, evitando desvios de escopo.
2. **Pessoas (Partes Interessadas / Stakeholders)**:
   - Cadastro estruturado com **Nome**, **Parte** (ex.: Cliente, Jurídico, TI), **Função** e **Contato** (e-mail ou telefone).
3. **Premissas e Restrições**:
   - *Premissas*: condições assumidas como verdadeiras para viabilizar o planejamento (Título + Detalhamento).
   - *Restrições*: limitações fixas de orçamento, prazo regulatório, norma ou recursos (Título + Detalhamento).
4. **Plano de Comunicação**:
   - Matriz com **Público / Stakeholder**, **Informação / Conteúdo**, **Canal**, **Frequência** e **Responsável**.
5. **Gestão de Qualidade**:
   - Lista de controles com **Entrega**, **Critério de Aceitação** e **Forma de Verificação/Aprovação**.
6. **Riscos e Remediação**:
   - Mapeamento com **Risco**, **Nível** (`Baixo`, `Médio`, `Alto`), **Plano de Remediação / Mitigação** e **Responsável**.

### Relatórios de Planejamento e Lembrete Mensal
- **Gerar Relatório de Planejamento**: compila automaticamente todo o planejamento preenchido em documento pronto para consulta, download ou exportação em **PDF**.
- **Anexar Relatório**: permite subir relatórios externos (PDF, Word, Excel, imagens etc., até **450 KB** por arquivo).
- **Lembrete de Relatório Mensal**:
  - O Gestor ou Operador Responsável pode ativar o lembrete e escolher o **dia do mês** (1 a 31) em que o relatório mensal deve ser enviado ao cliente.
  - Nos **5 dias anteriores ao vencimento** (e enquanto estiver em atraso), o sistema exibe um **alerta visual destacado** no projeto até que alguém clique em **Marcar relatório como enviado**, registrando o mês, data/hora e autor da confirmação.

---

## 5. Tipos de Lista e Governança de Cronograma

Dentro de cada projeto você pode criar quantas listas precisar. Ao criar uma nova lista, escolhe-se entre **3 tipos**, cada um com regras próprias:

| Tipo de Lista | Versionada pelo Cronograma? | Entra nos Relatórios do Projeto? | Tipos de Itens Permitidos | Suporta Recorrência Automática? |
|---|:---:|:---:|:---:|:---:|
| **Lista Cronograma** | **Sim** (trava quando em vigor) | **Sim** | Etapa, Tarefa e Marco | **Não** |
| **Tarefas adicionais** | **Não** (sempre editável) | **Sim** | Etapa, Tarefa e Marco | **Sim** (em Tarefas) |
| **Ações extras** | **Não** (sempre editável) | **Não** (isolada de relatórios) | **Somente Tarefa** | **Sim** (em Tarefas) |

### Quando usar cada tipo?
- **Lista Cronograma**: use para o cronograma principal e entregas formais acordadas com o cliente. Fica protegida contra alterações acidentais depois que o planejamento entra em vigor.
- **Tarefas adicionais**: use para demandas complementares ou rotinas recorrentes que fazem parte do projeto e devem aparecer nos relatórios, mas precisam de agilidade sem abrir revisão de cronograma.
- **Ações extras**: use para ações paralelas, controles internos ou tarefas operacionais pontuais que **não devem impactar os relatórios formais** enviados ao cliente.

---

### 5.1 Ciclo de Vida e Versionamento do Cronograma

As listas do tipo **Lista Cronograma** seguem um fluxo rigoroso de controle de versão com **3 estados**:

1. **Em planejamento** *(rascunho inicial)*
   - Estrutura totalmente liberada para Gestor e Operador Responsável criarem etapas, tarefas, marcos, pesos, datas e bloqueios.
   - Ao concluir a montagem inicial, clique em **Finalizar Planejamento** para ativar a **Versão 1 (v1)** e colocar o cronograma **Em vigor**.

2. **Em vigor** *(linha de base ativa)*
   - A estrutura do cronograma (nomes, tipos, pesos, datas de início/término, exclusão/criação de itens, ordem e dependências) fica **bloqueada** para evitar desvios silenciosos.
   - A execução do dia a dia continua normalmente: alterar status, prioridade, descrição, checklist, assentamentos, anexos, timer, histórico, atribuir responsáveis e concluir tarefas.
   - Listas do tipo **Tarefas adicionais** e **Ações extras** permanecem sempre livres para criação e edição.

3. **Modificando** *(em revisão controlada)*
   - Quando for necessário replanejar o cronograma em vigor, o Gestor ou Operador Responsável clica em **Modificar Planejamento**.
   - O sistema salva automaticamente um **retrato (snapshot)** da versão anterior e destrava a edição estrutural.
   - **Finalizar Modificação**: exige o preenchimento de uma **justificativa obrigatória** explicando o motivo da alteração. Ao confirmar, o cronograma avança para a próxima versão (`v2`, `v3`, etc.), registra no **Histórico de Revisões** quem alterou, quando e por quê, e volta ao estado **Em vigor**.
   - **Cancelar Modificação**: descarta todas as mudanças feitas durante a edição e restaura integralmente o cronograma para o estado anterior sem incrementar a versão.

---

### 5.2 Exclusão de Listas

- **Quem pode excluir**: **Operadores** vinculados ao projeto, **Gestores** e **SuperAdmin**. Perfis **Assistente** e **Visualizador** não têm permissão para excluir listas.
- **Onde acionar**:
  1. No ícone de lixeira exibido no cabeçalho da lista na aba **Listas do Projeto**;
  2. Ao passar o mouse sobre a lista na **barra lateral esquerda**; ou
  3. Pelo botão **Excluir Lista** dentro do modal **Editar Lista**.
- **Confirmação e impacto**: antes de concluir, o sistema exibe uma janela de confirmação informando quantas atividades serão removidas (com aviso extra caso a lista seja uma **Lista Cronograma** em vigor). Ao confirmar, a lista e todas as suas etapas, tarefas e marcos são excluídos permanentemente.

---

## 6. Visualizações, Hierarquia e Cálculo de Progresso

Cada lista de projeto pode ser alternada entre **3 modos de visualização**, mantendo os mesmos dados sincronizados em tempo real:

### 6.1 Visualização em Lista (Árvore Hierárquica)
- Exibe a estrutura em níveis (**Etapas → Tarefas → Sub-tarefas → Marcos**) com expansão/recolhimento.
- **Arrastar e soltar (Drag-and-Drop)**: permite reordenar itens ou mover tarefas entre etapas/pais (quando permitido pelo status do cronograma).
- **Seleção e Ações em Lote**: marque múltiplas atividades para alterar **Status**, **Prioridade**, **Responsável** ou **Excluir** várias de uma vez (respeitando as regras de permissão e bloqueio de cada item).
- **Filtros rápidos**: busca por texto, status, prioridade, responsável, atrasados e bloqueados.

### 6.2 Visualização Kanban
- Organiza as atividades em colunas por status (**Pendente**, **Em andamento**, **Em revisão**, **Concluído** e **Encerrado**).
- Permite mover cartões entre colunas de acordo com as permissões do perfil e respeitando bloqueios de dependências e a regra do executor único.

### 6.3 Visualização Gantt (Linha do Tempo)
- Exibe barras temporais para cada etapa, tarefa e losangos para **Marcos**, com setas indicando **dependências** entre atividades.
- Permite ajustar zoom (dias/semanas/meses) e visualizar rapidamente sobreposições, atrasos e caminho crítico do projeto.

---

### 6.4 Como o Progresso (%) é Calculado

O MainProject calcula automaticamente o avanço percentual em cascata, sem que o usuário precise digitar percentuais manuais soltos:

1. **Atividade simples (sem filhos e sem assentamentos)**: vale `0%` quando aberta e `100%` quando **Concluída**.
2. **Atividade com Divisão em Assentamentos**: o percentual é a **soma dos percentuais dos assentamentos marcados como concluídos** (o total dos assentamentos cadastrados deve fechar exatamente `100%`).
3. **Atividade pai (com sub-tarefas/filhos)**: o percentual é a média proporcional do avanço de seus itens filhos.
4. **Etapas com Peso**: cada Etapa possui um **Peso da etapa** (padrão `1`). O progresso geral da lista/projeto pondera cada etapa conforme o peso definido — por exemplo, uma etapa com peso `3` influencia três vezes mais o progresso total do que uma etapa com peso `1`.
5. **Atividades Encerradas**: itens com status **Encerrado** são fechados administrativamente e **não distorcem** o cálculo de conclusão ativa como se tivessem sido entregues normalmente (ficam sinalizados como encerrados).

---

## 7. Glossário Completo dos Campos de uma Atividade

Ao clicar em qualquer item da lista, Kanban ou Gantt, abre-se o **Painel de Detalhes da Atividade** à direita. Abaixo está o significado exato e a regra de cada campo:

| Campo | O que significa | Quem pode editar / Regras |
|---|---|---|
| **Caixa de Conclusão (✓)** | Marca a atividade como **Concluída** ou a reabre. Se houver bloqueio ativo de conclusão, exibe um ícone de **cadeado**. | **Somente o responsável atribuído (executor)**. Bloqueada se existir dependência impedindo a conclusão. |
| **Nome da atividade** | Título principal exibido nas listas, Kanban, Gantt e relatórios (até 240 caracteres). | **Campo estrutural**: Gestor ou Operador Responsável (em Lista Cronograma, apenas quando *Em planejamento* ou *Modificando*). |
| **Nível hierárquico** | Define a natureza do registro:<br>• **Etapa**: fase/agrupador macro (fica sempre na raiz e aceita peso).<br>• **Tarefa**: atividade executável (pode ter sub-tarefas, checklist, assentamentos e recorrência em listas não-cronograma).<br>• **Marco**: evento pontual de entrega/aprovação (não tem data de início separada nem itens filhos). | **Campo estrutural**. Em listas *Ações extras*, somente o tipo **Tarefa** é permitido. Ao mudar uma Tarefa para Etapa ou Marco, eventual recorrência é removida. |
| **Peso da etapa** *(somente Etapa)* | Número maior que zero (padrão `1`, aceita decimais como `1.5` ou `2.5`) que define a importância relativa desta etapa no cálculo de progresso total. | **Campo estrutural**: Gestor ou Operador Responsável. |
| **Status** | Situação atual da atividade:<br>• **Pendente**: ainda não iniciada.<br>• **Em andamento**: em execução.<br>• **Em revisão**: aguardando conferência/aprovação.<br>• **Concluído**: entregue e finalizada.<br>• **Encerrado**: fechada/cancelada sem entrega normal. | **Campo operacional**: Gestor, Operador Responsável ou o próprio executor.<br>• **Concluído** e **Encerrado** (e reabertura) exigem ser o **executor atribuído**.<br>• Bloqueios de início impedem mover para *Em andamento* ou *Em revisão*; bloqueios de término impedem *Concluído* ou *Encerrado*. |
| **Prioridade** | Urgência da atividade: **Baixa**, **Normal**, **Alta** ou **Urgente**. | **Campo operacional**. Usada para filtros, ordenação e destaque visual no painel e no relatório diário. |
| **Data de início** *(oculto para Marco)* | Data prevista para começar a execução da etapa ou tarefa. Se for definida posterior ao vencimento, o vencimento é ajustado automaticamente. | **Campo estrutural**. Alimenta as barras da linha do tempo (Gantt). |
| **Vencimento / Término** *(ou **Data do marco**)* | Prazo final previsto para entrega (ou data exata do marco). Se for definida anterior à data de início, o início é ajustado automaticamente. | **Campo estrutural**. Usado para identificar **atrasos**, metas da semana e alertas no Relatório Diário. |
| **Data de finalização** *(oculto para Visualizador)* | Registro operacional da **data efetiva** em que a atividade foi realmente concluída (pode diferir do vencimento planejado). | **Campo operacional**. Preenchida automaticamente ao concluir e editável manualmente pelo responsável/gestor para auditoria de entrega. |
| **Recorrência automática** *(exclusiva para Tarefas em listas não-cronograma)* | Configura repetição automática em listas **Tarefas adicionais** e **Ações extras**:<br>• **Sem recorrência** (padrão)<br>• **Semanal** (+7 dias)<br>• **Quinzenal** (+15 dias)<br>• **Mensal** (+1 mês calendário, ajustando automaticamente dias 29/30/31 para o último dia do mês destino). | **Campo operacional**. **Nunca disponível em Lista Cronograma.**<br>Ao concluir a tarefa, o sistema cria automaticamente a **próxima ocorrência** (ex.: `Ciclo #2`) com status *Pendente*, datas recalculadas, **checklist zerado** e **assentamentos zerados** (mantendo títulos e pesos), sem copiar anexos ou logs antigos. Possui proteção contra duplicidade caso a tarefa seja reaberta e concluída novamente. |
| **Responsável** | Colaborador designado para executar a atividade. Apenas contas ativas dos perfis **Gestor**, **Operador** ou **Assistente** podem ser atribuídas (Visualizadores não aparecem). | Gestor e Operador Responsável podem atribuir ou alterar.<br>• **Botão Assumir**: transfere rapidamente a tarefa para o próprio Gestor/Operador Responsável.<br>• **Sugestão de menor carga**: indica automaticamente qual **Assistente** possui menos atividades abertas para ajudar a equilibrar a equipe. |
| **Tempo dedicado (Timer)** | Cronômetro opcional por colaborador com ações **Iniciar**, **Pausar**, **Retomar**, **Finalizar** e **Descartar**. Acumula tempo corretamente mesmo se pausado e retomado em dias diferentes. | **Campo operacional**. Ao **Finalizar** uma sessão, registra o tempo no histórico e soma no **Total dedicado** da atividade (visível por colaborador e no resumo gerencial). |
| **Descrição** | Espaço de texto livre para instruções detalhadas, contexto, links de referência e critérios da atividade. | **Campo operacional**. Salva automaticamente ao sair do campo. |
| **Divisão em Assentamentos** *(para atividades sem filhos que não sejam Etapa)* | Permite fracionar o progresso de uma tarefa em sub-entregas percentuais (ex.: *Levantamento 30%*, *Elaboração 50%*, *Validação 20%*). | **Campo operacional**. **Regra obrigatória:** quando ativada, a soma dos percentuais de todos os assentamentos deve totalizar **exatamente 100%** — o sistema bloqueia o fechamento do painel até que os pesos fechem 100% (ou até a opção ser desativada). Marcar assentamentos atualiza o progresso da tarefa automaticamente. |
| **Checklist** | Lista de conferência rápida de passos internos da tarefa (ex.: *Confirmar pauta*, *Enviar convite*, *Registrar ata*). Não altera o percentual formal de etapas, servindo como controle operacional do executor. | **Campo operacional**. Em tarefas recorrentes, o checklist é automaticamente copiado **desmarcado** para o próximo ciclo. |
| **Dependências / Bloqueios** | Vínculos lógicos entre atividades do projeto que controlam o que precisa acontecer antes do quê:<br>• **FS (Término → Início)**: a atividade atual só pode **iniciar** (e concluir) após a predecessora ser concluída.<br>• **SS (Início → Início)**: a atividade atual só pode **iniciar** depois que a predecessora já tiver sido iniciada.<br>• **FF (Término → Término)**: a atividade atual só pode ser **concluída** depois que a predecessora for concluída.<br>• **SF (Início → Término)**: a atividade atual só pode ser **concluída** depois que a predecessora tiver sido iniciada. | **Campo estrutural**: Gestor ou Operador Responsável. O sistema impede automaticamente a criação de **ciclos** (ex.: A bloquear B e B bloquear A). Pode ser vinculado tanto como **Bloqueada por (predecessora)** quanto como **Bloqueia (sucessora)**. |
| **Anexos** | Arquivos de evidência ou documentos de apoio vinculados à atividade (PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, CSV, TXT, MD, PNG, JPG, WEBP, ZIP). | **Campo operacional**. Limite máximo de **450 KB por arquivo** para persistência segura na nuvem. Permite download direto por qualquer usuário com acesso à atividade. |
| **Histórico / Movimentações** | Linha do tempo cronológica com registro automático de alterações (status, prazo, responsável, criação, tempo registrado, geração de recorrência) e **anotações manuais** adicionadas pela equipe. | Qualquer usuário com permissão operacional na atividade pode registrar movimentações manuais (ex.: registro de ligação, retorno do cliente, justificativa de andamento). |

---

## 8. Biblioteca de Modelos e Importação via Planilha (Excel/CSV)

A **Biblioteca de Modelos** permite padronizar processos repetitivos (ex.: *Implantação de Cliente*, *Auditoria Mensal*, *Onboarding*) para reutilizá-los em segundos em qualquer projeto.

### 8.1 O que você pode fazer na Biblioteca de Modelos
- **Criar Modelo do Zero**: montar uma estrutura completa com Etapas, Tarefas, Marcos, prioridades, prazos em dias relativos (`+N dias`), descrições e checklists.
- **Editar Modelo**: **Gestores e Operadores** podem abrir e editar qualquer modelo existente (renomear, alterar descrição, adicionar/remover/reordenar itens e checklists).
- **Duplicar Modelo**: criar rapidamente uma variação a partir de um modelo pronto.
- **Salvar Lista como Modelo**: dentro de qualquer lista de um projeto, clicar em **Salvar como modelo** transforma a estrutura real daquela lista (com hierarquia, descrições, checklists e prazos relativos) em um novo modelo reutilizável.
- **Excluir Modelo**: permitido exclusivamente para **Gestores**.

---

### 8.2 Planilha Molde Oficial (`planilha_molde_cronograma.xlsx`)

Para agilizar a criação de listas ou modelos a partir de planilhas existentes, o MainProject oferece o download da **Planilha Molde oficial** tanto na tela **Modelos de Cronograma** quanto dentro do modal **Nova Lista**.

O arquivo baixado (`planilha_molde_cronograma.xlsx`) vem com duas abas:
- **`Cronograma_Molde`**: tabela já configurada com o cabeçalho oficial e 4 linhas de exemplo prontas para substituir.
- **`Instrucoes`**: cola rápida de preenchimento de cada coluna.

#### Estrutura das 8 Colunas Oficiais

| Coluna | Obrigatória? | Valores Aceitos | Exemplo |
|---|:---:|---|---|
| **`ID`** | Recomendada | Código único da linha para montar a hierarquia pai/filho (ex.: `1`, `2`, `E1`, `T1`). Não pode repetir. | `1` |
| **`ID_PAI`** | Opcional | `ID` da Etapa ou Tarefa pai. Deixe vazio para itens na raiz. *Etapas ficam sempre na raiz.* | `1` |
| **`TIPO`** | **Sim** | `Etapa`, `Tarefa` ou `Marco`. *(Listas **Ações extras** aceitam somente `Tarefa`.)* | `Tarefa` |
| **`NOME`** | **Sim** | Título da atividade (até 240 caracteres). | `Validar documentação` |
| **`PRIORIDADE`** | Opcional | `Baixa`, `Normal`, `Alta` ou `Urgente` (se vazio, assume `Normal`). | `Alta` |
| **`PRAZO_DIAS_OU_DATA`** | Opcional | Número de dias a partir de hoje (`7` ou `+7`, entre 0 e 3650) **OU** data (`AAAA-MM-DD`, `DD/MM/AAAA` ou data formatada no Excel). | `7` ou `20/12/2026` |
| **`DESCRICAO`** | Opcional | Texto detalhado da atividade (até 4.000 caracteres). | `Revisar documentos técnicos` |
| **`CHECKLIST`** | Opcional | Itens de checklist separados por **ponto e vírgula (`;`)** ou quebra de linha (até 50 itens por atividade). | `Item 1; Item 2; Item 3` |

#### Limites e Validações Automáticas da Importação
- **Formatos aceitos**: Excel (`.xlsx`, `.xls`) e `.csv` (tamanho máximo de **5 MB**).
- **Limite de linhas**: até **100 itens** por importação.
- **Validação rigorosa**: o sistema confere se os cabeçalhos seguem o molde oficial, se não há `ID` duplicado, se todo `ID_PAI` existe, se nenhum **Marco** foi colocado como pai e se não há **referência circular** (um item sendo pai de si mesmo ou criando ciclo).
- Antes de confirmar, o sistema exibe uma **pré-visualização** com o total de Etapas, Tarefas, Marcos, itens de Checklist e eventuais avisos ou erros linha por linha.

### 8.3 Onde Importar a Planilha Preenchida
1. **Criar um novo Modelo via Planilha**: acesse **Modelos de Cronograma** → clique em **Baixar Planilha Molde** (se ainda não tiver) → preencha → clique em **Importar Planilha** → dê um nome/descrição ao modelo e confirme.
2. **Criar uma Nova Lista já preenchida via Planilha**: dentro de um projeto, clique em **Nova Lista** → escolha o nome e o tipo da lista (`Lista Cronograma`, `Tarefas adicionais` ou `Ações extras`) → selecione a origem **Importar Planilha (Excel / CSV)** → baixe o molde ou envie sua planilha preenchida → revise a prévia e confirme.

---

## 9. Relatórios e Resumo Diário por E-mail

### 9.1 Status Report Executivo (Impressão e PDF)
Disponível no cabeçalho do projeto para **Gestores, Operadores e Visualizadores**:
- Gera um documento executivo pronto para apresentação a clientes e diretoria contendo:
  - **Saúde geral do projeto** e progresso consolidado;
  - **Indicadores-chave (KPIs)**: total de atividades, concluídas, em andamento, atrasadas e marcos próximos;
  - **Progresso por lista** (incluindo *Lista Cronograma* e *Tarefas adicionais*; excluindo *Ações extras*);
  - **Entregas concluídas recentemente**, **pendências em atraso**, **próximos marcos** e **riscos mapeados no planejamento**.
- Permite **visualizar na tela**, **imprimir** ou **exportar em PDF** com layout limpo de relatório corporativo.

### 9.2 Relatório Geral / Visão Geral do Projeto
- Na aba **Visão Geral**, o Gestor e demais membros com acesso acompanham gráficos de progresso, distribuição por status/prioridade, carga por responsável e podem gerar o **Relatório Geral** do projeto.
- Respeita automaticamente a regra das listas: considera **Lista Cronograma** e **Tarefas adicionais**, deixando **Ações extras** de fora.

### 9.3 Relatório Diário por E-mail
Ajuda cada colaborador a começar o dia sabendo exatamente o que vence hoje, o que está atrasado e o que vem a seguir.
- **Configuração individual** (*Gestor, Operador e Assistente*):
  - Ativar/desativar o envio diário;
  - Definir o **horário desejado** e o **fuso horário**;
  - Escolher se deseja incluir **atividades sem prazo** e **atividades concluídas recentemente**;
  - Pré-visualizar o conteúdo do e-mail e realizar um **envio manual de teste** a qualquer momento.
- **Gestão da equipe** (*exclusivo para Gestor*):
  - O Gestor pode visualizar, ajustar preferências e disparar manualmente o relatório diário para qualquer colaborador operacional da empresa.

---

## 10. Perguntas Frequentes e Boas Práticas

**1. Por que não consigo clicar no botão de concluir uma tarefa?**  
Verifique duas regras:
- **Regra do Executor Único**: apenas o responsável atribuído à tarefa pode concluí-la. Se você for Gestor ou Operador Responsável, clique primeiro em **Assumir**.
- **Dependência bloqueando a conclusão**: se aparecer um cadeado no botão, abra os detalhes da tarefa e verifique a seção **Dependências / Bloqueios** para ver qual atividade predecessora precisa ser concluída ou iniciada antes.

**2. Por que não consigo editar o título, prazo ou excluir uma atividade do cronograma?**  
Provavelmente a atividade está em uma **Lista Cronograma** cujo status atual é **Em vigor**. Para alterar a estrutura, um Gestor ou Operador Responsável deve clicar em **Modificar Planejamento**, fazer os ajustes e depois finalizar a modificação informando a justificativa.

**3. Por que o campo de Recorrência Automática não aparece na minha tarefa?**  
A recorrência automática só está disponível para atividades do tipo **Tarefa** que estejam em listas **Tarefas adicionais** ou **Ações extras**. Listas do tipo **Lista Cronograma** não possuem recorrência para preservar a integridade do versionamento.

**4. Por que o sistema não deixa fechar o painel lateral de uma tarefa?**  
Quando a opção **Divisão em Assentamentos** está ativada, a soma dos percentuais cadastrados precisa fechar **exatamente 100%**. Ajuste os percentuais até somarem 100% (ou desative a divisão em assentamentos) para fechar o painel normalmente.

**5. Por que minha planilha foi rejeitada na importação?**  
Confirme se você utilizou a **Planilha Molde oficial** (`planilha_molde_cronograma.xlsx`) mantendo os nomes das colunas na primeira linha (`ID`, `ID_PAI`, `TIPO`, `NOME`, `PRIORIDADE`, `PRAZO_DIAS_OU_DATA`, `DESCRICAO`, `CHECKLIST`), sem ultrapassar **100 itens** nem **5 MB**, e lembrando que listas do tipo **Ações extras** aceitam somente linhas com `TIPO = Tarefa`.

**6. Qual o limite de tamanho para anexos?**  
Cada arquivo anexado a uma atividade ou ao planejamento do projeto pode ter até **450 KB**. Para arquivos muito grandes (como vídeos ou pacotes pesados), recomenda-se subir o arquivo em um drive corporativo e colar o link na **Descrição** ou em uma **Movimentação** da atividade.

**7. Quem pode excluir uma lista de tarefas e o que acontece com as atividades dela?**  
**Operadores** (nos projetos aos quais estão vinculados), **Gestores** e **SuperAdmin** podem excluir listas pelo ícone de lixeira no cabeçalho da lista, no menu lateral ou em **Editar Lista**. **Assistentes** e **Visualizadores** não possuem essa permissão. Ao confirmar a exclusão, a lista e todas as etapas, tarefas e marcos vinculados a ela são removidos permanentemente.

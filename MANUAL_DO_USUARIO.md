# Manual do Usuário — MainProject

**Versão do Aplicativo:** `2.2.0`
**Idioma:** Português (Brasil)

> Este documento acompanha o Manual interativo disponível dentro do aplicativo (botão `?` na barra superior).

---

## Sumário

1. [Visão Geral, Navegação e Notificações](#1-visão-geral-navegação-e-notificações)
2. [Perfis de Usuário, Licenças e Permissões](#2-perfis-de-usuário-licenças-e-permissões)
3. [Equipes, Painel da Equipe (Alocação e Superlotação), Painel de Entraves e Telas Operacionais](#3-equipes-painel-da-equipe-painel-de-entraves-e-telas-operacionais)
4. [Planejamento do Projeto (PMBOK)](#4-planejamento-do-projeto-pmbok)
5. [Tipos de Lista, Exclusão e Governança Discreta de Cronograma](#5-tipos-de-lista-exclusão-e-governança-discreta-de-cronograma)
6. [Visualizações (Árvore, Kanban e Gantt) e Cálculo de Progresso](#6-visualizações-árvore-kanban-e-gantt-e-cálculo-de-progresso)
7. [Painel de Detalhes (4 Abas Inferiores) e Glossário de Campos](#7-painel-de-detalhes-4-abas-inferiores-e-glossário-de-campos)
8. [Biblioteca de Modelos e Importação via Planilha](#8-biblioteca-de-modelos-e-importação-via-planilha)
9. [Usuários, Cotas, Relatórios e Resumo Diário por E-mail](#9-usuários-cotas-relatórios-e-resumo-diário-por-e-mail)
10. [Perguntas Frequentes e Boas Práticas](#10-perguntas-frequentes-e-boas-práticas)

---

## 1. Visão Geral, Navegação e Notificações

O **MainProject** é uma plataforma multiempresa para planejamento, governança de cronogramas, acompanhamento operacional, gestão de entraves e inteligência de alocação.

- **Barra Esquerda Escura:** alterna entre `Projetos`, `Tarefas`, `Entraves` (Operadores e Gestores), `Próprias`, `Equipes`, `Modelos` e `Usuários` (Gestor).
- **Árvore Lateral:** acesso rápido a Equipes, Projetos e Listas (cada lista exibe um pequeno círculo colorido identificando seu tipo, com destaque de cor para Listas Cronograma).
- **Barra Superior:** `Notificações` (sino com abas *Atribuições* e *Menções*), `Manual` (`?`) e alternância de tema (`Claro`, `Escuro` ou `Sistema`).
- **Lembrete para Operadores ao abrir o sistema:** quando houver atividades em aberto sem estimativa de esforço, o sistema exibe uma vez por sessão um lembrete amigável (*"Ajude a sua equipe a melhorar sua inteligência de alocação"*) permitindo preencher `PP / P / M / G / GG / Manual` em 1 clique.

---

## 2. Perfis de Usuário, Licenças e Permissões

- **SuperAdmin:** administra todas as empresas (tenants), validade contratual, limites de licenças operacionais e de visualizadores.
- **Gestor:** controle completo dentro da empresa, gestão de usuários/cotas, exclusão de modelos, Painel de Entraves (todos os projetos), Painel da Equipe com Gráfico de Alocação e parametrização de esforço (`PP/P/M/G/GG`, jornada diária e Faixa ideal).
- **Operador:** atua nos projetos vinculados, acessa o Painel de Entraves desses projetos, pode excluir listas mediante confirmação, cria/edita/importa modelos e recebe lembrete de estimativa ao abrir o sistema. Quando designado como **Operador Responsável de Projeto**, ganha autonomia completa naquele projeto.
- **Assistente:** visualiza apenas atividades atribuídas diretamente a ele e Pontos Focais dos projetos vinculados; pode estimar esforço e atualizar execução das suas tarefas e usar Demandas Próprias.
- **Visualizador:** acesso somente leitura aos projetos vinculados (Visão Geral, Planejamento, Pontos Focais, Lista, Kanban, Gantt e relatórios). **Não visualiza Pendências e Entraves** (nem aba, nem ícone `⚠`, nem Painel de Entraves) e não pode editar, estimar esforço ou registrar tempo.

### Regra do Executor Único (Pop-up sob demanda)

Somente o responsável atribuído pode concluir, encerrar ou reabrir uma atividade. O painel não exibe avisos fixos: apenas se outro colaborador com permissão tentar concluir ou encerrar sem ser o executor, surge o pop-up **Assumir atividade para concluir**.

---

## 3. Equipes, Painel da Equipe, Painel de Entraves e Telas Operacionais

### Painel da Equipe — Gráfico de Alocação e Superlotação (Horas Úteis)

Exclusivo para Gestores dentro de `Equipes → Painel da Equipe`:

- **Gráfico combinado (barras + curva de carga):** apresenta as horas úteis demandadas sobre a **Faixa ideal (4h a 6h/dia)** e a linha de capacidade útil (`8h/dia`).
  - **Vermelho (`> 6h/dia`):** Superlotado.
  - **Verde (`4h a 6h/dia`):** Faixa ideal.
  - **Azul (`< 4h/dia`):** Subaproveitado.
- **Cálculo exato:** `(Esforço estimado − Horas já registradas no cronômetro) ÷ Dias úteis (seg–sex, 8h/dia) até o vencimento`. Exemplo: duas atividades somando 20h úteis com 3 dias úteis disponíveis (24h), descontando previamente qualquer tempo já registrado no timer.
- **Controles:** filtro por funcionário (`Todos os integrantes` ou colaborador específico), alternância do eixo X entre **Por dia** e **Por semana**, clique em qualquer barra para inspecionar e abrir as atividades daquele período, e botão discreto **Parâmetros** para o Gestor ajustar `PP (1h)`, `P (2h)`, `M (4h)`, `G (8h)`, `GG (16h)`, jornada diária e Faixa ideal.

### Painel de Entraves

Acessível pela barra esquerda (`Entraves`) para **Operadores** (entraves dos seus projetos) e **Gestores** (entraves de todos os projetos). Permite filtrar por **com quem ocorreu o entrave** (ente interno, externo ou sem vínculo), **Equipe**, **Projeto** e **Status** (*Em aberto* ou *Solucionado*), além de concluir (`✓`), editar (caneta), excluir (lixeira) ou abrir a atividade vinculada. Invisível para Visualizadores.

### Tarefas Consolidadas, Demandas Próprias e Pontos Focais

- **Tarefas:** abas `Atividades` e `Menções`, busca em tempo real, painel `Filtros → Aplicar` (incluindo *Alocado com*) e atalho de *Relatório diário por e-mail*.
- **Demandas Próprias:** checklist pessoal de tarefas rápidas (Gestor, Operador e Assistente).
- **Pontos Focais:** diretório rápido de contatos-chave cadastrados no Planejamento PMBOK.

---

## 4. Planejamento do Projeto (PMBOK)

Roteiro estruturado com 6 abas: **Escopo**, **Pessoas (Stakeholders)**, **Premissas e Restrições**, **Plano de Comunicação**, **Gestão de Qualidade** e **Riscos e Remediação**. Suporta exportação em PDF, anexos externos (até 450 KB) e **Lembrete de Relatório Mensal** (alerta 5 dias antes do dia configurado até confirmar *Marcar relatório como enviado*).

---

## 5. Tipos de Lista, Exclusão e Governança Discreta de Cronograma

Cada lista exibe um **pequeno círculo colorido** no ícone (no menu lateral, no cabeçalho e no modal de criação/edição) para diferenciar os 3 tipos, mantendo destaque de cor próprio para **Lista Cronograma**:

| Tipo de Lista | Versionada? | Nos Relatórios? | Itens Permitidos | Recorrência? |
| :--- | :--- | :--- | :--- | :--- |
| **Lista Cronograma** | Sim (trava quando Em vigor) | Sim | Etapa, Tarefa e Marco | Não |
| **Tarefas adicionais** | Não (sempre editável) | Sim | Etapa, Tarefa e Marco | Sim (em Tarefas) |
| **Ações extras** | Não (sempre editável) | Não | Somente Tarefa | Sim (em Tarefas) |

- **Governança discreta na barra:** o estado do cronograma (`Em planejamento`, `Em vigor` ou `Modificando`) aparece de forma enxuta diretamente na barra superior junto aos controles de visualização (sem banners extensos). Para salvar uma nova versão após modificar, é obrigatório informar justificativa (ou usar *Cancelar Modificação*).
- **Exclusão de Listas:** permitida para Operadores (projetos vinculados), Gestores e SuperAdmin mediante confirmação explícita.

---

## 6. Visualizações (Árvore, Kanban e Gantt) e Cálculo de Progresso

- **Lista em Árvore:** destaque visual sutil das **Etapas** sobre **Tarefas** (em paralelo ao destaque de Tarefas sobre Assentamentos), seletor de esforço em 1 clique (`PP/P/M/G/GG/Manual`), símbolo discreto de atenção (`⚠`) ao lado do título quando há entrave em aberto, barras de progresso pastéis hierárquicas, linhas concluídas esmaecidas, drag-and-drop e ações em lote.
- **Kanban:** colunas por status (`Pendente`, `Em andamento`, `Em revisão`, `Concluído` e `Encerrado`) com ícone discreto `⚠` para entraves abertos e ajuste de esforço em 1 clique nos cartões.
- **Gantt:** escalas Dia/Semana/Mês, botão *Hoje*, sub-barras proporcionais de Assentamentos, losangos de Marcos e setas de dependências (`FS`, `SS`, `FF`, `SF`).
- **Conclusão Automática:** finalizar todos os assentamentos (soma 100%) conclui a tarefa (respeitando bloqueios e Checklist obrigatório); finalizar todos os subitens conclui a Etapa/atividade pai; **concluir qualquer atividade conclui automaticamente todos os seus entraves em aberto**.

---

## 7. Painel de Detalhes (4 Abas Inferiores) e Glossário de Campos

Para manter a tela limpa, o Painel de Detalhes é dividido em **4 abas compactas por ícone na parte inferior** (o nome de cada aba aparece ao passar o mouse):

1. **Registro:** Nome, Tipo, Peso da etapa, Status, Prioridade, Datas (`DD/MM/AAAA`, com `Data de finalização` limpa sem textos auxiliares), Recorrência (listas não-cronograma), Responsável + Assumir + Sugestão de menor carga, **Esforço estimado em horas úteis (1 clique: `PP · P · M · G · GG · Manual`)**, Cronômetro (*Timer*, descontado automaticamente do esforço restante), Descrição (com `@menções`), Divisão em Assentamentos (soma 100% + `Alocado com`), Checklist obrigatório, Dependências (`FS/SS/FF/SF`) e Anexos (até 450 KB).
2. **Comentários:** exclusivo para conversas com `@usuário` (autocompletar) e disparo de notificações no sino e em `Tarefas → Menções`.
3. **Entraves:** exclusivo para Operadores, Gestores e SuperAdmin (invisível para Visualizadores). Permite criar múltiplos entraves com campo opcional de parte envolvida (`Ninguém`, `Interno` ou `Externo`), botões de editar (caneta), concluir (`✓`) e excluir (lixeira), e resolução automática ao concluir a atividade.
4. **Histórico:** linha do tempo cronológica de eventos do sistema e registros manuais operacionais, sem `@menções` nem disparo de notificações.

---

## 8. Biblioteca de Modelos e Importação via Planilha

- Baixe a **Planilha Molde** (`planilha_molde_cronograma.xlsx`) em `Modelos` ou em `Nova Lista`.
- Aceita `.xlsx`, `.xls` e `.csv` (inclusive CSV UTF-8 separado por `;`), até 5 MB e 100 itens.
- **8 Colunas Oficiais:** `ID`, `ID_PAI`, `TIPO`, `NOME`, `PRIORIDADE`, `PRAZO_DIAS_OU_DATA`, `DESCRICAO` e `ASSENTAMENTOS` (separados por vírgula; pesos divididos igualmente fechando 100%).

---

## 9. Usuários, Cotas, Relatórios e Resumo Diário por E-mail

- **Usuários e Cotas (Gestor):** controle de licenças de Operação e Visualizadores, convites, alteração de perfis e inativação sem perda de histórico.
- **Status Report Executivo (PDF) e Relatório Geral:** consolidam `Lista Cronograma` e `Tarefas adicionais` (excluindo `Ações extras`) e oferecem opção selecionável para **incluir ou omitir Pendências e Entraves** em cada geração.
- **Relatório Diário por E-mail:** configurável por horário, fuso e conteúdo, com pré-visualização e disparo manual (Gestores gerenciam também a aba *Equipe*).

---

## 10. Perguntas Frequentes e Boas Práticas

- **Como o esforço vira barra no Painel da Equipe?** O sistema subtrai as horas já registradas no cronômetro do esforço estimado (`PP/P/M/G/GG/Manual`) e divide o restante pelos dias úteis (`8h/dia`, seg–sex) até o vencimento, destacando em vermelho acima da Faixa ideal (`4h–6h/dia`).
- **Visualizador enxerga Pendências e Entraves?** Não. O campo, a aba Entraves, o ícone `⚠` e o Painel de Entraves ficam completamente ocultos para Visualizadores.
- **Quando usar Comentários vs. Histórico?** Use **Comentários** quando quiser conversar e notificar alguém com `@usuário`; use **Histórico** apenas para registrar eventos ou observações sem disparar notificações.
- **O que acontece com entraves abertos quando concluo a atividade?** Todos os entraves ainda em aberto daquela atividade são marcados automaticamente como solucionados.

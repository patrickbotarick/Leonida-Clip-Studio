# Auditoria de UI/UX — 0.4

Data: 27/11/2026. Base preservada: `e7bc1239d3eca445630db3429f25c1b54a10830d`.
Pasta: `C:\Projetos_VS_code\Leonida Clip Studio - GMAD`.
Inspeção e testes no Chrome local, sem usar projetos pessoais para gestos destrutivos.

## Problemas, evidência e mudança

| Problema | Evidência observada na versão 0.3 | Implementação 0.4 | Validação |
| --- | --- | --- | --- |
| Timeline fora da janela | Em 1366×768, documento com 996 px; timeline de y590 até y932 | Editor fixo, canvas flexível, propriedades com rolagem própria, divisória ajustável | UI e medição DOM: documento igual à altura em 1920×1080, 1366×768 e 900×768; timeline termina no limite inferior |
| Cursor/entrada/saída separados | Três sliders e ajuste pouco visual no editor original | Régua, playhead capturado, blocos com trim, zoom, scroll e contexto ±10 s no original | UI: cursor por teclado, extensão da entrada principal de 1,0 para 0,9 s, música movida/aparada com zoom e scroll; testes matemáticos de conversão |
| Música/camada exigem números | Campos de início/duração/fades; volume adicional em 0–2 | Blocos móveis, bordas, losangos de fades; fonte/entrada no clipe explícitas nos detalhes; volume 0–200% com mute/restaurar | UI: mover música, aparar entrada/saída, fade por teclado e ponteiro; alterar volume; mover/redimensionar camada; testes de limites da fonte |
| Canvas sem manipulação | Seleção aproximada por altura e ajustes só em propriedades | Hit testing de camada/texto, borda e resize, arrasto normalizado, guias e teclado | UI: posição/resize da camada e geometria de legenda; valores persistidos no mesmo documento do render |
| Legendas longas e repetidas | Controles de cada bloco alongavam o painel | Texto/Estilo, lista compacta, detalhes só do selecionado, buscar/substituir e ações únicas | UI: texto, split/merge, trim e undo; testes de invalidação por palavra. Campos numéricos de estilo validam ao sair |
| Cards densos | Justificativas e ações editoriais competiam com edição/exportação | Explicação recolhível, menu ⋯, ações principais e barra em lote condicionada | UI: abrir projeto antigo, selecionar corte, editar/voltar com filtro preservado, descarte/Desfazer |
| Notificações dispersas | Mensagens locais e falta de ação de recuperação | Bus central, máximo 3, deduplicação por evento, snackbar com ação, erros persistentes | UI: falha real de rede e retry, descarte/undo, exportação/Ver resultado. Node verifica dedup/limite/ação |
| Exportações por ID | Identificadores longos como destaque | Título/data/status e resolução/duração, IDs em detalhes, Reproduzir/Baixar | UI: reprodução e download real; probe, hash e decode integral; testes de N/A/parcial/retry preservados |
| Falha contextual genérica | Projeto real com mensagem antiga “Ollama indisponível ou resposta inválida” | Cinco causas distintas, detalhes técnicos, modelo configurado separado do método usado; retry de candidatos sem ASR | UI: cópia sintética retornou Modelo ausente; comparação confirmou transcrição/cortes inalterados e só job contextual. Testes cobrem as cinco categorias |
| Identidade sem redução | Arte original detalhada fornecida pelo usuário | Original preservado e SVG simplificado hexagonal CL/play, favicon/cabeçalho/loading | Inspeção visual a 16 e 32 px; 32 px mantém leitura clara; 16 px prioriza silhueta/contraste |

## Evidências de interação

- Primeiro arraste da música: entrada no clipe de 1,0 para 1,502354788 s; versão
  persistida de 3 para 4 e pilha undo de 3 para 4. Não houve envio por pointermove.
- Trim esquerdo da música por teclado: fonte 0,50 → 0,60 s, entrada 1,502 → 1,602 s,
  duração 4,0 → 3,9 s. Fade-in 0,50 → 0,60 s. Trim posterior por arrasto com zoom
  e scroll horizontal observado em 397 px. Sem formas de onda fabricadas.
- A divisória aceitou teclado; em janela estreita reduziu a timeline para 218 px.
  Trilhas usam rolagem interna quando a altura escolhida não comporta todas.
- Ao interromper o servidor próprio, volume editado de 25% para 26% permaneceu
  no rascunho; surgiu Falha ao salvar/Tentar novamente. Após reiniciar e clicar,
  estado Salvo e valor 26%. Erros de polling deixam de aparecer após reconectar.
- Uma inserção real de espaço no texto de legenda não iniciou reprodução.
  Split criou dois blocos; Unir recompôs o texto; trim e Desfazer restauraram o gesto.
- Descartar no menu e Desfazer na snackbar restauraram o estado aprovado.
  Filtro Aprovados permaneceu selecionado após entrar/sair do editor.
- Diálogo de exportação recebeu foco no seletor de formato; Escape fechou o diálogo.
  Ciclo de Tab é contido no diálogo; notificações não movem o foco.
- Nova avaliação contextual em cópia sintética escolheu um nome de modelo inexistente,
  não baixou modelos, mostrou Modelo ausente e preservou segmentos/cortes integralmente.
  Não houve retranscrição. Projeto real com falha antiga permanece sem causa inferida:
  a UI informa que o diagnóstico antigo está incompleto.

## Exportação real

A composição editada (intervalo original 0,9–9,0 s, música, camada e legenda corrigida)
foi exportada pela UI. Job `3493ec7705884af0a9be3b60796f409d`: sucesso, H.264/AAC,
1080×1920, 8,100 s, 48 kHz, uma faixa de áudio. Reproduzir apresentou readyState 4,
paused false e avanço do tempo. Download feito no controle Baixar MP4, seguido de
comparação com o arquivo local e decodificação integral via FFmpeg sem erros.

SHA-256 de ambos: `739bc30659f933e40076fff44fb0c27d7b48e106b358974657e612c054e976a9`.
Exportações anteriores foram mantidas. A segunda exportação `ee3e3ece4ef947b48186bcec2418af72` cobre os ajustes finais
de legenda/fade: sucesso, reprodução real (3,32 s, readyState 4), download e decode
integral confirmados. Os resultados anteriores permaneceram disponíveis. Hash SHA-256 do MP4 final e do
download: `874aca3b8b6b540a920ec6fa1cb20172f87721c3f4d87b11bdfa4d85751df3e6`.

## Validação automatizada

- `npm run build`: TypeScript sem emissão + bundle Vite, passou.
- `node --experimental-strip-types --test frontend/tests/interaction.test.mjs`: 10 testes.
  Conversões com zoom/scroll, limites, fades, trim, invalidação de palavras, geometria,
  deduplicação e limite/ação das notificações.
- `.venv\Scripts\python.exe -m pytest -q`: 87 testes, incluindo diagnósticos e retry sem ASR,
  regressões de render/mídia/fontes/histórico e exportação parcial/N/A.
- Ruff `check --select F backend scripts tests`; `git diff --check`.

As verificações matemáticas e os mocks de timeout/JSON/rejeição não são apresentadas
como interações reais pela interface. Não se simulou falha de rede no projeto pessoal.

## Preservação e pendências

Backup SQLite local anterior à intervenção. Os nove outros projetos foram comparados
integralmente ao backup e permanecem iguais. Apenas mídia sintética identificada foi
editada; uma cópia sintética separada serve ao diagnóstico. Nenhum dado/mídia privada,
fonte, modelo, log ou backup é versionado. A imagem de identidade fornecida é o único
PNG adicionado ao código, como asset da marca solicitado pelo usuário.

Limites: prévia do navegador aproximada, especialmente fonte/quebra de linhas; render
FFmpeg/libass é a referência. A caixa de seleção de texto representa a região de estilo,
não uma medição tipográfica exata. A superfície de edição não é um editor multitrilha
com empilhamento arbitrário: preserva uma música e uma camada adicional da versão 0.3.
A pausa de timers por hover/foco e redução de movimento foram implementadas, mas não
cronometradas manualmente em todas as combinações de acessibilidade. Paginação de muitas
páginas e avaliação editorial em vídeos novos continuam dependentes de uso posterior;
não se afirma melhoria de qualidade de LLM. Sem nova inferência bem-sucedida de contexto
nesta atualização. O fallback permanece explícito.

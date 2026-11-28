## Auditoria 0.7 — 28/11/2026

Problemas confirmados: revisão reiniciava no fim; título herdava fonte/contorno;
Exportados montava vários videos e usava blocos largos; feedback de tarefa ficava
no fluxo da página; Configurações misturava projeto e diagnóstico global.

Mudanças: PlayerControls compartilhado; TitleLayer independente e plano completo;
fases ASS para deslocamento/máscara; TaskCenter por ID apresentado no top layer
ativo; categorias e resumo; posters exatos sob demanda e cards por arquivo.

Validação: UI de play/seek/mute/fim, fonte/estilo/preset/histórico, tarefas entre
páginas e em dialog, erro/retomar/cancelar/recarga, reprodução e download reais.
Frames e hash do MP4 registrados em VERSION_07.md. Tamanhos 1920×1080, 1366×768 e
900×768 inspecionados. Zoom 125% não confirmado por limitação de controle nativo;
não se afirma teste concluído. UI de volume não equivale a medição acústica.
Paginação com grande acervo segue sem ensaio manual. Nenhuma melhora de qualidade
editorial ou LLM é atribuída à atualização visual.

# Entrega 0.6 — 28/11/2026

Base main ab80c55eb3a23d6ed97782501f4466ab482fad3b; nenhum AGENTS.md encontrado.
Projeto real comparado ao backup SQLite: conteúdo idêntico após a preparação.
Somente a cópia identificada de 34,63 s e fixtures isoladas foram editadas.
Nenhuma nova transcrição ou download de vídeo foi iniciado.

Implementado: plano de legendas medido/compartilhado; titulação independente;
revisão/exportação e enquadramento ampliados; ferramentas/propriedades ajustáveis;
presets independentes; formas nativas; PNGs aprovados; Mostrar na pasta seguro.
Guia técnico e de uso: [VERSION_06.md](VERSION_06.md).

## Validação 0.6

- **Python/API/render:** suíte completa: 108 testes passaram; 13 testes Node de interação,
  build/typecheck, Ruff (erros F) e git diff --check passaram. Regressões de biblioteca,
  segurança de exclusão, arquivos compartilhados, exportação e tarefas preservadas.
  Sete testes novos cobrem Unicode, largura real, alinhamento/temporização,
  overflow sem perda, fontes reais, presets, titulação com mock, origem externa,
  argumentos do Explorer, persistência e pixels de MP4 com caixa arredondada.
- **Render integrado real:** fixture 4 s 1080×1920 com webcam/gameplay, faixa branca
  nativa, legenda escura pop, título, dois vídeos sequenciais e PNG transparente.
  Decodificação integral, pixels, duração e uma faixa de áudio; espectro confirma
  original 440 Hz e música 220 Hz, sem áudio adicional 1800 Hz sem opt-in.
- **Corte relatado real:** localizado apenas nos dados do projeto, 34,63 s,
  transcrição/blocos/tempos/ASS inspecionados. Antes/depois de 5 s renderizados;
  frase ganhou espaço sem dividir palavras. Exportação vertical completa da cópia:
  34,632683 s, 1080×1920, 60 fps, AAC estéreo 48 kHz, 38.770.932 bytes.
  Faixa branca sobre a divisão e legenda escura conferidas em frame real. Uma
  exportação horizontal de conferência também foi preservada na cópia de QA.
- **Download real pela interface:** arquivo baixado decodificado integralmente;
  hash igual ao MP4 gerenciado: f9a59a3de488f397f9b4174ed44f82ef6cb8d2d4ed26cb81442bd16cba41b095.
- **Ollama real:** llama3.2:latest em CPU, 23,89 s, sugeriu “Análise de especulações
  sobre o evento de troca de temporada”. Assuntos e citação existem na fala; nome
  manual ficou preservado, depois editado somente na cópia. Modelo pequeno ainda
  exige revisão editorial; evidência literal não prova todos os aspectos do título.
- **Chrome real:** revisão ampliada; reprodução; descarte/aprovação sob filtro sem
  perder fila; Escape/pausa; player final reproduzindo (readyState 4, tempo 3,69 s) e retorno de foco; enquadramento com
  rascunho, zoom, campos, Cancelar e Confirmar seguido de uma ação Desfazer;
  X voltou de 0,02 para 0. Preset aplicado/salvo/desfeito na cópia. Ferramentas
  expandidas e divisor por teclado funcionaram. UI conferida em 1920×1080,
  1366×768 e 800×768: dimensões do documento iguais ao viewport, sem overflow
  horizontal. Na estreita, propriedades são sobrepostas e recolhíveis.
- **Windows real:** Mostrar na pasta abriu Explorer na exportação autorizada com
  corte-01.mp4 selecionado (um item selecionado no status). Também existem testes
  mock/API para bloqueio de origem externa, arquivo ausente e argumentos sem shell.
- **Preservação:** projeto real permaneceu idêntico ao backup. Dados, mídia, renders
  de QA, pesos, caches e relatórios privados permanecem ignorados pelo Git. Os sete
  PNGs demonstrativos autorizados são os únicos novos assets de imagem versionados.

## Limites e distinção de evidências

A prévia canvas compartilha linhas/posições, mas rasterização/baseline/animação
continuam aproximadas; o render fiel e MP4 são referência. Não há estilo por bloco.
Pop/rise mantêm caixa estática; destaque por palavra é limitado à animação nenhuma.
Texto do HUD incorporado à imagem não é corrigido. Falhas de reconhecimento
precisam de correção manual. O teste integrado com adicionais usa mídia sintética;
a cópia real valida o caso de legenda/faixa, sem adicionais que não existiam nela.
Não foi realizada nova auditoria editorial de todas as sugestões do usuário.
Os roteiros abaixo são históricos das entregas anteriores.

---

# Auditoria 0.5 — 27/11/2026

Base preservada: e754d05ec6f086270240f0a07f59a600f9ad0b75. Execução local no Chrome.
O registro 0.4 abaixo é histórico de outra instalação, não validação deste PC.

Checks finais: 101 testes Python, 13 testes Node, build/typecheck e audit sem
vulnerabilidades. Provedor YouTube de recuperação simulado é identificado abaixo.

## Verificado nesta entrega

- **Determinístico/API:** migração de projeto antigo/adicional único, nomes repetidos,
  metadados, estados separados, arquivo/restauração, lixeira persistente, exclusão
  permanente somente em descartáveis, falha parcial/retry, tarefa ativa, proteção
  externa/compartilhada/junction e limpeza seletiva. Biblioteca foi exercitada com
  45 projetos na API. Recuperação da fonte teve download simulado, probe real e
  casos compatível/incompatível; não realizou novo download real do YouTube.
- **Render real:** 1080×1920, 4 s, webcam/gameplay, vídeos amarelo/verde sequenciais,
  PNG transparente simultâneo acima, música 220 Hz, original 440 Hz reduzido,
  legenda pop e título. Decodificação integral, pixels de cor/transparência/animação,
  duração e faixa única conferidos. Áudio de vídeo 1800 Hz permaneceu ausente sem
  opt-in. Parser out_time_us=N/A e recuperação de exportação continuam na suíte.
- **Interface real:** somente projeto sintético descartável foi alterado. Renomear,
  observações/tags, arquivar/restaurar, lixeira/Desfazer, salvar, undo/redo de volume,
  reabrir com 45%, animação pop, reutilizar asset, duplicar vídeo no cursor de 3 s
  (mesma faixa sequencial), PNG em segunda faixa e música existente na biblioteca.
  O projeto pré-existente do usuário foi preservado sem edição ou exclusão.
- **Exportar → baixar → reproduzir:** iniciado pela UI, MP4 final 1.432.617 bytes,
  1080×1920, 6 s, uma faixa de áudio. Reprodução no navegador observada (readyState 4,
  tempo avançando, sem erro). SHA-256 do arquivo baixado igual ao gerenciado:
  dcc848616b679810ec8813307bee2622d94bac196bd88a088f1ee9967c3adf15.
  Download da fonte também pela UI: 804.078 bytes, 640×360, 8 s; hash
  f1e062ed41b03179a7f734acd061ddc627abc256ddbca22708b5f35a50ab2093.
  Ambos foram decodificados integralmente após o download.
- **Layout real:** 1920×1080, 1366×768, 900×900 com lateral aberta/recolhida.
  Sem overflow horizontal de página; ações mediram clientWidth=scrollWidth.
  Editor também conferido em área CSS 1093×614 (equivalente ao espaço de
  1366×768 em 125%): altura de documento=614, timeline terminando em 614.
  Templates têm posters/loops sintéticos próprios e prévia maior inspecionada.
- **Modelos reais:** base CPU/CUDA e llama3.2 CPU; resultados/limitações em
  DEVELOPMENT_STATUS.md. Diagnóstico discrimina detecção, validação e opcionais.

## Limites da validação

A extensão do Chrome bloqueou o upload automatizado por exigir permissão de URLs
file; não alteramos essa permissão. Importação principal e de assets foi concluída
por HTTP no mesmo backend, e a edição/exportação subsequente foi pela UI. Portanto
não se declara o seletor de arquivos automatizado como validado de ponta a ponta.

Os atalhos enviados pela automação não mudaram o zoom real do Chrome. A área CSS
equivalente foi inspecionada, mas zoom nativo 125% continua como teste manual.
Exclusão permanente, falhas parciais, restart/restauração, compartilhamento e grande
volume foram verificados por testes isolados/API; a UI validou o Desfazer da lixeira.
A recuperação de YouTube foi validada com provedor simulado e mídia real sintética;
nenhum vídeo externo foi baixado para essa verificação.

Esses limites são de verificação, não autorização para usar projetos reais nos testes.
Referências externas OpusClip/Cut.pro não foram inspecionadas novamente. Somente
as observações já fornecidas orientaram a navegação; não se atribui a elas editor
ou funcionalidades inferidas.

---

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

Validação técnica 0.7: build/typecheck; 13 testes Node; suíte completa de 111 testes
Python aprovada com diretório temporário curto e isolado fora do sandbox. Os três
casos de biblioteca que falharam no sandbox passaram nessa execução. Ruff (F) nos
arquivos alterados e diff conferidos. Nenhuma dependência nova foi instalada.

Na inspeção final em 900×768, o limite inferior dos controles ficou em 723,95 px
e o diálogo em 744,95 px (janela 768 px), com todos os controles acessíveis. Trocar
entre dois cortes sintéticos deixou somente uma fonte reproduzindo; fechar resultou
em zero fontes ativas e retornou o foco ao botão da prévia. Velocidade 1,25× foi
confirmada no elemento de vídeo. Uma cópia sem proxy também exibiu erro de mídia;
o proxy sintético foi copiado para completar o teste, sem alterar o projeto original.

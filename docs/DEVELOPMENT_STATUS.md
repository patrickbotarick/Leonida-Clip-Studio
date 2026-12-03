## Entrega 0.8 — 03/12/2026

Interface, paleta guiada, movimento temporal, montagem interna, textos, MCP local,
mapa/contexto e pacote de publicação. [Guia da versão](VERSION_08.md) e
[execução das oito etapas](EVOLUTION_PLAN.md). 139 testes Python, 13 Node e build
aprovados. QA em cópia do vídeo real: MP4 de 5 s 1080x1920, uma faixa de áudio,
SRT/TXT e manifesto; 11 documentos pessoais idênticos ao backup. MCP exposto em
Configurações → Codex e MCP, com configuração copiável; sem inferência embutida.

## Entrega 0.7 — 28/11/2026

Implementação integrada ao modelo 0.6, sem nova instalação. Player compartilhado,
título independente com plano completo, animações ASS laterais/máscaras, central
de tarefas, categorias globais e galeria de exportações. Render e download reais
em mídia sintética; não se alteraram projetos pessoais para esse teste. Backup
SQLite local antes de ampliar os presets. Testes/evidências e pendências em VERSION_07.md.
Zoom nativo 125% permanece sem confirmação automatizada. Prévia do navegador
continua aproximada na rasterização; plano e fonte usados são compartilhados.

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

# Estado integrado 0.5

Base: e754d05ec6f086270240f0a07f59a600f9ad0b75, main. O bloco anterior abaixo é
histórico; hardware e validações anteriores não representam este computador.

Biblioteca única, ciclo de vida separado, armazenamento e download da fonte,
coleção de elementos/faixas, PNG transparente, animações ASS e templates ilustrados
estão implementados. Migrações e limites: [VERSION_05.md](VERSION_05.md).

Validação nesta máquina (27/11/2026, horário de São Paulo): Ryzen 7 7700X,
31,0 GiB RAM, RTX 3060 12.288 MiB, driver 621.14. Na leitura anterior aos testes,
4.649 MiB livres; memória livre variou e GPU chegou a 99% de utilização com outros
programas abertos. Nenhum desses programas foi encerrado pelo preparo.

Whisper base, mesma fala SAPI PT-BR, beam 5, VAD, float32 em CPU/CUDA, incluindo
carga e iteração: CPU 41,547 s; CUDA efetivamente usado 49,907 s, 9 segmentos e
77 palavras em cada. Teste pequeno e sistema ocupado: não demonstra ganho de GPU.
cuBLAS 12.9.1.4/cuDNN 9.28.1.4 instalados isoladamente, sem alteração de driver.

Ollama portable oficial 0.40.19 e llama3.2:latest (~2 GB) instalados localmente.
Automático excedeu 180 s. Nova execução controlada em CPU passou em 51,81 s,
com validação de IDs/evidência/intervalos. Ainda incluiu menu apesar da instrução;
estrutura válida não comprova qualidade editorial. Preferência contextual deste
navegador foi definida como CPU; não foi codificada como configuração de outro PC.
Relatórios locais ficam em data/validation; nenhum peso/configuração privada é versionado.

Checks finais: **101 testes Python e 13 testes de interação passaram**;
build/typecheck concluídos, npm audit sem vulnerabilidades e 52 pacotes Python
compatíveis (50 normais + 2 opcionais CUDA). O render integrado incluiu teste de
transparência e mudança dos pixels da animação; nenhum vídeo pessoal foi analisado.

Checks e evidências de UI são registrados em [UX_AUDIT.md](UX_AUDIT.md).

---

# Estado de desenvolvimento — 0.4 — 27/11/2026

## Entrega 0.4

Implementação de manipulação direta integrada ao modelo de edição 0.3: timeline,
canvas, painéis contextuais, notificações e galeria. Não há migração destrutiva de dados.
Backup local antes da intervenção: `data/backups/before-ux-20261127-151631.sqlite3`.
Os nove projetos anteriores fora da mídia sintética de teste foram comparados ao
backup e permanecem idênticos. O teste contextual usa uma cópia identificada da mídia
sintética; a transcrição e os cortes originais não foram alterados.

Build/typecheck, 10 testes Node e 87 testes Python passaram; Ruff (erros F) e
`git diff --check` conferidos. Os testes da correção N/A, render, validação de MP4,
mistura, fontes, histórico, persistência e resultados parciais continuam passando.

Validação manual no Chrome: editor em 1920×1080, 1366×768 e 900×768; gestos/teclado,
falha real de autosave com recuperação, descarte/desfazer, diálogo de exportação,
modelo ausente sem retranscrição e render/download reais. A auditoria detalha quais
verificações foram feitas pela interface e quais são testes automatizados.

A prévia do navegador continua aproximada (tipografia/quebras); render FFmpeg/libass
é a referência. Não se mediu melhoria da qualidade editorial, nem houve nova inferência
bem-sucedida de LLM nesta etapa. Não foram baixados modelos nem fontes privadas.

## Histórico 0.3


## Correção confirmada no projeto real

Foram localizadas duas exportações do mesmo corte de 255,33–314,86 s, contendo
apenas SRT/CSV/JSON, erro N/A e estado incorreto de conclusão. Uma terceira tentativa
identificada reproduziu a falha sem editar parâmetros: traceback em media.run,
na conversão float(out_time_us), e MP4 parcial de 48 bytes. Comando completo e
traceback permanecem em data/validation/reproduction-*.log. Backup SQLite foi
feito antes das alterações, em data/backups/before-v03-*.sqlite3.

A tentativa corrigida do mesmo corte gerou MP4 H.264/AAC, 1080×1920, 60 fps,
59,533333 s, 82,87 MiB e uma faixa estéreo. Foi reproduzido pela interface (tempo
avançou, readyState 4) e baixado pelo botão. O arquivo entregue em Downloads
teve SHA-256 idêntico ao resultado do projeto e decodificação integral sem erro.
Todas as tentativas anteriores foram preservadas. Logs de processamento ficam em
data/logs/<job>-media.log e traceback por corte em data/logs/<job>.log, sem envio ao Git.

A nova tentativa acionada pelo botão da interface também concluiu: 83,25 MiB,
mesmos limites/layout/legendas/faixa, 1080×1920 com pixels quadrados, reprodução
observada com tempo avançando e readyState 4. A composição sintética de oito
segundos com música/camada/fonte gerou 1,60 MiB, foi baixada pela interface e teve
hash idêntico e decodificação integral. O card reproduziu imagem adicional e
composição; Espaço nos botões reproduzir/pausar funcionou sem acionar dois players.

Uma exportação real 0.1 com registro apenas de nomes também foi validada: manifesto,
duração/streams/resolução e decodificação, resposta Range 206 e hashes idênticos de
todos os arquivos antes/depois. O app oferece validação dos resultados antigos
sem regravá-los. A regressão integrada correspondente foi reexecutada e passou.

O parser agora consome chunks/linhas incrementalmente e tolera N/A, vazio,
incompleto e não finito. Percentual de render limita-se a 99; a validação ainda
precisa terminar. Sem timestamp, progresso é indeterminado. A proteção usa saída,
stderr e crescimento do arquivo (15 minutos sem atividade), em vez de matar após
180 segundos sem timestamp. FFprobe usa duração do contêiner, stream, ticks/base
ou tag temporal válidos; se não há alternativa finita positiva, retorna erro claro.
Frame rate desconhecido fica indeterminado, sem inventar zero.

MP4 só é promovido atomicamente após probe e decodificação completa com xerror.
Rotas negam parciais/caminhos fora da pasta/resultados não publicados, servem MP4
como inline ou anexo e suportam Range. Resultados distinguem total/parcial/falha,
cancelamento/interrupção; retomada não refaz vídeos já concluídos.

## Edição 0.3 integrada

Volume original 0–200%/mute/restaurar; música local com entradas, duração, ganho,
fades e repetição; uma camada de vídeo adicional com recorte temporal, geometria,
encaixe e áudio opcional desligado por padrão. Imagem adicional fica sob legendas
e título. A mistura inclui o original uma vez, sem normalização de ganho para cima,
com limitador e duração fixa. Texto e título mantêm tempos absolutos do original;
camadas adicionais usam entrada relativa ao clipe e entrada própria do arquivo.

Novos campos recebem padrões compatíveis ao ler edições antigas. Participam do
autosave, histórico e manifesto; mídia adicional é copiada para o projeto.
Remover uma referência não apaga o arquivo, permitindo desfazer. O render fiel
usa o cursor como início, mesma composição/mistura/ASS e revisão no nome do cache.

fontTools 4.69.1 valida fontes TTF/OTF estáticas com cmap/contornos. Catálogo local
seleciona faces regulares; o arquivo é servido ao navegador e a família ao libass.
Fontes importadas ganham família exclusiva dentro da cópia gerenciada, evitando
colisão com fontes instaladas. Fonte ausente é erro útil, sem substituição silenciosa.
O teste real verificou pixels de texto e fontselect do libass para a família importada.
Fontes do Windows não são versionadas ou distribuídas com o aplicativo.

## Validação 0.3

Suíte ampliada: **80 testes passaram**, com os 59 testes anteriores mantidos.
Inclui parser/metadados controlados, cancelamento de processo real, job de
exportação com FFmpeg real e telemetria inválida injetada, estados total/parcial,
Range/download/arquivo removido, importações via API, histórico, fonte ausente,
volume zero/padrão, fades medidos por frequência e camada testada por pixels.
Vídeos sintéticos distinguem regiões/tempos; não foram usados como prova editorial.
Build e typecheck passaram.

YouTube foi testado novamente em projeto novo: jNQXAC9IVRw, consulta, download
confirmado até 720p, união, 320×240/15 fps/19,028 s, cache íntegro reutilizado e
exportação vertical validada de um intervalo manual de cinco segundos. Relatório
local em data/validation/youtube-v03.json. Não houve cookies ou conteúdo privado.

Pela interface foram verificados volume, restauração, busca/aplicação de fonte,
reabertura dos parâmetros adicionais, linha do tempo, mudança de ganho e render
fiel de cinco segundos com as três camadas. Uploads adicionais/fontes foram
validados pelo endpoint real e por testes integrados. A automação do seletor do
Chrome ficou bloqueada pela configuração de acesso a arquivos da extensão;
isso não foi registrado como sucesso de upload pela interface. O download pela
interface foi efetivamente concluído.

## Limitações atuais

- Uma música e um vídeo adicional por corte; sem montagem ilimitada/transições.
- Navegador representa fontes, fades, limiter e sincronização de forma aproximada;
  o render curto é a conferência fiel. Importações de vídeo adicional preparam proxy
  completo com indicador indeterminado, podendo demorar em arquivos longos.
- Fontes variáveis/TTC não são suportadas. Projetos que usam fonte instalada
  precisam dessa fonte ou de nova importação ao mudar de computador.
- Arquivos adicionais até 2 GiB; fontes até 30 MiB. Mídia gerenciada removida fora
  do app exige nova importação. Sem separação de voz/instrumentos.
- Avaliação editorial e desempenho em gravações de várias horas continuam pendentes.

## Histórico técnico 0.2

Evolução do aplicativo existente, preservando dados e histórico. SQLite recebe
somente uma tabela adicional de templates; projetos antigos continuam legíveis.
A edição de um corte cria documento versionado, sem alterar seu arquivo original.

## Integrado

Importação local e YouTube; fila sequencial; galeria paginada com seleção,
ordenação, filtros e feedback; editor com autosave/revisões/undo/redo; cinco layouts;
regiões manuais normalizadas; templates em lote; legendas próprias por corte;
SRT/ASS; render fiel curto; manifesto completo e exportação incremental por clipe.
Análises preservam trabalho revisado. Pool pré-contextual conserva mais alternativas
sobrepostas e a seleção final usa deduplicação mais estrita. Sem preenchimento artificial.

Bibliotecas/configurações anteriores permanecem, incluindo PyAV 16.0.1 (19 havia
quebrado uma opção do Faster-whisper) e FFmpeg 7.1 do wheel local (9.1 reproduziu
travamento ao cortar AAC não padrão). FFprobe 9.1 continua apenas para inspeção.

## Hardware e versões observadas

| Item | Observado |
|---|---|
| Sistema/shell | Windows 11 Pro 10.0.26300 / PowerShell 7.6.9 |
| CPU | i5-12400F, 6 núcleos / 12 processadores lógicos |
| RAM | 33.387.776 KiB visíveis, aproximadamente 31,8 GiB |
| GPU | RTX 3050, **6.144 MiB** pelo NVIDIA-SMI |
| VRAM livre | 2.652 MiB; outra leitura 2.309 MiB; valores momentâneos |
| Driver | 621.40, CUDA UMD 13.5 reportado pelo driver |
| Python / Node / npm | 3.12.13 / 24.11.1 / 11.6.2 |
| ASR | Faster-whisper 1.2.1 / CTranslate2 4.9.1 / PyAV 16.0.1 |
| YouTube | yt-dlp 2026.11.23 / yt-dlp-ejs 0.8.0 / Node explícito |
| CUDA opcional local | cuBLAS 12.9.1.4 / cuDNN 9.28.1.4, wheels Windows na .venv |

RAM não foi confundida com VRAM. Detecção CUDA inicialmente não comprovava
inferência: houve falha real por DLL ausente, com fallback informado para CPU.
Depois, bibliotecas foram instaladas somente na .venv e seus diretórios registrados
no processo worker, sem instalar driver ou alterar PATH global.

## Testes reais

### CPU e GPU

Mesmo trecho sintético PT-BR de 20 s, tiny multilíngue instalado, beam 5, VAD,
idioma pt, precisão **float32 em ambos**, com carregamento/iteração medidos e
extração de áudio já concluída:

| Solicitado | Usado | Segundos | Fallback |
|---|---|---:|---|
| CPU | CPU | 1,250 | Nenhum |
| CUDA | CUDA | 1,110 | Nenhum |

Foi inferência real. É uma execução pequena, sem conclusão estatística ou
extrapolação para vídeos longos. Modelos maiores e CUDA int8_float16 precisam de
medição própria. Relatório local: data/validation/v02-benchmark-final.json.

### YouTube

Primeiro ID BaW_jenozKc retornou realmente “This video is unavailable”. Depois,
jNQXAC9IVRw (“Me at the zoo”, jawed) concluiu consulta, download confirmado até
720p, união, SHA-256, FFprobe e proxy. Duração consultada 19 s; estimativa 475.961
bytes; resultado MKV 474.592 bytes, **320×240**, 15 fps, Opus estéreo, 19,028 s.
Não houve ampliação. Repetição reutilizou o completo após verificação de integridade.
Restrição/login/live/cache corrompido/cancelamento têm entradas controladas/mocks;
não foram extraídos cookies nem acessados conteúdos privados para o teste.

### Ollama

llama3.2:latest real, execução solicitada automática, transcrição controlada de
oito segmentos. Schema, IDs, evidência e limites validados; retornou um corte
0–63,9 s em 76,70 s (40,34 s reportados de carregamento). A leitura posterior de
/api/ps estava vazia; não foi comprovada a quantidade de VRAM usada nessa chamada.
Não se anuncia execução integral em GPU. Ainda incluiu menu apesar da instrução:
schema válido não comprova boa seleção editorial. Gemma 26b/31b não foram executados.

### Engenharia e interface

A suíte completa executada passou em **59 testes**. Mantém os testes anteriores e acrescenta edição/histórico, templates,
coordenadas compartilhadas TS/Python, projetos antigos, palavras invalidadas,
cache/URLs/cancelamento e falhas CUDA durante iteração. Mocks são identificados.
Renders reais conferem regiões vermelha/azul em posições opostas, 1080×1920,
duração e uma faixa de áudio sem ganho duplicado. O teste de clarão/pulso e
frequência da faixa escolhida continua verificando sincronismo. Lote com um corte
inválido preserva e publica o outro concluído. Os cinco templates tiveram renders reais verificados.

Build/typecheck e npm audit executados. No navegador: galeria/editor, arraste de
região, autosave, correção com alinhamento invalidado e render fiel concluído.
Desfazer/refazer restaurou a correção; após reabrir o editor, regiões e texto
continuaram salvos. Exportação pela interface gerou MP4, SRT, ASS, CSV e manifesto.
Em 1920×1080 e 900×1000 os painéis foram observados separados, sem overflow
horizontal; propriedades são recolhíveis. Cut.pro foi somente navegado, conforme
UX_REFERENCE.md. Dados e mídias de validação não são versionados.

## Limitações

- Avaliação editorial sistemática ainda pendente. Um projeto local de gameplay
  existente foi preservado; sua presença não comprova qualidade editorial desta versão.
- Canvas é aproximado para métricas de fonte, quebras e destaque; render de 5 s é
  a conferência fiel. Crop pode diferir em poucos pixels pelo arredondamento par.
  Rotação/pixel aspect incomuns precisam de validação adicional.
- Fundo sólido implementado; desfocado e tracking não são oferecidos. Sem detector
  de jogadas, NVENC anunciado, publicação, editor multifaixa, serviços remotos ou REA.
- Modelos grandes podem exceder VRAM, que varia com outros programas. A fila do
  app não controla processos externos nem encerra o servidor Ollama.
- Render/inferência interrompidos recomeçam com caches completos. Download parcial
  depende de suporte do yt-dlp/servidor. Arquivos completos concluídos são mantidos.
- Proxies, cópias, PCM e bibliotecas GPU usam disco. CPU continua disponível.
- YouTube pode alterar o extrator ou negar conteúdo; erros/nova tentativa ficam no histórico.

Validação técnica 0.7: build/typecheck; 13 testes Node; suíte completa de 111 testes
Python aprovada com diretório temporário curto e isolado fora do sandbox. Os três
casos de biblioteca que falharam no sandbox passaram nessa execução. Ruff (F) nos
arquivos alterados e diff conferidos. Nenhuma dependência nova foi instalada.

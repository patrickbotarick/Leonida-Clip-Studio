# Estado de desenvolvimento — 0.2 — 27/11/2026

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

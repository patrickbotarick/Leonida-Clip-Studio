# Estado de desenvolvimento — 27/11/2026

Protótipo local 0.1 implementado a partir da base limpa, sem recuperar código antigo.

## Implementado

- FastAPI em `127.0.0.1:8765`; React/TypeScript/Vite servido pelo mesmo processo.
- Importação por streaming em blocos; cópia do original, inspeção de MP4/MKV/MOV,
  metadados das faixas, prévia H.264/AAC e amostra da faixa selecionada.
- SQLite com projetos e tarefas, fila sequencial, processo separado por tarefa,
  trava para uma instância por área de dados, cancelamento da árvore de processos
  própria e recuperação de tarefas interrompidas. Não há retomada do byte de upload.
- Faster-whisper PT-BR real, VAD, segmentos e palavras, offset original para
  processamento parcial, cache, CPU int8 e opção CUDA com fallback.
- Candidatos ancorados na fala e em picos medidos de energia; pausa e fim de
  segmento orientam limites. Não há intervalos artificiais para completar a lista.
- Ollama local opcional: modelos instalados, lotes até três candidatos, schema
  limitado a IDs/citações reais, validação adicional de intervalo/evidência/nota,
  e fallback honesto por sinais quando o provedor falha. Inferência contextual em CPU.
- Revisão com player, início/fim numéricos e sliders, título, aprovação/descarte/
  restauração, edição de legendas e persistência das escolhas de áudio.
- MP4 H.264/AAC com uma faixa explícita ou sem áudio, SRT relativo ao corte,
  JSON e CSV. Horizontal, vertical com quadro completo e fundo ou recorte
  horizontal ajustável. Legendas incorporadas via libass quando disponível.
- Scripts de configuração, abertura e diagnóstico com caminhos contendo espaços.

## Hardware e ambiente efetivamente identificados

| Item | Observado |
|---|---|
| Sistema | Windows 11 Pro, 10.0.26300 |
| Shell | PowerShell 7.6.9; scripts de entrada também usam Windows PowerShell |
| CPU | Intel Core i5-12400F, 6 núcleos / 12 processadores lógicos |
| RAM | 33.387.776 KiB visíveis, aproximadamente 31,8 GiB |
| GPU | NVIDIA GeForce RTX 3050, 6.144 MiB de VRAM pelo NVIDIA-SMI |
| VRAM ocupada na inspeção | 4.007 MiB; valor momentâneo, não uma reserva do app |
| Driver | 621.40; CUDA UMD 13.5 reportado pelo driver |
| Python usado | 3.12.13 isolado em `.venv`, runtime local em `.tools/python` |
| Node / npm | 24.11.1 / 11.6.2 |
| Processamento FFmpeg | 7.1 fornecido pelo wheel fixado de imageio-ffmpeg 0.6.0 |
| Inspeção FFprobe | 9.1 portable Gyan, checksum validado |
| ASR | faster-whisper 1.2.1, CTranslate2 4.9.1, PyAV 16.0.1 |
| Ollama instalado | llama3.2:latest, gemma4:26b, gemma4:31b |

Não foi inferido que este hardware seja o computador pessoal do usuário.
CUDA do driver não comprova cuDNN/cuBLAS utilizáveis pelo CTranslate2.

## Validação executada

- **30 testes pytest passaram**, incluindo respostas contextuais controladas
  válidas/inválidas, offsets por palavra, limites/sobreposição, deduplicação,
  legendas relativas, SQLite, recuperação, cancelamento/retomada, isolamento
  da fila e fallback com provedor indisponível simulado.
- Integração real com FFmpeg/FFprobe e FastAPI: importação de MKV sintético,
  corte de 3 a 9 segundos, MP4 com duração esperada dentro de 120 ms,
  clarão e pulso sonoro sincronizados dentro de 60 ms, frequência 880 Hz da
  **segunda faixa**, somente uma faixa na saída e amplitude sem mix duplicado.
- Exportações verticais reais em 1080×1920, quadro completo com legenda
  incorporada e recorte ajustável sem áudio; SRT, JSON e CSV conferidos.
- Build TypeScript/Vite e `npm audit` passaram, sem vulnerabilidades reportadas
  na árvore npm verificada. Não é uma auditoria completa de segurança.
- Inspeção visual no navegador: tela inicial, player carregado, sugestões,
  aprovação e exportação pela interface; links MP4/SRT/JSON/CSV apareceram.
  Layouts em 1440×1000 e 2560×1440 sem overflow horizontal pelo DOM.
- **Whisper real**: `tiny` multilíngue, CPU int8, fala sintética PT-BR da voz
  Microsoft Maria Desktop; intervalo original de 3 a 35 s produziu 4 segmentos
  e 48 palavras na última execução. Offset ≥ 3 s e reutilização do cache sem autorizar download
  foram conferidos. Há erros de transcrição, esperados neste teste pequeno.
- **Ollama real**: `llama3.2:latest`, CPU, transcrição controlada de oito segmentos.
  Uma resposta passou na validação de IDs, evidência e duração. O modelo
  selecionou o intervalo de 0 a 63,9 s; isso não demonstra boa escolha editorial.
  A resposta incluiu todo o exemplo, inclusive o fim no menu, apesar da instrução.
  Também houve respostas inválidas anteriores, corretamente rejeitadas.
- Relatórios detalhados e mídias sintéticas ficam em `data/validation` e
  `data/fixtures`, ignorados pelo Git. Projetos sintéticos locais são identificados
  como teste, não resultados simulados apresentados como gameplay real.

## Decisões decorrentes dos testes

PyAV 19 removeu uma opção usada pelo Faster-whisper 1.2.1; fixado PyAV 16.0.1.
FFmpeg 9.1 reproduziu travamento ao recortar a faixa AAC não padrão da mídia
sintética; o mesmo comando concluiu com FFmpeg 7.1 do wheel local. A aplicação
usa este último para processamento, e FFprobe 9.1 somente para inspeção.
O Vite foi atualizado para 6.4.6 após o primeiro relatório de dependências.
O schema Ollama restringe IDs e evidências para evitar confusão com segundos.

## Limitações e pendências

- **Validação editorial com gameplay real pendente**. Nenhum vídeo pessoal foi
  procurado fora da pasta do projeto. Não há métricas de utilidade ou viralização.
- `base`, `small`, modelos maiores e caminho CUDA não foram executados neste
  computador. CPU é a configuração comprovada. Modelos Ollama grandes não foram testados.
- Silêncio sem variação de energia e sem fala pode não produzir candidato.
  Não há reconhecimento de jogadas, detecção de cenas/movimento ou webcam.
- Sem composição manual gameplay+webcam nesta versão; sem XML/Premiere,
  redes sociais, downloads de plataformas, login, serviços remotos ou REA.
- Prévia é um proxy até 1280 px de largura; preparação integral custa tempo
  e espaço. A prévia de recorte é aproximada, não uma renderização das legendas.
- Cada importação guarda uma cópia local do vídeo; áudio PCM e proxies podem
  ocupar bastante espaço. Disco cheio gera falha recuperável, sem apagar originais.
- Retomar significa reexecutar uma etapa usando caches concluídos; não retoma
  no meio da inferência ou do arquivo de saída parcial. Downloads de modelos
  dependem de acesso à rede; vídeos/transcrições ficam no computador.
- Ao cancelar uma requisição em andamento, o cliente do Ollama termina, mas
  o servidor Ollama externo pode continuar a inferência até finalizar. O app não
  encerra o serviço Ollama nem processos alheios. `keep_alive=0` pede descarga.
- Reprocessar transcrição/sugestões substitui resultados revisados dessa etapa.
  Projetos e exportações já concluídas persistem.
- Fila inicial é global e sequencial. Esta versão não foi medida com gravações
  de várias horas; este é um dos objetivos do teste guiado.

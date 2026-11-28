# Versão 0.7 — player, títulos e organização

Base: main `8547de290387d0598394f90c17c56fd097515ec5`. Atualização sem reinstalar
bibliotecas, regenerar transcrição ou sugestões. Dados e resultados antigos preservados.
Backup SQLite local em `data/backups/before-v07-*.sqlite3`.

## Player e revisão

Revisão e exportação usam PlayerControls: play/pause, ±5 s, régua relativa, mute,
volume de escuta, velocidade e tela cheia quando disponível. A revisão mantém o
layout salvo: ampliar o player não transforma Quadro completo em Preencher vertical.
No fim conserva o frame e indica Concluído; play reinicia pelo início. Trocar corte
recria a fonte e os controles, pausando recursos anteriores. Fechar retorna o foco.
Erros de mídia/play aparecem no player. As setas dos controles não trocam de corte.

O volume de escuta multiplica todos os ganhos do PreviewMixer, incluindo música e
adicionais. É estado do player, sem autosave/histórico ou efeito no MP4. Velocidade
é propagada às fontes sincronizadas. Escape e controles por teclado permanecem.

## Título independente e texto completo

Em Título, Conteúdo mantém texto/intervalo. Tipografia, Cores e fundo, Posição,
Animação e Presets reaproveitam CaptionAppearance. Fonte/faces reais, tamanho,
alinhamento, espaçamentos, contorno, opacidade, fundo arredondado/faixa, padding,
borda e raio são independentes das legendas. Presets próprios ficam separados dos
presets de legenda; aplicar estilo preserva texto e tempos do título.

O plano medido FreeType é compartilhado com canvas e ASS. O título tem um único
plano no intervalo inteiro, com até 12 linhas configuráveis. Autoajuste respeita o
mínimo explícito. Se não couber, há aviso e o render é bloqueado; palavras/linhas
não são apagadas ou paginadas silenciosamente. Aumente largura/limite de linhas ou
reduza tamanho/mínimo. Migração copia a aparência herdada uma vez para títulos
antigos; depois cada estilo é independente. Ambas as faces usadas no render são
resolvidas e copiadas para cache local, inclusive quando vêm de pastas diferentes.

## Animações

Entrada e saída: deslocar da esquerda/direita e revelar por máscara da esquerda/
direita. Distância em pixels vale para deslocamento; duração é limitada à metade
do intervalo. Texto e caixa se movem/revelam como unidade. O MP4 usa ASS com fases
sem sobreposição, move/clip/t; não depende de CSS nem de digitação simulada.
Fade/pop/subida existentes continuam disponíveis. Escolher um preset antigo limpa
os efeitos laterais; Sem animação limpa ambos. Destaque por palavra requer ausência
de animação; escolher efeito lateral desliga destaque, sem inventar alinhamento.
Plano versão 3 e motor de prévia versão 7 invalidam resultados anteriores.

## Tarefas, Configurações e Exportados

Central persistente no canto inferior direito, reconstruída por IDs de /jobs.
Até três cartões, expandir restante, recolher e dispensar sem cancelar. Mostra
projeto/cortes, ação real, etapa, fila/execução/validação/conclusão, tempo e progresso
somente quando medido; indeterminado usa spinner. Cancelamento tem confirmação
visual da solicitação; erros permitem detalhes/retomar. Terminal mostra duração
concluída, sem continuar contando. Não há toast novo por polling. Tarefas ativas
abrem a central; ao recarregar, resultados recentes ficam recolhidos.

Com dialog nativo aberto, a central e os avisos são portados para dentro dele;
z-index sozinho não é a estratégia. Não se abre uma segunda modalidade.

Configurações são globais, sem breadcrumb/ações do projeto: Visão geral,
Transcrição e GPU, Ollama e análise, Mídia e fontes, Armazenamento e Diagnóstico
avançado. Resumo distingue detecção, teste e falha; VRAM total/livre e validação
real são informações diferentes. Comandos/caminhos ficam em detalhes. Atualizar
é verificação rápida; benchmarks e downloads não começam automaticamente.

Exportados tem cards por arquivo/tentativa, posters exatos gerados sob demanda,
busca, projeto (inclusive todos), estado/formato, data decrescente e paginação de
12. Não monta um video por card: MP4 só é carregado no visualizador ampliado.
Menu oferece MP4, SRT, pasta e editor atual. O arquivo representa a revisão exportada;
quando há versão posterior disponível, aparece aviso. Histórico e falhas parciais
permanecem, com nova tentativa apenas dos itens que falharam.

## Validação e limites

UI no Chrome: revisão, play, ±5 s, fim mantido, mute, título Georgia diferente da
legenda, negrito/itálico reais, fundo arredondado/borda, quebras manuais, preset salvo,
reabertura e undo/redo. Exportação real com máscara de entrada e deslocamento de
saída, frames em 0,15 / 1,0 / 7,8 s inspecionados. MP4 reproduzido e baixado pela UI;
hash do download igual ao resultado: `069ebfaa9c4549bf6551e81fa7316507932d1fba3236bb39544ca09a09e64c52`.

Tarefas pela UI: fila, execução indeterminada, validação, conclusão, navegação,
diálogo aberto, falha de modelo ausente, retomar e cancelamento por teclado; recarga
reconstruiu o estado Cancelado. O primeiro clique de cancelamento no render curto
não interrompeu a tarefa antes de concluir; foi adicionada confirmação da solicitação
e estabilizada a área dos controles, e o novo teste confirmou cancelamento.

Configurações/Exportados e diálogo inspecionados em 1920×1080, 1366×768 e 900×768.
Medições DOM sem overflow horizontal; layout do player foi corrigido para reservar
altura aos controles. Zoom nativo a 125% não foi confirmado: atalhos do controle da
aba não mudaram seu DPR e o controle nativo foi interrompido por proteção de entrada
do usuário. Esta verificação continua manual; não foi substituída por zoom CSS.

O plano de linhas/fontes é compartilhado, mas rasterização/baseline do navegador
continua aproximada; a prévia fiel e o MP4 são referência. Não houve medição acústica
do volume de escuta; foi verificado o controle comum de ganhos e a separação do estado
de edição. Paginação com grande acervo não foi exercitada manualmente. Não houve
nova avaliação editorial nem download de modelos para este upgrade.

Validação técnica 0.7: build/typecheck; 13 testes Node; suíte completa de 111 testes
Python aprovada com diretório temporário curto e isolado fora do sandbox. Os três
casos de biblioteca que falharam no sandbox passaram nessa execução. Ruff (F) nos
arquivos alterados e diff conferidos. Nenhuma dependência nova foi instalada.

A comparação direta dos registros SQLite confirmou os outros nove projetos
inalterados. Somente as duas mídias sintéticas identificadas receberam edições/tarefas
desta validação; a leitura normal aplica defaults em memória aos projetos antigos.

Na inspeção final em 900×768, o limite inferior dos controles ficou em 723,95 px
e o diálogo em 744,95 px (janela 768 px), com todos os controles acessíveis. Trocar
entre dois cortes sintéticos deixou somente uma fonte reproduzindo; fechar resultou
em zero fontes ativas e retornou o foco ao botão da prévia. Velocidade 1,25× foi
confirmada no elemento de vídeo. Uma cópia sem proxy também exibiu erro de mídia;
o proxy sintético foi copiado para completar o teste, sem alterar o projeto original.

Render final após o cache de duas fontes: job `118d39306e3d4ad6a731e88c949f437e`,
8,100 s, H.264/AAC, 1080×1920; Georgia negrito/itálico com título completo em três
linhas. Frames de entrada/meio/saída inspecionados, reprodução readyState 4 e avanço
de tempo, download idêntico e decode integral. SHA-256 do MP4 e do download:
`f37cab729bc4655a4294047897a0ebb3012e3b6c7cfab1680a72e179added9d6`.
Áudio não silencioso: mean_volume -24,6 dB e max_volume -18,7 dB no teste sintético.

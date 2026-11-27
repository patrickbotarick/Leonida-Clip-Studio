# Leonida Clip Studio

Aplicativo local: **Importar → Analisar → Escolher cortes → Editar → Exportar**.
A versão 0.2 evolui o protótipo, preservando projetos, originais e exportações.
Interface PT-BR para gameplay e comentários do canal Código Leonida.

## Instalar e abrir

Windows 10/11 x64, Node.js 22.12+ ou 24, Python 3.12 ou uv e Git.

1. Execute **Configurar Leonida Clip Studio.bat**, inclusive para atualizar.
2. Execute **Abrir Leonida Clip Studio.bat**.
3. Abra [http://127.0.0.1:8765](http://127.0.0.1:8765).

A configuração instala as versões do requirements-lock.txt na .venv e usa npm ci
para o frontend. Com uv, obtém Python 3.12 local em .tools/python; sem uv, requer
py -3.12 instalado. Não modifica instalações globais. FFmpeg 7.1 vem do wheel
imageio-ffmpeg; FFprobe 9.1 portable é obtido com checksum verificado.

O serviço escuta somente em loopback. Mantenha a janela aberta. **Ctrl+C** nessa
janela encerra o aplicativo e seus processos próprios. Fechar somente a aba não
encerra o serviço. Outra abertura reutiliza a instância do mesmo projeto.
**Diagnosticar Leonida Clip Studio.bat** mostra dependências e caminhos.

## Importar por arquivo ou YouTube

Em **Novo vídeo**, escolha MP4/MKV/MOV ou cole um link individual do YouTube.
Importação local usa streaming e guarda uma cópia, sem modificar seu original.

Para YouTube:

1. Cole URL comum, youtu.be, Shorts ou live encerrada.
2. Escolha até 720p, até 1080p ou melhor disponível e **Consultar vídeo**.
3. Confira título, canal, duração, miniatura e estimativa de tamanho, quando existir.
4. Confirme o download. Acompanhe download, união e preparação da prévia.
5. Abra a configuração. Opcionalmente confirme continuar usando configurações
   de um projeto anterior; esse modo não autoriza novos downloads de modelos.

Playlist na URL é removida: importa apenas o vídeo escolhido. Não há playlists,
lives em andamento, login ou extração de cookies. Cancelamento afeta somente
processos próprios. Nova tentativa pode retomar .part conforme suporte do yt-dlp.
Completos são reutilizados após conferir tamanho, SHA-256 e FFprobe. Parciais
não são exibidos como mídia pronta. Não amplia artificialmente a resolução.

**O áudio disponível é o do vídeo publicado. Para usar faixas separadas, importe
a gravação original.**

yt-dlp 2026.11.23 e yt-dlp-ejs 0.8.0 estão fixados. Node é habilitado explicitamente
como runtime JavaScript; o extra yt-dlp[default] instala EJS localmente. Não há
componentes executáveis baixados durante a extração. Atualizações do extrator
exigem revisar requirements.txt, regenerar o lockfile no ambiente isolado,
consultar a documentação EJS e repetir consulta/download/cache/cancelamento.

## Analisar

Selecione o projeto e **Preparar e analisar**. Ouça a amostra antes de atribuir
funções às faixas: número não significa microfone, jogo ou Discord. Escolha
separadamente fala, auxiliares para energia e **uma única faixa de saída**.
Não há soma automática do mix global com faixas individuais.

Comece com um intervalo de 3–5 minutos. Tempos de configuração são segundos do
original. Transcreva em português com modelo multilíngue e automático/CPU/GPU
validada. Antes do primeiro download, o app explica tamanho e destino e pede
autorização. Modelos ficam em data/models; o app abre sem modelo instalado.
Há VAD, segmentos, palavras e caches de resultados concluídos.

Configure Gameplay/Comentário/Geral, mínimo/alvo/máximo (30/60/90 s), quantidade e
instrução. Gere sugestões por fala/pausas/energia ou habilite Ollama contextual.
A instrução livre só é interpretada no modo contextual. Prioridade organiza a
revisão, com critérios visíveis; não é probabilidade de viralização.

Ollama é opcional. Inicie-o separadamente e instale um modelo, por exemplo com
ollama pull llama3.2. Apenas HTTP em loopback é aceito. Configurações oferece
execução automática ou CPU. Automático não fixa num_gpu: 0. A fila é sequencial:
o processo Whisper termina antes da avaliação contextual. O backend valida IDs,
citações e intervalos; falhas mantêm candidatos básicos com método verdadeiro.

Reanalisar preserva cortes editados/revisados, legendas próprias e feedback.
A transcrição global pode ser substituída ao retranscrever, mas correções dos
cortes são independentes e permanecem. Não há preenchimento artificial da lista.

## Galeria, editor e templates

A galeria oferece paginação de oito cards, filtros, ordenação, seleção múltipla,
feedback, título, aprovação, descarte/restauração e exportação em lote. Miniaturas
são preparadas sob demanda e só um card reproduz por vez. Não renderiza vídeos
finais antecipadamente.

Em **Editar**, ajuste entrada/saída, cursor e composição. Tempos original e
relativo são distintos. Espaço reproduz; setas movem 0,25 s (Shift: 1 s);
Ctrl+Z/Ctrl+Shift+Z desfaz/refaz; Ctrl+S salva. Atalhos não interferem na digitação.
Autosave mostra o estado real; histórico é persistente e conflitos entre janelas
não sobrescrevem silenciosamente a versão salva. Propriedades são recolhíveis.

Templates:

- Quadro completo: ajustar ao vertical com fundo sólido configurável.
- Preencher vertical: recorte, posição e zoom.
- Webcam acima: webcam superior e gameplay abaixo.
- Webcam abaixo: gameplay superior e webcam inferior.
- Faixa de título: composição com texto individual e espaço para legendas.

Em **Enquadramento**, escolha Webcam/Gameplay e arraste no original para criar
uma região. Arraste a região para mover ou a alça para redimensionar; use os campos
numéricos para precisão. Escolha ajustar/preencher e divisão de altura. Nenhuma
posição de webcam é presumida. Coordenadas 0–1 funcionam em diferentes resoluções.
Somente a imagem é duplicada: áudio continua único.

Salve um template com nome e aplique a vários selecionados. O app pede confirmação
para substituir edições existentes de layout/estilo; textos e legendas individuais
permanecem. Ajuste a região antes de exportar templates de webcam.

## Legendas

Em **Legendas**, edite texto, quebras, início/fim, divida/una/remova blocos.
Clique no tempo para navegar. Há fonte, tamanho, cores, contorno, fundo, posição,
largura, linhas e margem configurável, com presets branco/ciano/amarelo.
Guias não representam uma área segura universal para redes sociais.

Destaque por palavra só usa alinhamento válido. Alterar texto, tempos ou estrutura
invalida os tempos daquele bloco. Não são inventados tempos para palavras novas.
Blocos longos são repartidos em eventos legíveis, sem descartar texto corrigido.

Canvas do navegador é **aproximado** para fontes/quebras/destaques. **Gerar prévia
fiel de 5 segundos** usa o mesmo FFmpeg/ASS da saída. Depois de editar, gere outra
prévia. SRT corrigido salvo pode ser baixado pelo editor.

## Exportação

Exporte pelo editor ou por seleção na galeria. A confirmação informa quando
aprovará cortes pendentes/descartados. Escolha vertical 1080×1920 com composição
revisada ou horizontal com quadro original, uma faixa de áudio ou sem áudio,
e incorporação de legendas/título ativado.

Cada corte gera MP4 H.264/AAC e SRT. Manifesto JSON inclui layout, recortes,
título, legendas, justificativas e faixa; CSV é para consulta, sem promessa de
importação no Premiere. ASS guarda os estilos. Há recodificação precisa e
validação de duração/resolução/faixa única. Sucessos do lote ficam disponíveis
mesmo se outro clipe falhar ou a tarefa for cancelada.

## GPU opcional

A instalação normal funciona em CPU. Para bibliotecas CUDA somente na .venv:

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\setup-gpu.ps1

O download opcional é de aproximadamente 1,2 GB, com versões em requirements-gpu.txt.
Não instala drivers nem altera PATH global. Execute o teste real em Configurações
com faixa de fala e tiny já instalado; só depois a GPU aparece validada.
O app mostra solicitado/usado, modelo, precisão e motivo de fallback, inclusive
para falhas durante a iteração. Cache não representa nova inferência.

No PC testado: i5-12400F, ~31,8 GiB RAM, RTX 3050 **6.144 MiB**. Em um único trecho
sintético de 20 s, tiny/beam 5/float32 em ambos mediu CPU 1,250 s e CUDA 1,110 s,
incluindo carregamento. Isso não prova ganho em vídeos longos ou modelos maiores.
Exportação usa libx264; NVENC não é anunciado.

## Verificação e limites

    .venv\Scripts\python.exe -m pytest -q
    cd frontend
    npm.cmd run build
    npm.cmd audit

Teste contextual real separado: .venv\Scripts\python.exe -m scripts.check_context --device auto.
Leia [o estado de desenvolvimento](docs/DEVELOPMENT_STATUS.md), [roadmap](docs/ROADMAP.md),
[teste guiado](docs/TESTE_INICIAL.md) e [referência UX](docs/UX_REFERENCE.md).

Qualidade editorial exige revisão humana. Não há detecção de jogadas, tracking
automático de webcam, publicação, editor multifaixa completo, serviços remotos ou
REA. Proxies/cópias/PCM/modelos usam disco. Inferência/render interrompidos são
reprocessados com caches completos, sem prometer retomada interna. Ollama externo
pode concluir uma requisição já recebida após cancelamento; o app não o encerra.

Fontes: [yt-dlp/EJS](https://github.com/yt-dlp/yt-dlp/wiki/EJS),
[Faster-whisper/CUDA](https://github.com/SYSTRAN/faster-whisper),
[FFmpeg](https://ffmpeg.org/ffmpeg-filters.html), [Ollama](https://docs.ollama.com/api/ps),
[FastAPI](https://fastapi.tiangolo.com/) e [Vite](https://vite.dev/guide/).

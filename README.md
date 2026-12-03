# Leonida Clip Studio

## Novidades 0.8 — edição, movimento e MCP

Interface com ações grandes, modos rápido/completo, entrada para corte pronto,
paleta por tarefas e painel de sugestões. Câmera com pontos temporais de foco,
zoom e retorno; montagem com divisão, remoção e ordem dos trechos; textos
independentes, frames reais e forma de onda na timeline. Mapa do episódio,
contexto da fala e pacote de publicação acompanhando a exportação.

Porta escolhida antes de iniciar, sem encerrar outras aplicações. MCP local
stdio compartilha os serviços de edição, prévia, histórico e exportação.
Veja [uso e limites da versão 0.8](docs/VERSION_08.md) e
[registro das etapas](docs/EVOLUTION_PLAN.md).

## Novidades 0.7 — player e títulos

Player compartilhado com ±5 s, volume de escuta da mistura inteira, velocidade e
fim mantido. Títulos têm aparência/presets independentes e texto completo, com plano
medido e avisos de limite. Entrada/saída lateral ou por máscara também funcionam no
MP4. Central de tarefas persistente, Configurações por categorias e Exportados em
galeria com posters sob demanda, filtros e visualizador ampliado.

Operação, evidências e limitações: [docs/VERSION_07.md](docs/VERSION_07.md).

## Novidades 0.6 — revisão e edição visual

Revisão e enquadramento ampliados, ferramentas ajustáveis, títulos independentes
por Ollama, plano medido de legendas, presets, formas nativas, sete PNGs demonstrativos
e Mostrar na pasta. Veja [uso, correções e limites da 0.6](docs/VERSION_06.md).


Aplicativo local: **Importar → Analisar → Escolher cortes → Editar → Exportar**.
A versão 0.4 evolui o protótipo, preservando projetos, originais e exportações.
Interface PT-BR para gameplay e comentários do canal Código Leonida.

## Novidades 0.5 — biblioteca e edição com elementos

**Meus projetos** reúne grade/lista, busca, filtros, paginação, ativos, arquivados e
lixeira. **Ações** permite renomear, editar observações/tags, concluir/reabrir revisão,
restaurar, baixar a fonte e consultar armazenamento. Exclusão permanente exige
confirmação pela lixeira; originais externos e arquivos compartilhados são protegidos.

No editor, selecione **Vídeo principal / áudio** para volume original 0–200%.
Em **Vídeo adicional**, reutilize vídeos/PNG/JPEG no cursor, com várias faixas,
arraste/trim, duplicação, visibilidade e áudio opt-in. **Legendas → Estilo** oferece
fade, pop e subida aplicados também no MP4 por ASS. Sete templates têm demonstrações
sintéticas leves, favoritos e prévia maior. Configurações reúne diagnóstico datado.

Migrações, armazenamento, fluxo completo e limites: [guia 0.5](docs/VERSION_05.md).
Preparação opcional isolada: `scripts/setup-gpu.ps1` e `scripts/setup-ollama.ps1`.
Inicie Ollama separado com **Iniciar Ollama Local.bat**; nenhum modelo é baixado ao
abrir o aplicativo. O modo básico continua funcionando em CPU sem Ollama.

## Novidades 0.4 — edição visual

O editor ocupa a janela: cabeçalho, ferramentas, canvas, propriedades e timeline
redimensionável. A página não precisa rolar; listas e propriedades rolam por dentro.
Use **Recolher propriedades** em janelas estreitas e arraste a divisória da timeline.

- Clique na régua ou arraste o cursor. O tempo principal começa em zero no clipe;
  o tempo do original aparece ao lado. **Ajustar no original** revela contexto antes/depois
  para ampliar o corte. Zoom e rolagem horizontal mantêm a escala de tempo.
- Apare o vídeo principal pelas bordas. Arraste música/vídeo adicional para mudar
  sua entrada no clipe; as bordas alteram trecho/duração e respeitam a fonte.
  Os losangos da música ajustam os fades. Não há waveform fictícia.
- Selecione legendas na timeline. Em **Texto**, edite somente o bloco selecionado,
  busque/substitua, divida, una ou remova. **Estilo** reúne aparência e fonte.
  Alterações de texto/tempo invalidam o alinhamento por palavra correspondente.
- No canvas, selecione e arraste título, legenda ou vídeo adicional; use a alça
  para redimensionar. A composição em preenchimento permite arrastar a imagem.
  A geometria é salva no documento usado pelo render. Guias são opcionais.
- Teclado: Enter seleciona blocos; ←/→ move/apara em 0,1 s, Shift em 1 s.
  Na régua, Home/End navegam para os limites; no canvas as setas movem a seleção.
  A divisória aceita ↑/↓. Campos de texto mantêm seus atalhos de digitação.

Propriedades precisas continuam disponíveis: ponto inicial no arquivo adicional,
entrada no clipe, duração, repetição, fades, enquadramento, regiões e fontes.
Volumes aparecem em porcentagem, com mute e restauração. Cada arraste é salvo
como um gesto, sem autosave por movimento. O cabeçalho mostra salvamento/falha;
**Tentar novamente** preserva o rascunho após falha de conexão.

Galeria com detalhes recolhíveis, ações secundárias em ⋯ e barra em lote somente
quando há seleção. As notificações são centralizadas (até três, deduplicadas):
confirmações breves, **Desfazer** descarte e **Ver resultado** da exportação.
Erros e tarefas continuam acessíveis no contexto. Resultados mostram título, data,
estado e metadados; IDs ficam nos detalhes. MP4, SRT e tentativas anteriores permanecem.

**Método e avaliação contextual** informa a causa de falha e permite reavaliar os
candidatos existentes sem transcrever novamente. Modelo configurado não significa
contexto executado. A identidade usa a imagem enviada e uma versão SVG simplificada
para favicon, cabeçalho e carregamento, inspecionada em 16/32 px.

Auditoria, evidências e limites: [docs/UX_AUDIT.md](docs/UX_AUDIT.md).

## Novidades 0.3 — exportação recuperada e edição básica

A falha `could not convert string to float: 'N/A'` foi reproduzida no corte
original de 255,33–314,86 s: o FFmpeg começou com `out_time_us=N/A`, e o parser
abortou o processo. Agora o progresso é lido incrementalmente; campos vazios,
incompletos ou não finitos não interrompem o render. Sem medição, o indicador é
indeterminado. A proteção verifica atividade/saída/crescimento por 15 minutos,
sem considerar a ausência de timestamp uma prova de travamento.

Em **Exportados**, cada tentativa distingue todos/alguns/nenhum vídeo concluído,
cancelamento e interrupção. Arquivos auxiliares não representam sucesso de vídeo.
Somente MP4 validado é promovido atomicamente e disponibilizado: tamanho, streams,
duração, resolução e decodificação completa de vídeo/áudio. Há **Reproduzir resultado**,
**Baixar MP4**, SRT, metadados e localização selecionável para copiar. A rota oferece
reprodução inline, download como anexo e requisições Range. Se o arquivo sumir,
informa que é necessário exportar novamente. Nova tentativa por falha inclui
somente os cortes que falharam, mantendo resultados anteriores.

Exportações 0.1 que guardavam somente nomes de arquivo oferecem **Validar MP4
existente**. A tarefa confere o manifesto e a mídia, registra metadados de entrega
e libera o download sem regravar os arquivos históricos.

No editor:

- **Áudio**: original de 0–200%, silenciar/restaurar; música local MP3/WAV/M4A,
  entrada na música, entrada relativa no clipe, duração, ganho, fades e repetição
  opcional (inicialmente desligada). Sem repetição, o restante fica sem música.
- **Vídeo adicional**: uma camada MP4/MKV/MOV/WebM, trecho de entrada, posição na
  linha do tempo, duração, posição/tamanho normalizados, ajustar/preencher ou
  canvas inteiro. Seu áudio começa desativado; pode ser habilitado com ganho próprio.
- **Legendas → Estilo e margens**: busca de fontes locais verificadas, amostra e
  importação TTF/OTF estática para o projeto; fonte ausente gera aviso. O navegador
  recebe o arquivo selecionado, e ASS usa a mesma família/arquivo disponível.
  Há fundo sólido ou semitransparente. Fontes do Windows não são distribuídas no Git.

Ordem das camadas: composição principal → vídeo adicional → legendas → título.
O original só tem uma contribuição de áudio, mesmo em layouts duplos. A mistura
não aumenta sinais automaticamente: `amix normalize=0` e limitador com margem
de pico; exportação mantém a duração do clipe. Ganhos/fades no navegador são
aproximados pelo Web Audio; a prévia fiel usa exatamente o pipeline FFmpeg final.

O render curto começa no **cursor atual**: posicione-o sobre música/camada para
conferir. Mudança de revisão/trecho sinaliza render desatualizado. As novas operações
entram no autosave, histórico persistente e manifesto. Edições 0.2 recebem padrões
compatíveis: original 100%, sem música e sem camada adicional. Importações são
cópias na área gerenciada, sem sobrescrever arquivos externos. Remover do corte
mantém o arquivo gerenciado para permitir desfazer.

Limites históricos da 0.3 (a coleção de adicionais evoluiu na 0.5): uma música e uma camada adicional por corte, mídia adicional
até 2 GiB e fonte até 30 MiB. Fontes variáveis/coleções e transições complexas não
são suportadas. Uma importação adicional mostra estado indeterminado enquanto
valida e prepara um proxy compatível; não inventa percentual. Não há separação
de voz/instrumentos nem biblioteca comercial.

Detalhes técnicos: [filtros FFmpeg](https://ffmpeg.org/ffmpeg-filters.html) e
[leitura de fontes fontTools](https://fonttools.readthedocs.io/en/latest/ttLib/ttFont.html).
fontTools 4.69.1 está fixado nos arquivos de dependências.

## Instalar e abrir

### Escolher a porta antes de iniciar

Ao abrir pelo `.bat`, o terminal pergunta a porta antes de iniciar o servidor.
Enter reutiliza a última porta escolhida (primeira abertura: 8765). Se estiver
ocupada, escolha outra, por exemplo 8766; nenhum outro processo é encerrado.
Também é possível iniciar com `Abrir Leonida Clip Studio.bat --port 8766`, ou
definir `LEONIDA_PORT`. Para execução sem navegador, use `--no-browser`.
O endereço exibido e a abertura do navegador usam a porta selecionada.
Uma instância já aberta deste projeto é reutilizada no endereço verificado;
para mudar sua porta, encerre essa instância com Ctrl+C e abra novamente.
No desenvolvimento Vite, defina `LEONIDA_PORT` para o proxy usar a mesma porta.

Para clonar ou baixar em outro computador, siga [INSTALACAO.md](INSTALACAO.md).
O guia lista os pré-requisitos, dependências fixadas, configuração e recursos opcionais.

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
revisada ou horizontal com quadro original. Escolha a faixa original e a incorporação
de legendas/título. A opção sem áudio original mantém música/camada conforme suas
edições. A saída final contém uma única faixa com a mistura, quando houver áudio.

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
automático de webcam, publicação direta nas redes, editor multifaixa completo, serviços remotos ou
REA. Proxies/cópias/PCM/modelos usam disco. Inferência/render interrompidos são
reprocessados com caches completos, sem prometer retomada interna. Ollama externo
pode concluir uma requisição já recebida após cancelamento; o app não o encerra.

Fontes: [yt-dlp/EJS](https://github.com/yt-dlp/yt-dlp/wiki/EJS),
[Faster-whisper/CUDA](https://github.com/SYSTRAN/faster-whisper),
[FFmpeg](https://ffmpeg.org/ffmpeg-filters.html), [Ollama](https://docs.ollama.com/api/ps),
[FastAPI](https://fastapi.tiangolo.com/) e [Vite](https://vite.dev/guide/).

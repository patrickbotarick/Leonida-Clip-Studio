# Leonida Clip Studio

Aplicativo local para transformar gravações longas em sugestões de vídeos curtos,
com transcrição em português, revisão humana e exportação. Protótipo 0.1 para
gameplay e comentários do canal Código Leonida.

Vídeos e transcrições permanecem neste computador. Ollama é opcional. Resultados
sem modelo contextual são identificados como seleção por sinais de fala/áudio.

## Instalação no Windows

Requisitos: Windows 10/11 x64, Node.js 22.12+ ou 24, Git e Python 3.12 ou `uv`.
Não é necessário administrador. O script não altera instalações globais.

1. Abra a pasta do projeto, incluindo se o caminho contiver espaços.
2. Execute **Configurar Leonida Clip Studio.bat**.
3. O script cria `.venv`, instala `requirements-lock.txt`, executa `npm ci`,
   compila a interface e verifica as ferramentas. Com `uv`, obtém Python 3.12
   local em `.tools/python` se necessário; sem `uv`, requer `py -3.12` instalado.
4. Se faltar FFprobe, baixa o pacote portable Gyan 9.1 em `.tools/ffmpeg`,
   verificando SHA-256 fixado. O processamento usa FFmpeg 7.1 incluído no
   `imageio-ffmpeg` fixado. A diferença é deliberada e foi testada.

A configuração requer Internet para pacotes e ferramentas. Nenhum modelo de
transcrição é baixado durante a instalação. Antes do primeiro uso, a interface
explica tamanho e destino e oferece autorização explícita para o download.

## Abrir e encerrar

Execute **Abrir Leonida Clip Studio.bat**. O navegador abre em
[http://127.0.0.1:8765](http://127.0.0.1:8765).

Mantenha a janela do aplicativo aberta. **Ctrl+C nessa janela** encerra o serviço
e seus workers. Fechar somente a aba do navegador mantém o serviço em execução.
Uma segunda abertura reutiliza a instância do mesmo projeto; uma porta ocupada
por outro processo gera uma mensagem, sem encerrar esse processo.

**Diagnosticar Leonida Clip Studio.bat** mostra caminhos, versões, espaço livre
e modelos Ollama disponíveis. A interface abre sem Ollama ou modelo Whisper.

## Importar e analisar

1. **Importar vídeo** aceita MP4, MKV e MOV, sujeitos aos codecs disponíveis.
   A transferência usa streaming e grava uma cópia; seu arquivo original permanece
   intacto. Aguarde inspeção e prévia. Os dados ficam em `data/projects/<id>`.
2. Confira duração, resolução, FPS e as faixas com metadados. Escolha a faixa
   de fala pelo conteúdo e ouça uma amostra de 20 s. Não deduza sua função pelo número.
3. Escolha separadamente a **única faixa da exportação**. Não há mix automático
   de áudio global, microfone, jogo ou Discord. Gere outra prévia para ouvir
   o áudio de saída escolhido. É possível exportar sem áudio.
4. Marque faixas auxiliares opcionais para medir energia, sem adicioná-las à saída.
5. Para começar, processe um intervalo representativo de 3–5 minutos. Os campos
   de início/fim usam segundos da gravação original; os tempos não são reiniciados.
6. Selecione modelo multilíngue `base` ou `small`, CPU int8 inicialmente. `tiny`
   é mais leve e menos preciso. Modelos maiores usam mais memória/disco. CUDA
   requer bibliotecas compatíveis; se indisponível, o worker tenta CPU.
7. Leia o aviso e autorize o download se o modelo ainda não estiver em `data/models`.
   Transcreva a faixa. Há VAD e tempos por segmento/palavra. Áudios e transcrições
   concluídos são reutilizados quando as configurações relevantes coincidem.
8. Escolha Gameplay, Comentário ou Geral, mínimo/alvo/máximo (padrão 30/60/90 s),
   quantidade máxima e instrução livre. A instrução é interpretada somente com
   avaliação contextual habilitada. Clique **Gerar sugestões reais**.

Os candidatos usam estrutura de fala, pausas e variação medida de áudio. O motor
nunca completa a lista com cortes aleatórios ou equidistantes. Pode retornar
menos cortes ou nenhum. Picos sonoros não significam uma jogada reconhecida.
Trechos sem fala podem gerar candidatos por energia, sem alegação semântica.

## Ollama opcional

Instale e inicie Ollama separadamente. No seu terminal, para obter um modelo leve
quando ainda não estiver instalado, use `ollama pull llama3.2`. Esse download é
opcional e não é executado pelo aplicativo.

Em **Configuração**, confira `http://127.0.0.1:11434` e detecte os modelos locais.
No estúdio, escolha um deles em **Avaliação contextual**. Somente HTTP em loopback
é aceito, sem provedores externos. Modelos de nuvem não são oferecidos.

O worker envia somente transcrição/contexto ao Ollama local, em lotes limitados.
O schema restringe IDs e citações reais; o backend valida limites, evidências
e notas antes de converter IDs em tempos. Avalia gancho, clareza independente,
desfecho, relevância e novidade. Usa CPU e `keep_alive=0` para limitar disputa
por VRAM. A transcrição ocorre em outro processo e termina antes da análise.

Se o provedor estiver indisponível ou sua resposta falhar, a seleção básica
continua disponível e aparece com seu método verdadeiro. Respostas inválidas
não viram cortes com timestamps inventados. Um modelo pode rejeitar todos os
candidatos ou não obedecer bem à intenção editorial; revise sempre.

## Revisar e exportar

- Selecione uma sugestão, reproduza somente o intervalo salvo, ajuste entrada/
  saída por números ou sliders e use a posição atual do player quando útil.
- Salve o título/limites. Aprove, descarte ou restaure. A prioridade serve para
  ordenar revisão; seus critérios são mostrados e não representam viralização.
- Em **Transcrição**, clique nos tempos para navegar; edite e saia do campo para
  salvar o texto das legendas. Também é possível baixar a transcrição SRT completa.
- Marque explicitamente os cortes aprovados que serão exportados.
- Escolha horizontal com composição original, vertical 1080×1920 com quadro
  completo e fundo, ou vertical com recorte horizontal ajustável. Confira a
  prévia para preservar HUD; não há identificação automática de webcam.
- SRT separado sempre acompanha o corte. Opcionalmente incorpore legendas
  brancas com fundo/contorno e margens para leitura; requer filtro libass/subtitles.
- Exporte e baixe em **Exportações**: MP4 H.264/AAC, SRT com tempos relativos,
  JSON com intervalos/justificativas e CSV para consulta. CSV não foi validado
  como importação direta no Premiere. Há recodificação para cortes precisos.

Projetos, configurações de áudio, legendas corrigidas, revisão e exportações
persistem em SQLite. Tarefas interrompidas aparecem no histórico com **Retomar /
reprocessar**, que reutiliza caches completos. Cancelar encerra os subprocessos
da tarefa, sem encerrar processos de outros projetos. O servidor Ollama externo
pode terminar uma inferência já recebida mesmo depois do cancelamento do cliente.

**Reprocessar transcrição substitui texto/legendas e limpa sugestões. Gerar
sugestões novamente substitui a lista e os estados de revisão anteriores.**
Exportações concluídas são mantidas.

## Testes e desenvolvimento

Com a configuração concluída, na raiz:

```powershell
& .\.venv\Scripts\python.exe -m pytest -q
& .\.venv\Scripts\python.exe -m scripts.diagnose
Push-Location frontend
npm.cmd run build
npm.cmd audit
Pop-Location
```

Testes de modelo são opcionais e separados dos testes determinísticos. Encerre
o aplicativo antes do teste completo, pois ele usa a área de dados local:

```powershell
# Gera somente fala sintética local, sem acessar gravações pessoais.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\speech-fixture.ps1
# Baixa tiny (~75 MB) em data/models se ausente; usa llama3.2 já instalado.
& .\.venv\Scripts\python.exe -m scripts.check_models
# Apenas o teste contextual real, sem download de modelo Ollama:
& .\.venv\Scripts\python.exe -m scripts.check_context
```

`scripts.fixture` cria mídia sintética de sincronismo com um clarão e duas
faixas de frequências diferentes. Isso testa edição e faixas, não qualidade
editorial. Relatórios e mídia ficam em `data`, fora do Git.

Para desenvolvimento da UI, `npm run dev` dentro de `frontend` usa Vite em
loopback e proxy para o serviço em 8765. A abertura normal usa o build estático.

## Limitações comprovadas

O teste com gameplay real ainda está pendente. Whisper `tiny`/CPU e Ollama
`llama3.2` foram executados; modelos Whisper maiores e CUDA não foram validados
neste computador. A qualidade contextual do modelo pequeno é limitada.

Não há detecção especializada de jogadas, cenas ou movimento, composição de
webcam, editor completo, XML/Premiere, publicação, login, serviços externos ou REA.
Preparar proxy integral e guardar áudio PCM/cópia do vídeo requer tempo e espaço;
esta versão não foi medida com gravações de várias horas. A prévia de composição
é aproximada; confira o MP4 exportado. Upload interrompido precisa ser refeito.

Leia [o estado e as evidências de validação](docs/DEVELOPMENT_STATUS.md),
[o roadmap](docs/ROADMAP.md) e [o teste guiado com seu vídeo](docs/TESTE_INICIAL.md).

## Documentações usadas para compatibilidade

[FastAPI](https://fastapi.tiangolo.com/tutorial/request-files/),
[Faster-whisper](https://github.com/SYSTRAN/faster-whisper),
[Ollama: saídas estruturadas](https://docs.ollama.com/capabilities/structured-outputs),
[Vite](https://vite.dev/guide/),
[FFmpeg: filtros](https://ffmpeg.org/ffmpeg-filters.html) e
[distribuições Windows indicadas pelo FFmpeg](https://ffmpeg.org/download.html).
Versões Python estão em `requirements-lock.txt`; npm em `frontend/package-lock.json`.

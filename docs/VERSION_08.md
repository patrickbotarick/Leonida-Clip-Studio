# Leonida Clip Studio 0.8

Implementação na branch `codex/leonida-evolution`, base 0.7.0 (`7f5c01b`).
Execução em ordem registrada em [EVOLUTION_PLAN.md](EVOLUTION_PLAN.md).

## Uso

1. Abra `Abrir Leonida Clip Studio.bat`. Escolha a porta no console antes do servidor
   iniciar. `--port 8766` fixa uma porta; `--no-browser` evita abrir a janela.
   A última escolha fica em `.runtime/launcher.json`. Uma porta ocupada gera opção
   de tentar outra; nenhum processo de outra aplicação é encerrado.
2. Escolha vídeo longo ou corte pronto. Corte pronto abre o vídeo inteiro para
   edição após preparar a mídia. Não depende de transcrição ou seleção por IA.
3. No modo rápido, escolha a faixa de fala depois de ouvir. Modelos não são
   baixados automaticamente. Transcrição existente é reutilizada. Contexto com
   Ollama usa um modelo já instalado, escolhido explicitamente.
4. No editor, “Seu corte” apresenta ações que abrem os controles correspondentes.
   A paleta agrupa legendas, câmera, cortes e mídia. As duas laterais podem recolher.
5. Defina regiões de webcam e gameplay no original. Em Movimento, crie destinos
   no cursor, ajuste zoom/pan e duração da chegada. Para voltar, adicione um ponto
   de retorno. Tipos diferentes de composição mudam por corte direto; movimentos
   numéricos dentro da mesma composição podem ser suaves ou lineares.
6. Divida com S ou pelo botão da timeline, selecione e remova um trecho com Delete.
   A montagem permite mudar a ordem sem criar outro corte. A régua mantém o relógio
   do original; a reprodução segue a montagem. Legendas/câmera/camadas seguem o
   conteúdo original. O tempo final aparece no player e no painel Montagem.
7. Textos independentes têm seus próprios tempos e aparência. Clique na faixa para
   selecionar; arraste bordas para ajustar duração. Frames e forma de onda são
   gerados sob demanda da mídia real. A forma de onda representa a faixa original,
   sem os volumes/efeitos da mistura final.
8. “Fechar a história” consulta fala antes/depois, permite ouvir o contexto e propõe
   alinhar os limites aos blocos transcritos. É uma opção mecânica; revise o sentido.
   A aplicação dos limites entra no histórico e não substitui legendas corrigidas.
9. “Publicação” salva título, gancho, descrição e hashtags independentemente do
   título do corte. A exportação inclui `corte-NN-publicacao.txt`, MP4, SRT, ASS,
   CSV e manifesto. Nada é publicado automaticamente em redes sociais.

## MCP local

Em Configurações, copie o bloco MCP e adicione à configuração do Codex conforme
a [documentação oficial](https://developers.openai.com/codex/mcp/). O comando é o
Python do projeto, argumentos `-m scripts.mcp_server` e diretório de trabalho desta
instalação. O Leonida precisa estar aberto pelo inicializador para descobrir a
porta em `.runtime/server.json`. Para testes com Uvicorn direto, acrescente
`--port 8766` ao comando MCP.

O servidor usa stdio e não abre uma porta MCP na rede. Verifica nome e raiz do
Leonida a cada chamada. Não expõe shell, caminhos livres ou URLs arbitrárias.
Ferramentas: projetos, transcrição paginada, documento do corte, salvar, undo/redo,
templates, contexto da história, propostas de novos cortes, prévia, tarefas e
exportação dos cortes aprovados. Leia o documento atual antes de salvar, preserve
campos e envie `edit.version`. Uma versão antiga retorna conflito, sem sobrescrever.

Propostas exigem `expected_updated` do projeto e evidências por IDs de fala reais
que cruzam o intervalo. Entram pendentes e não substituem cortes revisados. Exemplo:

```json
{"project_id":"ID","proposal":{"expected_updated":123.45,"candidates":[
 {"title":"Momento para revisar","start":10,"end":35,"segment_ids":[2,3],
  "rationale":"Apresentação do assunto e resposta nas falas indicadas."}
]}}
```

O MCP conecta o Codex às ferramentas; não instala um modelo no Leonida. Conteúdo
consultado pelo Codex entra no contexto desse serviço. Não há envio automático ao
abrir o programa. A assinatura e os limites continuam sendo os da sessão do Codex.
Não foi implementado um botão de inferência dentro do Leonida. A prova de conceito
do App Server oficial confirmou inicialização e leitura de estado autenticado
ChatGPT, sem expor tokens/email nem executar inferência. Uma integração interna
exigiria um fluxo próprio de tarefas, cancelamento e revisão.

## Render e limites

O canvas continua sendo aproximação de rasterização/temporização; use “Gerar prévia
fiel” para conferir o MP4. Pan/zoom têm projeção por frame e compartilham o documento
com o navegador. A prévia começa no cursor original, segue os trechos mantidos e
tem até cinco segundos da montagem final. Posicione o cursor num trecho mantido.

Montagem usa duas passagens locais: composição do intervalo necessário, seguida de
trim/concat com recodificação. Trechos muito distantes podem exigir um intervalo
intermediário grande e mais espaço/tempo. O SRT exportado usa o relógio final da
montagem. O ASS auxiliar mantém o relógio do intervalo intermediário de composição;
o MP4 já tem as camadas renderizadas. Não use esse ASS isolado como SRT final.

Não há tracking automático de rosto, detecção visual de jogadas, remoção automática
de pausas, transições entre clipes ou previsão de viralização. Propostas pelo Codex
dependem de revisão humana. Nenhum ganho editorial foi presumido apenas por trocar
configurações. O editor é voltado a cortes, com um vídeo principal e faixas de mídia
adicional. Trechos internos não se sobrepõem; podem ser removidos ou reordenados.

## Validação

Testes cobrem legado, seleção de porta/origem, entrada direta, câmera Python/TS,
pixels e áudio reais, montagem, textos, conflitos, undo/redo, protocolo MCP,
evidências editoriais e preservação de alterações concorrentes durante derivados.
Build inclui TypeScript. Resultados finais e QA com vídeo real estão no registro
de execução. Os testes usam dados isolados; o vídeo real foi copiado para QA.

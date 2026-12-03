# Evolução do Leonida — execução sequencial

Escopo aprovado em 03/12/2026. Base: 0.7.0, commit `7f5c01b`.
Branch: `codex/leonida-evolution`. Uma etapa só começa após concluir a anterior.

## Estado

- [x] 1. Preparação, backup e referência de validação.
- [x] 1A. Seleção de porta antes de iniciar (solicitação adicional).
- [x] 2. Interface, modos rápido/completo e entrada para corte pronto.
- [x] 3. Documento de edição e enquadramento temporal.
- [x] 4. Prévia e render dos movimentos consistentes.
- [x] 5. Timeline, montagem interna, textos e áudio ampliados.
- [x] 6. MCP local, operações compartilhadas e assistência opcional.
- [x] 7. Seleção editorial, mapa, refinamento e publicação.
- [x] 8. Validação integrada, acabamento e documentação.

## Critérios comuns

Originais e projetos preservados. Usar fixtures ou cópias identificadas nos testes.
Não baixar modelos, efetuar compras ou configurar serviços pagos automaticamente.
Validar persistência, reabertura, desfazer/refazer e render para cada recurso de edição.
Operações por MCP usam o mesmo serviço de edição da interface, com revisão e conflitos.
A opção de assistência iniciada dentro do Leonida depende de prova de conceito do
caminho oficial de autenticação; MCP local é a primeira entrega.

## Referência editorial

Vídeo existente: `Vdeo_Teste_Patriota.mp4`, 1424,172698 s. Sugestões atuais:
cinco, geradas por sinais, alvo 60 s (mínimo 30 / máximo 90). Avaliação futura
deve medir aproveitamento, tempo de revisão e momentos relevantes não encontrados;
diferença de configuração não é evidência de superioridade de modelo.

## Etapa 1

GitHub consultado: HEAD e origin/main em `7f5c01b`, árvore inicialmente limpa.
Backup SQLite consistente e manifesto dos 11 projetos em `.runtime/evolution-backup-*`;
código original arquivado em `.runtime/evolution-base-7f5c01b.zip`.
Não se alteram projetos pessoais para testes. Manifesto registra hash dos documentos,
tamanho/caminho das fontes, contagem de cortes e exportações.

Build inicial: aprovado. 13 testes Node e 111 testes Python aprovados.
A primeira rodada no sandbox teve 3 falhas ambientais (junction e caminhos longos).
A suíte completa passou em diretório curto e isolado fora do sandbox.

## Roteiro de aceite

Etapa 8: 139 testes Python passaram em temporário curto fora do sandbox, 13 testes
Node passaram e build/typecheck 0.8.0 aprovado. Após o acabamento final, 22 testes
de montagem/entrega/MCP/porta foram repetidos e passaram. `git diff --check` passou.
Ruff não está instalado no ambiente; não foi anunciado como executado.

UI Chrome em 1920x900, 1366x768 e 1024x768: paleta, sugestões, timeline, textos,
contexto reproduzido fora do corte, publicação, categoria Codex e MCP e reabertura
no primeiro trecho da montagem conferidos. Override de viewport restaurado.

Uma cópia de `Vdeo_Teste_Patriota.mp4` e seu documento foi criada somente em
`.runtime/qa-evolution`. Exportação via MCP: 5,000 s, 1080x1920, uma faixa de áudio,
decodificação integral, TXT de publicação, SRT, ASS, CSV e manifesto aprovados.
Montagem reordenou dois trechos, com câmera temporal e texto independente.
Uma primeira exportação revelou CSV incompatível com corte manual sem rationale;
corrigido com fallback, segunda exportação concluída. Arquivos de filtros temporários
agora são removidos ao finalizar a montagem.

Inicializador real testado em 8766 com dados de QA. MCP sem --port descobriu o
servidor em server.json e verificou sua identidade. O serviço da porta 8765 não foi
encerrado nem alterado. Onze documentos pessoais continuam byte a byte iguais ao
backup SQLite; tamanhos de todas as fontes locais permanecem iguais nessa validação.
Implementação concluída na branch de evolução; integração na main autorizada pelo
usuário após os testes de exportação descritos abaixo.

Teste posterior com live de aproximadamente 95 minutos: dez cortes editados e
exportados via MCP em MP4 vertical 1080x1920, com áudio, títulos e legendas.
Corrigida a proporção de pixel após empilhar enquadramentos de alturas arredondadas,
evitando falha de concatenação ao alternar composição. O teste de render com
divisão em 29% cobre esse caso. Mídias, projetos e arquivos de teste permanecem locais.

Etapa 7: mapa do episódio com estado dos cortes, contexto de fala antes/depois e
limites sugeridos pelos blocos da transcrição (explicitamente mecânicos). Aplicação
é revisável e usa o histórico do editor. Publicação tem campos independentes de
título/gancho/descrição/hashtags e TXT por corte. MCP adiciona propostas pendentes
com IDs de evidência validados e revisão do projeto; nunca substitui cortes. Modo
rápido permite contexto com Ollama já instalado. 9 testes editorial/MCP/workflow e
build aprovados. Não se afirma melhoria de qualidade semântica sem avaliação humana.

Etapa 6: servidor MCP stdio com 10 ferramentas e configuração copiável na interface.
Somente HTTP em loopback, identidade/raiz verificadas, mesmos endpoints de edição,
versão e histórico da UI; nenhum comando de shell ou caminho arbitrário. Testes
de protocolo, conflito/undo, identidade e exportação não aprovada passaram. Smoke
contra fixture real confirmou edição, 409, undo e job de prévia. App Server oficial
inicializou e account/read (sem refresh) confirmou sessão chatgpt; nenhum token ou
email foi exibido, nenhuma inferência foi iniciada. Assistência iniciada dentro do
Leonida fica como extensão experimental; conexão MCP pelo Codex é a entrega estável.
Referências: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports
e https://developers.openai.com/codex/app-server/ (consultadas em 03/12/2026).

Etapa 5: paleta agrupada, sugestões que abrem ferramentas reais, textos independentes,
divisão/remoção/ordenação de trechos, transporte e zoom na timeline. Frames e forma de
onda vêm da mídia real. UI validada em fixture isolada: divisão no cursor, salvar,
acesso guiado aos textos, camada no canvas e forma de onda. Jobs derivados continuam
exclusivos por projeto; edições durante processamento ficam locais e podem ser
reenviadas após concluir. No acabamento da etapa 8, frames/forma de onda passaram a
permitir salvar simultaneamente, com publicação atômica apenas dos derivados.
12 testes de montagem/movimento/workflow e build passaram;
render real confere ordem, duração, áudio, camadas e remapeamento de legendas.

Etapa 4: projeção por frame com tamanho fixo; pan/zoom e composição no render.
15 testes de câmera/título/entrega passaram, incluindo pixels intermediários,
zoom e troca de composição, áudio contínuo e decodificação integral. Prévia curta
usa tempo original e mantém alinhamento. UI em fixture isolada: foco à direita,
retorno e prévia fiel 1080x1920 de 2 s iniciada no cursor 6 s conferidos.

Etapa 3: documento com pontos temporais de câmera, destinos independentes das
regiões base, chegada suave/linear/direta e retorno à composição. Validação de
limites, IDs e tempos duplicados. Persistência, undo/redo e legado validados;
6 testes de movimento/workflow e build passaram. Render dos movimentos é etapa 4.

Etapa 2: ações grandes, barra fixa/recolhível, objetivo longo/pronto, modos
rápido/completo e etapas do projeto. Preparação rápida encadeia os jobs existentes,
sem download de modelo; transcrição existente é reutilizada. Corte direto é
idempotente e não roda inferência. 12 testes porta/workflow e build aprovados.
UI real em :8766, área de dados isolada: entrada de corte pronto, troca de modo
preservando objetivo e recolher/expandir navegação conferidos.

Seleção de porta: prompt no console, argumento --port, preferência local e socket
reservado até iniciar Uvicorn. Reabertura verifica identidade/raiz no health.
Origem da interface acompanha a porta. Nove testes de porta/origem e build aprovados.

1. Inicializar em porta livre; conflito com outra aplicação não encerra processos.
2. Importar fixture como vídeo longo e corte pronto, alternar modos sem perder estado.
3. Editar movimento centro → direita → centro, foco webcam e troca de composição.
4. Reabrir e conferir frames no início/meio/fim, áudio contínuo e prévia fiel.
5. Dividir/remover trecho interno e conferir remapeamento de legendas/camadas.
6. Consultar e editar fixture por MCP, conferir conflito e histórico, exportar.
7. Revisar candidatos/refinamento/publicação sem substituir textos manuais.
8. Regressões, build, UI em três tamanhos, render real e manifesto de preservação.

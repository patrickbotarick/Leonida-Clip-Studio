## Roteiro 0.7

Abra uma prévia: use ±5 s, mute, velocidade e fim do corte; troque corte e feche.
Em Título, escolha fonte diferente da legenda, estilo, quebras e animação lateral/
máscara. Salve, reabra e use undo/redo. Exporte e compare entrada/meio/saída do MP4.
Acompanhe a central ao navegar, recarregar e abrir diálogo; teste cancelamento e
retomada numa cópia sintética. Configurações contém categorias globais; Exportados
permite filtrar projetos/estado/formato, visualizar MP4 e abrir a revisão atual.
Confira 1920×1080, 1366×768, janela estreita e zoom nativo 125%. O último teste
continua manual, conforme limitações em VERSION_07.md.

# Primeiro teste com seu vídeo

## Fluxo 0.6 — validar em uma cópia descartável

1. Abra Prévia num card. Reproduza, navegue, mude velocidade, aprove/descarte,
   troque corte por setas e feche por Escape. Confira pausa/foco e retorno à galeria.
2. Abra editor e Enquadramento ampliado. Escolha frame, zoom e regiões. Cancele uma
   alteração; abra novamente e confirme outra. Desfaça/refaça e reabra o corte.
3. Expanda/recolha ferramentas, arraste divisor de propriedades, recolha painel e
   restaure organização. Confira timeline em 1920×1080, 1366×768 e janela estreita.
4. Gere títulos existentes sem analisar novamente; confira evidência, modelo e nome
   manual preservado. Sugestões sinalizadas exigem revisão. Simule modelo ausente.
5. Em Legendas/Estilo, teste Arial negrito/itálico, espaçamento, uma/duas linhas,
   largura, contorno e caixa arredondada com borda. Compare render fiel de 5 s.
   Uma palavra longa não deve ser partida; ajuste tamanho/largura se houver aviso.
6. Edite um texto e confira indicação de temporização aproximada. Aplique os seis
   presets e salve um próprio; palavras/tempos não podem mudar.
7. Crie retângulo branco entre webcam/gameplay e legenda escura sobre ele. Ajuste
   duração, duplique/oculte, ordene faixas, teste círculo/quadrado proporcionais.
   Salve, desfaça/refaça, reabra e confira MP4 final com áudio original e adicionais.
8. Confira sete PNGs demonstrativos nos templates e leia diferenças ilustrativas.
9. Em Exportações, abra player ampliado, baixe MP4/SRT, reproduza e use Mostrar na
   pasta. Não mova/remova arquivos do projeto durante a verificação.

Detalhes e limites: [VERSION_06.md](VERSION_06.md). Os roteiros anteriores seguem
abaixo para regressão da biblioteca, segurança e manutenção.


## Fluxo 0.5 — use projetos descartáveis na validação de manutenção

1. Importe uma mídia de teste. Em Meus projetos, alterne grade/lista, pesquise nome/tag,
   filtre organização/processamento/revisão e teste paginação com muitos projetos. Abra e volte:
   filtros/página/posição devem permanecer.
2. Em Ações, renomeie, edite observações/tags e reabra. Confira fonte, cortes e datas.
   Arquive e restaure. Conclua a revisão explicitamente e reabra; transcrição não a conclui.
3. Mova o descartável para a lixeira e use Desfazer. Mova novamente, reinicie o app e
   restaure. Verifique o estado anterior de organização e a data da remoção.
4. Somente com mídia descartável: abra exclusão permanente na lixeira, confira nome,
   dados, original e estimativa; digite o nome. Arquivos externos/compartilhados devem
   permanecer. Simule falha de arquivo em uso e tente novamente, sem anunciar sucesso parcial.
5. Com uma tarefa ativa no descartável, tente excluir/limpar: deve bloquear e orientar
   cancelar/aguardar. Não use projetos pessoais para testar exclusão.
6. Baixe o vídeo original e compare bytes/hash, tamanho, resolução e reprodução. Não
   deve haver reconversão ou novo download. Remova a fonte somente de um projeto de teste:
   confira ausência. Em YouTube, a recuperação precisa de confirmação e compatibilidade.
7. Limpe prévias/cache e confira que originais, assets, transcrições, edições e exportações
   continuam. Regenere a prévia de saída em Preparar e analisar.
8. No editor, selecione Vídeo principal / áudio. Ajuste volume para 45%, mute/restaure,
   salve, desfaça/refaça e reabra. Compare navegador, prévia fiel e exportação.
9. Importe dois vídeos e uma imagem PNG transparente em Vídeo adicional. Reutilize um
   asset no cursor sem nova cópia. Coloque dois vídeos em sequência na mesma faixa e a
   imagem em outra faixa simultânea. Arraste/apare, mude faixa, duplique/remova, reordene
   e oculte faixas. Verifique rejeição de sobreposição e áudio de vídeo desligado inicialmente.
10. Ajuste a entrada principal; confira âncoras no original, descarte explícito das partes
    anteriores e undo. Navegue antes/depois do corte no contexto, inclusive tempo zero.
11. Em Legendas → Estilo, teste fade/pop/subida e Sem animação com palavras válidas.
    Corrija o texto e confira invalidação. Verifique o efeito nos pixels do MP4; SRT só texto.
12. Veja as sete demonstrações dos templates, favorito e prévia maior. Aplique no corte
    ou lote e confirme que áudio, memes, textos e tempos individuais continuam. Selecione
    manualmente regiões webcam/gameplay na fonte real.
13. Exporte composição integrada, baixe o MP4 e reproduza. Confira duração, 1080×1920,
    faixa única, sincronismo, transparência, camadas, música e original sem duplicação.
14. Confira Configurações: verificação rápida, datas/estados, relatório e instruções.
    Testes CPU/GPU são opcionais, com fala/modelo já instalado; fallback não valida GPU.
15. Inspecione 1920×1080, 1366×768, janela estreita com lateral aberta/recolhida e zoom
    125%. Menus e ações não podem vazar; timeline usa sua rolagem interna.

Detalhes de migração/limites: [VERSION_05.md](VERSION_05.md). Evidências e distinção
entre interface, API, render real e mocks: [UX_AUDIT.md](UX_AUDIT.md).


## Fluxo 0.4: timeline e recuperação

1. Abra um projeto existente, filtre a galeria e entre em Editar. Confira título,
   legendas, música, fonte e camada já salvos. Volte e confira filtro/página/posição.
2. Em 1920×1080, 1366×768 e janela estreita, confirme cabeçalho e timeline acessíveis.
   Recolha propriedades; redimensione a timeline pela divisória (também ↑/↓).
3. Clique na régua, arraste o cursor, amplie o zoom e role horizontalmente. Apare
   uma borda do vídeo em **Ajustar no original**. Confira clipe relativo e original.
4. Arraste música/camada, apare bordas e ajuste os fades pelos losangos. Veja nos
   detalhes o início na fonte e no clipe. Tente ultrapassar limites da fonte.
5. Após Salvo, mova um bloco com um único arraste e use Desfazer uma vez: deve
   restaurar todo o gesto. Refaça. Durante o arraste não deve haver autosave por ponto.
6. Selecione legenda; digite espaços e setas no texto sem iniciar reprodução.
   Teste bordas, buscar/substituir, dividir, unir e remover. Confira SRT e invalidação
   do destaque por palavra. Em Estilo, ajuste a fonte e a geometria no canvas.
7. Descarte um corte no menu ⋯ e use Desfazer na snackbar. O corte deve voltar com
   as revisões preservadas. Autosave comum não deve gerar uma sequência de toasts.
8. Em ambiente de teste, interrompa somente o servidor local sem tarefas ativas,
   edite um valor e confira Falha ao salvar. Reinicie, use Tentar novamente e confirme
   Salvo sem perda do valor. Não recarregue a aba durante a falha.
9. Exporte, aguarde o progresso e use Ver resultado. Reproduza, baixe o MP4 e confira
   duração/resolução/áudio. Falhas parciais devem manter os resultados bons e oferecer
   nova tentativa somente dos erros. Não apague exportações anteriores.
10. Abra o diagnóstico contextual e reavalie candidatos existentes. Serviço ausente,
    modelo ausente, timeout, JSON inválido e rejeição de evidências são estados distintos.
    Esse comando não deve criar uma tarefa de transcrição.

Registro efetivamente executado nesta entrega e limites: [UX_AUDIT.md](UX_AUDIT.md).
Os passos acima são também o roteiro de regressão para seus próximos vídeos.


## Fluxo 0.3: MP4, áudio, camada e fontes

1. Reabra o corte que falhou e exporte novamente. Em Exportados, espere **Pronto
   para baixar**. SRT/CSV/JSON sozinhos não contam: deve existir resultado MP4
   validado com tamanho, duração, resolução e botão de reprodução.
2. Clique **Baixar MP4** e reproduza o arquivo baixado. Confira imagem/áudio do
   trecho inteiro e o caminho selecionável. Mantenha as tentativas antigas para
   comparação; em falha parcial, tente novamente somente os cortes com erro.
3. No editor, abra **Áudio**. Compare volume 100%, zero, silenciar e restaurar.
   Importe uma música local; configure entrada no arquivo, entrada relativa no
   clipe, duração, ganho baixo e fades. Sem repetir, confira o silêncio musical
   após seu fim; com repetir, confira que o vídeo não ganha duração.
4. Abra **Vídeo adicional**, importe um vídeo identificável e selecione seu
   trecho. Posicione a entrada alguns segundos depois do começo do clipe e
   limite a duração. Ajuste tamanho/posição ou canvas inteiro. Fora do intervalo
   deve reaparecer a composição principal. Seu áudio começa desligado.
5. Confira que título/legendas aparecem sobre a camada. Em Legendas → Estilo e
   margens, pesquise uma fonte, veja a amostra e importe TTF/OTF estática própria.
   Se ausente, escolha outra ou importe novamente. Teste fundos sólido e translúcido.
6. Posicione o cursor em um trecho com música/camada e gere a prévia fiel. Ela
   deve começar nesse cursor, durar até cinco segundos e incluir a mistura.
   Edite um ganho e confira o aviso de prévia antiga; gere outra após salvar.
7. Use desfazer/refazer, volte à galeria e reabra. Recarregue a página e confira
   todos os parâmetros. Correções de texto devem continuar específicas do corte;
   alinhamento de palavras alteradas permanece invalidado.
8. Exporte a composição completa e repita o download. Confira fim do vídeo,
   faixa única, música/fades, intervalo da camada e fonte. Avalie separadamente
   importação do YouTube para o projeto e download do MP4 final do aplicativo.

Os dados sintéticos de validação ficam locais e identificados; não são prova
de seleção editorial. Não apague mídia original nem resultados para executar o teste.

## Fluxo 0.2: link, galeria e montagem vertical

1. Abra pelo .bat. Em Novo vídeo, cole um link individual e consulte título,
   canal/duração/qualidade/tamanho. Confirme o download. Para faixas separadas,
   use o arquivo original: o YouTube oferece somente o áudio publicado.
2. Abra Preparar e analisar. Ouça a faixa, configure primeiro 3–5 minutos,
   transcreva e gere sugestões. Não use o vídeo público curto de engenharia
   como prova de seleção editorial de gameplay.
3. Na galeria, ordene, filtre, selecione e marque Aproveitável / Precisa de ajuste /
   Sem interesse. Registre observação. Confira que somente uma prévia toca por vez.
4. Abra Editar. Confira tempos original/relativo. Ajuste alças/campos e reproduza
   somente o corte. Teste atalhos fora dos campos de texto e o estado do autosave.
5. Escolha Webcam acima/abaixo. Em Enquadramento, selecione manualmente a webcam
   e o gameplay no original, ajustando regiões, alças, proporção e divisão.
   Não presuma a posição. Confira HUD. O áudio deve permanecer único.
6. Em Legendas, corrija um bloco, quebre linhas, ajuste tempos, divida e una.
   Confira a invalidação do destaque por palavra no bloco alterado. Teste
   fonte/tamanho/cor/contorno/fundo, posição/largura/linhas e margens.
7. Salve template com nome. Volte à galeria, selecione dois cortes e aplique-o.
   Confirme a substituição quando houver edição; textos e legendas individuais
   devem permanecer. Volte ao editor e teste desfazer/refazer.
8. Gere o render fiel curto. O navegador é aproximado para fontes/destaque;
   confira o render antes de exportar. Se editar depois, gere-o novamente.
9. Exporte horizontal e vertical, com SRT e MP4 legendado. Confira início/fim,
   imagem, áudio único, legibilidade, sincronismo e manifesto. Se um lote falhar,
   verifique que os clipes concluídos continuam disponíveis em Exportados.
10. Feche com Ctrl+C e reabra. Confira regiões, legendas, revisão e histórico.
    Reanalise e confirme que cortes editados/revisados continuam preservados.
11. Em Configurações, confira VRAM/driver e relatório de teste real. Se desejar,
    execute o mesmo trecho/modelo em CPU/GPU. Detecção não é prova de inferência;
    registre solicitado/usado/precisão/fallback e não misture modelos na comparação.

Registre também tempo de download, tempo de montagem/revisão, layouts aprovados,
problemas de reenquadramento e qualidade das legendas. Não invente métricas.
O protocolo abaixo continua útil para avaliação editorial dos candidatos.

O objetivo é verificar a utilidade editorial para o canal Código Leonida.
Os testes sintéticos do repositório não respondem a essa pergunta.

1. Abra `Abrir Leonida Clip Studio.bat`. Acesse `http://127.0.0.1:8765`.
2. Importe um MP4, MKV ou MOV. Aguarde a inspeção e a prévia. O original
   é copiado para a área de trabalho; a importação não modifica seu arquivo.
3. Confira duração, resolução e todas as faixas. Selecione uma faixa no campo
   **Fala para transcrição** e ouça sua amostra de 20 segundos. Repita até
   identificar o microfone ou mix adequado pelo conteúdo, sem deduzir pelo número.
4. Escolha **uma única faixa** para a saída. Para conferir o áudio do player,
   use **Gerar prévia com áudio de saída**. Escolha auxiliares separadamente,
   somente se quiser usar sua energia como sinal para os candidatos.
5. Escolha primeiro um intervalo representativo de 3 a 5 minutos nos campos
   **Processar a partir de / Até**, em segundos da gravação original. Inclua
   conversa, ação e espera. Anote início e fim abaixo.
6. Comece com `base` ou `small`, CPU int8. Leia o aviso de tamanho/destino
   e autorize o download quando necessário. O `tiny` já utilizado na validação
   técnica é mais leve, mas pode errar palavras e pontuação.
7. Transcreva. Confira palavras, nomes próprios e tempos. Em **Transcrição**,
   clique nos tempos para navegar e corrija as legendas; o texto salva ao sair
   do campo. Exporte a transcrição SRT se desejar.
8. Use inicialmente Gameplay, mínimo 30 s, alvo 60 s, máximo 90 s, até 5 cortes.
   Escreva suas prioridades. Para interpretação da instrução, escolha um modelo
   Ollama instalado, como `llama3.2:latest`; sem modelo, a seleção usa fala/áudio.
9. Gere sugestões. Registre os tempos de processamento com um relógio.
   Leia o método, a justificativa e os critérios da prioridade. Reproduza cada
   intervalo. Ajuste entrada/saída, salve, aprove ou descarte. Restaure se necessário.
10. Selecione explicitamente um corte aprovado. Exporte horizontal com SRT.
    Reproduza MP4 e confira se imagem, voz e legenda estão sincronizadas e
    se a faixa correta foi usada. Baixe também JSON e CSV.
11. Exporte o mesmo corte em vertical **quadro completo com fundo**.
    Depois confira o recorte ajustável na prévia, mova a posição horizontal
    para preservar HUD/elementos relevantes e exporte se for adequado.
    A prévia de composição aproxima o enquadramento; confira sempre o MP4 final.
12. Encerre com Ctrl+C na janela do aplicativo e abra novamente. Confira projeto,
    faixas salvas, texto corrigido, intervalos, estados e exportações anteriores.

Reprocessar transcrição substitui a transcrição global. Correções próprias dos
cortes permanecem. Gerar sugestões novamente preserva cortes editados/revisados;
pendentes sem edição podem ser substituídos. Exportações concluídas permanecem.

## Registro editorial — preencher com observações reais

| Campo | Resultado |
|---|---|
| Vídeo / duração / resolução | Pendente |
| Intervalo usado no teste | Pendente |
| Faixa de fala / saída / auxiliares e suas funções verificadas | Pendente |
| Modelo Whisper e dispositivo | Pendente |
| Modelo Ollama ou seleção básica | Pendente |
| Tempo de importação e prévia | Pendente |
| Tempo de transcrição | Pendente |
| Tempo de geração / avaliação contextual | Pendente |
| Tempo gasto revisando | Pendente |
| Sugestões geradas | Pendente |
| Cortes aproveitados e motivo | Pendente |
| Cortes rejeitados e motivo | Pendente |
| Bons momentos não detectados e tempos originais | Pendente |
| Qualidade de contexto, gancho e desfecho | Pendente |
| Sincronismo horizontal / vertical | Pendente |
| Elementos perdidos no recorte vertical | Pendente |

Não há meta de aproveitamento ou ganho de tempo comprovada nesta versão.

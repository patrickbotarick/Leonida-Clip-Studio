# Primeiro teste com seu vídeo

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

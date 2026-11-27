# Primeiro teste com seu vídeo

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

Reprocessar transcrição substitui a transcrição atual e limpa sugestões.
Gerar sugestões novamente substitui a lista atual e seus estados de revisão.
As exportações já concluídas permanecem disponíveis.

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

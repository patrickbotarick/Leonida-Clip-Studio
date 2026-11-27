# Roadmap — Leonida Clip Studio

## Evolução 0.2 — geração, revisão e montagem vertical

- [x] A. Importação YouTube: consulta, confirmação, qualidade, cache íntegro, tarefas e cancelamento.
- [x] B. Galeria de cortes: prévias leves, filtros, ordenação, seleção, feedback e lotes.
- [x] C. Editor vertical e templates: regiões normalizadas, composição compartilhada, histórico e autosave.
- [x] D. Legendas por corte: blocos, estilo, destaque válido por palavra, SRT/ASS e render de conferência.
- [x] E. Diagnóstico e aceleração: inferência real, dispositivo solicitado/usado e fallback explícito.
- [x] F. Validação integrada, compatibilidade com projetos antigos, documentação e publicação.

Dados existentes foram mantidos. Reconhecimento visual especializado continua fora desta etapa.

Evidências: consulta/download/cache YouTube reais; tiny/float32 em CPU e CUDA
no mesmo trecho (1,250 s / 1,110 s); llama3.2 automático com resposta validada;
renderizações reais e inspeção da interface. Medições são técnicas, não qualidade editorial.

Versão integrada publicada em `eb88c4b3f4d48aceef9c840e8aa39f59f543102c`.
Push normal e SHA remoto confirmados; dados, mídias, modelos e caches permanecem locais.

## Histórico — etapas e aceite 0.1

- [x] Inspecionar pasta, Git, remoto e hardware sem repetir a limpeza.
- [x] Ambiente isolado, versões fixadas e diagnóstico reproduzível.
- [x] Importação em streaming, inspeção de faixas e prévia reproduzível.
- [x] Persistência SQLite, fila sequencial em processo separado, cancelamento e recuperação.
- [x] Transcrição PT-BR real com palavras, VAD, cache e intervalo de teste.
- [x] Candidatos por fala/energia, deduplicação e contextualização opcional validada.
- [x] Revisão, ajustes, edição de legendas e aprovação explícita.
- [x] MP4 horizontal/vertical, SRT, JSON e CSV com áudio escolhido.
- [x] Testes de edição, integração sintética, build e inspeção visual.
- [x] Revisão final e configuração reproduzível pelo script Windows entregue.
- [x] Publicação sem force push e confirmação de HEAD/origin/main.

Implementação publicada em `c1cf45649f6114458c501bc08a75b429dab916c0`.
O desenvolvimento editorial continua nas pendências abaixo; a validação técnica
não substitui o teste com vídeo real.

## Pendências editoriais

Um projeto local de gameplay do usuário foi preservado. A avaliação editorial
sistemática ainda está pendente; a mídia sintética verifica engenharia.
Composição manual de webcam está implementada na versão 0.2. Detectores visuais
especializados ficam para versões futuras. Nenhuma detecção de jogadas é prometida.

## Próximos critérios de aceite editorial

- [ ] Executar `TESTE_INICIAL.md` com um vídeo representativo do usuário.
- [ ] Medir transcrição, análise e tempo de revisão sem inventar resultados.
- [ ] Registrar aproveitamento, rejeições e bons momentos não detectados.
- [ ] Avaliar modelos Whisper maiores; CUDA com tiny já teve inferência validada.
- [ ] Medir armazenamento e processamento com gravação de várias horas.

Os testes técnicos concluídos, hardware identificado e limitações estão em
`DEVELOPMENT_STATUS.md`. Não confundir este aceite editorial com os checks
de engenharia já executados.

# Roadmap — Leonida Clip Studio

## Etapas e aceite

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

Vídeo real do usuário não fornecido. A mídia sintética verifica engenharia,
não qualidade editorial. Composição manual de webcam e sinais visuais ficam
para versões futuras. Nenhuma detecção de jogadas é prometida.

## Próximos critérios de aceite editorial

- [ ] Executar `TESTE_INICIAL.md` com um vídeo representativo do usuário.
- [ ] Medir transcrição, análise e tempo de revisão sem inventar resultados.
- [ ] Registrar aproveitamento, rejeições e bons momentos não detectados.
- [ ] Avaliar modelo Whisper maior e CUDA somente se necessário.
- [ ] Medir armazenamento e processamento com gravação de várias horas.

Os testes técnicos concluídos, hardware identificado e limitações estão em
`DEVELOPMENT_STATUS.md`. Não confundir este aceite editorial com os checks
de engenharia já executados.

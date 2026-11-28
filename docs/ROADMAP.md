# Entrega 0.7 — UI/UX e texto

- [x] Player compartilhado, monitoração da mistura e diálogo reorganizado.
- [x] Estilo/plano/presets de título independentes, sem paginação temporal.
- [x] Entrada/saída lateral e por máscara no canvas e ASS.
- [x] Central de tarefas por ID e apresentação em diálogos nativos.
- [x] Configurações globais por categorias e Exportados em galeria.
- [x] Build, regressões e render/download reais.
- [ ] Conferir zoom nativo a 125% manualmente; automação não confirmou alteração.

Evidências e limites em [VERSION_07.md](VERSION_07.md).

# Concluído 0.7 — personalização do título

- [x] Ampliar a personalização do título exibido no vídeo para oferecer os recursos
  das legendas: fonte, negrito/itálico, cores, contorno, fundo, opacidade, borda e
  animação. Corrigir também largura, tamanho e quebra de linhas, mantendo coerência
  entre prévia e render final. Implementado na 0.7; plano completo independente e avisos de limite.

# Entrega 0.6 — revisão e legendas

- [x] A. Reproduzir o corte em cópia; medir fonte e compartilhar páginas/tempos.
- [x] B. Diálogos de revisão/exportação e enquadramento ampliado com rascunho.
- [x] C. Ferramentas compactas/expandidas e propriedades redimensionáveis.
- [x] D. Titulação independente por Ollama, metadados e proteção de títulos manuais.
- [x] E. Tipografia, fundos vetoriais e presets independentes de legenda.
- [x] F. Formas nativas na coleção/timeline/canvas/render.
- [x] G. Sete imagens aprovadas incorporadas como prévias estáticas.
- [x] H. Mostrar MP4 no Explorer com resolução segura pelo backend.
- [x] I. Render, testes, UI, documentação e push normal.

Base main ab80c55; nenhum AGENTS.md encontrado. Corte relatado localizado na área
de dados, já renomeado; edição real preservada e comparada ao backup. Backup SQLite local em .runtime.

Evidências e limites: [UX_AUDIT.md](UX_AUDIT.md) e [VERSION_06.md](VERSION_06.md).

# Entrega 0.5 — plano integrado

- [x] A. Tempos finitos, cursor e responsividade; preservar conteúdo no trim.
- [x] B. Biblioteca única: busca, grade/lista, estados, informações, arquivo e lixeira segura.
- [x] C. Áudio principal acessível e download da fonte gerenciada.
- [x] D. Coleção de elementos/terceiras faixas, assets e render integrado.
- [x] E. Animações ASS e templates demonstrados, preservando edições.
- [x] F. Diagnóstico organizado, CUDA e Ollama reais e sequenciais.
- [x] G. Migrações, segurança, regressões, render, UI e publicação normal.

Validação: suíte Python/Node, render real, downloads e UI; restrições do seletor
automatizado e do zoom nativo documentadas em UX_AUDIT.md. GPU e Ollama CPU
validados; Ollama automático excedeu o tempo.

O complemento de administração autoriza exclusão permanente somente pela lixeira.
Validação de exclusão usa exclusivamente projetos sintéticos descartáveis.

# Roadmap — Leonida Clip Studio

## Evolução 0.4 — UI/UX

- [x] Editor na altura da janela; propriedades recolhíveis e timeline ajustável.
- [x] Régua, cursor, trim, zoom, contexto no original e trilhas selecionáveis.
- [x] Manipulação de música, fades, camada adicional e legendas; teclado e precisão numérica.
- [x] Canvas com seleção, movimento, resize e geometria persistida.
- [x] Legendas em Texto/Estilo; galeria compacta e ações em lote condicionais.
- [x] Notificações centralizadas; desfazer descarte, recuperar salvamento e abrir resultado.
- [x] Exportados por título/data; identidade e favicon simplificado.
- [x] Diagnóstico contextual específico e nova avaliação sem retranscrição.
- [x] Build, testes e fluxos de UI com render/download reais. Evidências em UX_AUDIT.md.

Continuam pendentes os critérios de qualidade editorial abaixo. A atualização visual
não certifica reconhecimento de jogadas ou qualidade das sugestões do modelo.


## Evolução 0.3 — recuperação da exportação e edição básica

- [x] Reproduzir o erro real no corte de 255 s, preservando tentativas anteriores e backup SQLite.
- [x] Parser incremental tolerante a N/A; metadados finitos, alternativas de duração e proteção por atividade.
- [x] Validar e promover MP4 atomicamente; estados total/parcial/falha/cancelamento; nova tentativa dos cortes com falha.
- [x] Reprodução e download pela interface; conferir hash e decodificação do arquivo baixado.
- [x] Volume original, música com tempos/ganho/fades/repetição e mistura sem duplicação.
- [x] Uma camada adicional com trecho, geometria, encaixe e áudio opcional, sob legendas/título.
- [x] Fontes locais/TTF/OTF verificadas, busca/amostra, aviso de ausência e fundos de legenda.
- [x] Migração por padrões, autosave/histórico/manifesto e render fiel a partir do cursor.
- [x] YouTube real: consulta/download/união/cache e exportação do material importado.
- [x] Concluir revisão final da interface, documentação e publicação 0.3.

Implementação 0.3 publicada em `b769f4ffeb07cd6928e179c4ad33c319f169bf9c`.
Push normal e SHA remoto confirmados; mídias, fontes e dados locais ficaram fora do Git.

Os registros 0.2 abaixo são históricos. Avaliação editorial continua pendente.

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

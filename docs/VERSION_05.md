# Leonida Clip Studio 0.5 — projetos, elementos e diagnóstico

## Navegação e administração

Meus projetos é a biblioteca principal, com grade/lista, busca em nome/observações/tags,
ordenação, filtros independentes de processamento e revisão, e páginas de 12 itens.
A lateral mostra no máximo cinco ativos recentes. Ao abrir um projeto, a galeria,
análise e exportações são exclusivas dele. O retorno preserva filtros/página e
posição da biblioteca na sessão do navegador.

O menu Ações está nos cards/lista e no cabeçalho do projeto. Permite nome,
observações e tags, arquivar/restaurar, marcar revisão concluída/reabrir e lixeira.
Nomes podem se repetir; IDs e caminhos gerenciados permanecem estáveis.
Transcrição concluída nunca conclui a revisão editorial.

Organização: ativo/arquivado/lixeira. Processamento: pendente de preparo,
importando/pronto/processando/interrompido/falha. Revisão: pendente/em revisão/concluída.
O processamento é derivado das tarefas reais; edição/revisão manual inicia em revisão.
Datas desconhecidas são exibidas como não registradas. Novas importações preservam
nome original, origem e metadados separados do nome editável.

Mover para a lixeira preserva arquivos e oferece Desfazer. Restaurar da lixeira
retorna à organização anterior (inclusive arquivado). Não existe expiração automática.
Somente na lixeira há exclusão permanente: informa dados/estimativa e exige digitar
o nome do projeto. Tarefas ativas e uploads bloqueiam manutenção; cancele e aguarde
seu encerramento. Falha parcial mantém registro e permite nova tentativa.

A exclusão percorre somente a pasta gerenciada daquele ID. Não segue symlinks ou
junctions. Referências de outros projetos e hardlinks são preservados e não contam
como espaço exclusivo. Nunca remove a fonte externa do usuário, modelos globais
ou arquivos de outros projetos. Diretórios vazios/links ignorados podem permanecer;
o espaço informado corresponde a arquivos cuja remoção foi confirmada, sem prometer
compactação da base SQLite ou recuperação física exata no volume.

## Fonte e armazenamento

Baixar vídeo original entrega os mesmos bytes da fonte gerenciada: sem cortes,
efeitos ou reconversão. No YouTube é a qualidade escolhida na importação, sem
promessa de RAW/qualidade de câmera. A rota suporta Range e reprodução inline.
Checksums conhecidos são conferidos antes da entrega; legados sem checksum
original não ganham retroativamente uma prova de integridade histórica.

Fonte ausente é indicada. Nova importação de YouTube exige ação/confirmar do usuário.
Um download separado é inspecionado e só substitui a referência após conferir
identidade da origem, duração (tolerância de 0,1 s), dimensões e índices/canais das
faixas. As edições permanecem. Mesma duração não prova conteúdo visual idêntico:
revise o sincronismo após a recuperação. Uma tentativa incompatível permanece na
área de dados para diagnóstico e não apaga a edição nem a fonte anterior.

O painel separa fonte, assets, prévias/cache, exportações e outros arquivos.
As estimativas incluem a pasta gerenciada e fontes compartilhadas referenciadas
em outra pasta gerenciada (sem tratá-las como exclusivas); não atribuem todo SQLite ou
modelos compartilhados a um projeto. Limpeza remove somente padrões conhecidos
de prévia/miniatura/PCM regeneráveis; mantém originais, assets, transcrições salvas,
edições e exportações. Proxies de assets são mantidos para não quebrar sua reprodução.
Após limpar a prévia principal, use Preparar e analisar → gerar prévia de saída;
não é necessário retranscrever.

## Áudio, elementos e tempos

Selecione Vídeo principal / áudio na timeline para acessar o mesmo controle
de áudio original de Áudio: 0–200%, silenciar/restaurar. Música é independente.
Somente uma contribuição do original entra na mistura, também nos layouts duplos.

Em Vídeo adicional, importe vídeos ou PNG/JPEG para a biblioteca do projeto e
use Adicionar no cursor. Reutilizar não duplica o arquivo. Cada elemento tem ID
estável, faixa, tempo relativo, entrada na fonte, duração, geometria, encaixe,
visibilidade e áudio de vídeo desligado inicialmente. PNG conserva transparência.
Há arraste/trim na timeline, edição precisa, mudança de faixa, duplicação/remoção,
ocultar/reordenar faixas. A mesma faixa rejeita sobreposição; uma inserção sem
espaço cria outra faixa explicitamente visível na timeline. Vídeos não repetem.

Faixas mais abaixo na lista são desenhadas acima das anteriores; legendas e título
ficam acima dos elementos. Nada amplia a duração do corte. Música já importada
pode ser reutilizada em Áudio → Música de fundo.

Tempos de legenda/título são absolutos no original. Elementos/música usam segundos
relativos ao corte, com entrada independente no arquivo. Ao mover a entrada do
corte pela UI, os elementos preservam seu ponto no conteúdo original; partes antes
da nova entrada são aparadas, elementos inteiramente anteriores saem da composição.
Desfazer restaura o gesto. Ao reduzir a saída, o render termina no limite do corte.
Contexto anterior/posterior é explicitamente identificado na timeline; tempos
visíveis são finitos, arredondados e nunca mostram -1:-0.0.

## Legendas e templates

Legendas → Estilo contém aparência e grupo de animação: sem animação, fade,
pop discreto ou subida curta, duração 0,05–0,6 s e intensidade limitada.
Os efeitos são gravados por ASS/libass no vídeo final. Navegador é aproximado;
use a prévia fiel para conferir. Destaque por palavra é um modo independente com
Sem animação e alinhamento válido. Sem alinhamento, as animações funcionam por bloco;
editar texto/tempos continua invalidando palavras. SRT permanece só texto/tempos.

Sete templates reutilizam os layouts: quadro completo, preencher, webcam acima/
abaixo, faixa de título, clean e neon. Posters e loops de 3 s são sintéticos próprios,
gerados pelo mesmo grafo de composição em `scripts/template_demos.py`, sem footage
de terceiros. Somente uma demonstração reproduz por vez; movimento reduzido evita
autoplay de hover/foco. Há prévia maior, favoritos locais e templates próprios.
Templates pessoais usam demonstração do layout equivalente, não uma reprodução
exata de seus recortes/estilos privados. Aplicação preserva textos, intervalos,
assets e áudio individuais; presets base preservam regiões selecionadas pelo usuário.

## Diagnóstico e recursos locais

Configurações evolui a tela existente com verificações datadas, estados claros,
explicação/ação e detalhes recolhíveis. Relatório copiado omite detalhes técnicos
e caminhos. Verificação rápida executa ferramentas e detecta dependências; somente
inferência real valida CUDA. A identidade do dispositivo/driver faz parte dessa
validação; uma configuração copiada de outro PC não valida GPU automaticamente.

`scripts/setup-gpu.ps1` instala cuBLAS/cuDNN fixados somente na .venv (~1,2 GB).
`scripts/setup-ollama.ps1` obtém o ZIP CLI oficial 0.40.19 (~1,6 GiB), verifica SHA-256
e extrai em .tools, sem driver ou PATH global. Reutiliza Ollama existente.
`Iniciar Ollama Local.bat` abre o servidor loopback separado; modelos ficam em
data/ollama-models somente para esse processo. Instale modelos separadamente com
ação explícita; o configurador normal não baixa pesos.

Fontes oficiais consultadas: [Faster-whisper/CUDA](https://github.com/SYSTRAN/faster-whisper#gpu),
[Ollama Windows/standalone](https://docs.ollama.com/windows),
[llama3.2](https://ollama.com/library/llama3.2),
[release oficial](https://github.com/ollama/ollama/releases/tag/v0.40.19).

## Migrações e limites

Migração compatível de leitura adiciona padrões sem fabricar datas de criação ou
revisão concluída. O adicional único vira um elemento com ID determinístico,
preservando tempos/posição/volume; o campo legado é esvaziado para não renderizar
duas vezes. Salvamento, undo/redo, templates e manifestos utilizam a coleção.
Um salvamento antigo concorrente é rejeitado pelo número de revisão existente.

Limites iniciais: 100 elementos e 20 faixas por corte, uma música, fontes estáticas,
PNG/JPEG e vídeos locais até 2 GiB. Não há busca online de memes, transições entre
elementos, animação de posição dos elementos, limpeza automática ou garantia de
qualidade editorial por teste sintético.

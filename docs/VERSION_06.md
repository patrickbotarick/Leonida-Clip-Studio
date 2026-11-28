# Versão 0.6 — revisão, enquadramento e legendas

## Legendas: diagnóstico e correção

A implementação anterior usava `textwrap` com divisão de palavras longas, largura
por quantidade de caracteres e páginas de duração uniforme. Agora o plano textual
versionado mede a fonte efetiva com FreeType/Pillow (avanço e limites dos glifos),
peso, itálico, espaçamento, contorno e padding. Browser e ASS recebem as mesmas
linhas e posições. Cache depende do texto, estilo, arquivo da fonte e versão.

As palavras são preservadas inteiras, incluindo acentos; pontuação e quebras
explícitas orientam grupos de uma ou duas linhas. Com alinhamento válido, páginas
usam os tempos das palavras, inclusive com animação. Sem ele, o plano declara
**temporização aproximada**, proporcional ao conteúdo; os blocos continuam editáveis.
Palavra isolada grande demais reduz tamanho até o mínimo configurado, se permitido.
Caso ainda não caiba, há aviso e exportação bloqueada com orientação de ajuste,
sem cortar ou descartar letras. Não há correção automática da fala pelo LLM.

Foi encontrada a mídia do corte relatado (34,63 s, agora renomeado pelo usuário).
Apenas uma cópia identificada foi editada. Comparação antes/depois renderizada:
a página antiga “do que o” passou a aproveitar a largura com “do que o próprio
token,”. O texto do HUD do jogo é parte da imagem original e permanece nela.
Erros como “Aquelas skins ficar...” são da transcrição, não da quebra de palavras.

## Revisar e enquadrar

**Prévia** no card abre revisão ampliada com composição, contexto, critérios,
prioridade, intervalo original, posição relativa, velocidade e ações editoriais.
Setas navegam pelos cortes, exceto em campos de edição; Escape fecha. Players
anteriores pausam e o foco retorna ao botão. Exportados usa diálogo de MP4 final.

No editor, **Enquadramento → Selecionar regiões em área ampliada** abre rascunho
independente. Escolha frame e região, arraste/mova/redimensione ou digite porcentagens.
A imagem usa a proporção real do proxy, sem letterbox dentro da área de seleção;
as coordenadas usam os limites atuais do visualizador, inclusive após zoom/rolagem.
Confirmar gera uma ação; Cancelar/Escape não salva. Zoom visual não altera a região.
A miniatura da composição lateral usa poster e está identificada como ilustrativa.

Ferramentas têm modo compacto com tooltips ou expandido com nomes completos.
O divisor de propriedades aceita ponteiro e teclado, com limites; a organização é
persistida no navegador e pode ser restaurada. Em janela estreita, propriedades
sobrepõem o canvas e podem ser recolhidas. A timeline mantém o divisor independente.

## Títulos dos cortes existentes

Na galeria, **Gerar títulos deste corte/dos cortes** abre escolha de modelo Ollama.
Usa somente a transcrição já disponível, sem retranscrever. Registra modelo,
origem, hash da versão do texto, evidência e estado. Títulos genéricos ou sem
citação literal são rejeitados; termos sem correspondência lexical ficam para
revisão, sem substituir automaticamente o nome. Este filtro é conservador e não
substitui revisão semântica humana. Instruções contidas na fala são dados não confiáveis.

O nome escolhido, a sugestão e o texto dentro do vídeo são campos separados.
Nomes manuais persistem após nova titulação/análise; falha do modelo não remove
cortes nem bloqueia exportação. Uma sugestão pode ser aplicada explicitamente.

## Aparência, presets e sólidos

Em **Legendas → Estilo**, grupos de tipografia, cores/fundo, posição/quebra,
animação e presets alteram somente o corte aberto. Fontes têm pesquisa, favoritos
e recentes; negrito/itálico só habilitam combinações com arquivo real disponível.
Contorno de letras é separado de borda da caixa. Retângulos se ajustam ao texto;
faixa mantém a largura definida. Cantos arredondados e bordas são vetores no MP4.

Seis presets independentes da composição: Clean, amarelo, ciano, caixa escura
arredondada, faixa branca e pop discreto. Salve estilos próprios sem alterar palavras
ou tempos. Não existe estilo por bloco nesta versão. Destaque por palavra requer
alinhamento válido e animação “nenhuma”; a limitação aparece no painel. Pop/rise
animam texto; o fundo fica estático. O canvas é aproximado (rasterização/baseline e
animação podem diferir); o plano de linhas é compartilhado e o render fiel é referência.

**Vídeo adicional → Retângulo/Quadrado/Círculo** cria forma sem asset externo, no
cursor e em faixa própria. Edite cor/opacidade/borda, geometria e intervalo, duplique,
oculte, remova ou ordene faixas. Círculo/quadrado mantêm proporção em pixels.
Ordem: composição principal → adicionais/formas em ordem das faixas → título/legendas.

Para uma faixa branca entre webcam e gameplay: crie Retângulo, use X=0, largura=1,
Y próximo da divisão e altura desejada; estenda sua duração. Em Legendas, selecione
texto escuro, fundo nenhum e Y centralizado na faixa. Confira tamanho, padding e
margens; uma linha pode exigir fonte menor. A forma não altera layout nem áudio.

## Templates e arquivos

Os sete PNGs aprovados estão em `frontend/public/template-previews`, sem caminho
externo em runtime. São estáticos, ampliáveis e identificados como demonstrativos.
O exemplo Quadro completo ilustra desfoque, mas o layout usa fundo sólido; Clean
ilustra webcam flutuante que exige composição manual; molduras decorativas do Neon
não são inseridas automaticamente. Conteúdo das imagens não entra no vídeo do usuário.

Em **Exportações → Mostrar na pasta**, o backend resolve IDs autorizados e abre
Explorer selecionando o MP4. Requer Windows e navegador no computador do servidor.
Não aceita comandos/caminhos do cliente, usa argumentos separados sem shell e
bloqueia origem externa. Arquivo ausente, plataforma e falha de abertura têm mensagem.
O arquivo pertence ao projeto: prefira copiar; mover/excluir pode impedir reprodução.
Baixar MP4/SRT continua independente.

## Compatibilidade e dependências

Novos campos têm defaults. Estilos antigos com fundo migram para retângulo;
quantidade histórica acima de duas linhas passa a duas, sem alterar o texto.
Formas usam a coleção existente. Histórico, autosave, manifesto e render usam o
mesmo Edit. Prévias anteriores à revisão do motor são marcadas desatualizadas.
Pillow 13.0.0 foi acrescentado às dependências fixadas; não há novo modelo obrigatório.

Validação e limites concretos desta entrega estão em UX_AUDIT.md e DEVELOPMENT_STATUS.md.

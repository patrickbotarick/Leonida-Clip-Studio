# Instalar em um novo PC — Leonida Clip Studio

Este guia prepara o aplicativo e o ambiente de desenvolvimento em **Windows 10/11 x64**.
As dependências são instaladas dentro da pasta do projeto. É necessária conexão com a
internet na configuração inicial e para os downloads de modelos escolhidos depois.

## 1. Pré-requisitos

Instale antes de executar a configuração:

- **Python 3.12 x64**, com o launcher `py`, ou **uv**, que permite obter Python 3.12
  durante a configuração. Basta uma dessas opções.
- **Node.js 22.12+ na linha 22, ou Node.js 24**, incluindo npm.
- **Git**, caso vá clonar e continuar o desenvolvimento. Para baixar ZIP, Git não é
  necessário para executar o aplicativo, mas será necessário para commits e atualizações.

Feche e reabra o terminal após instalar os pré-requisitos. Confira:

```powershell
node --version
npm.cmd --version
py -3.12 --version
git --version
```

Se escolheu uv em vez de Python instalado, confira `uv --version` no lugar de `py`.
Não é necessário ter as duas opções.

## 2. Obter o projeto

Para continuar o desenvolvimento com o histórico Git:

```powershell
git clone https://github.com/patrickbotarick/Leonida-Clip-Studio.git
cd Leonida-Clip-Studio
```

Se baixou um ZIP pelo GitHub, extraia tudo primeiro. Abra a pasta que contém este
arquivo, o README e os arquivos `.bat`; não execute dentro do ZIP.

## 3. Instalar as dependências e compilar

Execute **Configurar Leonida Clip Studio.bat**. Pelo PowerShell, na raiz:

```powershell
& '.\Configurar Leonida Clip Studio.bat'
```

Esse arquivo chama `scripts/setup.ps1`, que:

1. Cria `.venv` com Python 3.12 quando ainda não existe.
2. Instala as dependências Python fixadas em `requirements-lock.txt`.
3. Prepara FFmpeg/FFprobe localmente quando necessário. O download portable tem
   seu checksum verificado; não é preciso instalá-lo globalmente.
4. Executa `npm ci` com `frontend/package-lock.json` e compila a interface.
5. Executa o diagnóstico das dependências.

Não copie `.venv`, `node_modules` ou `.tools` de outro computador. Recrie-os com
esse configurador. Ele não instala Node.js, Git ou Ollama e não baixa automaticamente
os modelos de transcrição ou de avaliação contextual.

Se aparecer uma falha, confira a primeira mensagem de erro. A configuração deve
terminar com **Configuracao concluida** antes de abrir o aplicativo.

## 4. Abrir e conferir

Execute **Abrir Leonida Clip Studio.bat** e acesse:

<http://127.0.0.1:8765>

Mantenha a janela do servidor aberta durante o uso. `Ctrl+C` nessa janela encerra
o aplicativo; fechar somente a aba do navegador não encerra o servidor.

Para conferir ferramentas, versões e caminhos, execute
**Diagnosticar Leonida Clip Studio.bat**. Ollama indisponível não impede o modo
básico de seleção por sinais.

## 5. Recursos opcionais

- **Transcrição:** escolha o modelo pela interface e confirme seu download quando
  solicitado. Os arquivos de modelos não vêm no clone do GitHub.
- **Avaliação contextual:** requer Ollama local e um modelo local instalado.
  Consulte os modelos na interface. Modelo configurado não significa modelo instalado.
  É possível usar o aplicativo sem essa avaliação.
- **GPU NVIDIA:** CPU é o caminho inicial. Somente se o computador tiver GPU/driver
  compatíveis e você quiser configurá-la, execute na raiz:

  ```powershell
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-gpu.ps1
  ```

  Esse passo instala as bibliotecas opcionais fixadas em `requirements-gpu.txt`
  dentro da `.venv`; não instala driver. Valide a GPU em Configurações antes de usá-la.

## 6. Atualizar e continuar desenvolvendo

Em um clone sem alterações locais pendentes:

```powershell
git pull --ff-only origin main
& '.\Configurar Leonida Clip Studio.bat'
& '.\Abrir Leonida Clip Studio.bat'
```

Se tiver alterações locais, revise e salve seu trabalho antes do pull. O configurador
também serve após atualizações de dependências ou da interface.

Verificações de desenvolvimento disponíveis, executadas a partir da raiz:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
node --experimental-strip-types --test frontend/tests/interaction.test.mjs
npm.cmd --prefix frontend run build
```

O comando dos testes Node usa a leitura experimental de TypeScript disponível nas
versões de Node indicadas; não é necessário para simplesmente abrir o aplicativo.

## Arquivos que definem as dependências

| Arquivo | Uso |
| --- | --- |
| `requirements.txt` | Dependências Python principais com versões fixadas |
| `requirements-lock.txt` | Conjunto Python fixado utilizado pelo configurador |
| `requirements-gpu.txt` | Bibliotecas NVIDIA opcionais |
| `frontend/package.json` | Dependências e comandos da interface |
| `frontend/package-lock.json` | Resolução exata usada por `npm ci` |
| `Configurar Leonida Clip Studio.bat` | Ponto de entrada da configuração no Windows |
| `scripts/setup.ps1` | Instalação local das dependências e build |

## O que não vem do GitHub

O repositório contém código, documentação, testes e os assets da identidade visual.
Por projeto, ficam fora do Git: `data/`, vídeos, músicas, exportações, fontes privadas,
modelos, segredos, caches e dependências instaladas.

Para continuar **o desenvolvimento**, basta clonar e configurar. Para continuar
**as edições dos mesmos vídeos**, mantenha um backup separado desses dados.
Projetos existentes podem conter caminhos absolutos do outro PC: copiar apenas
`data/` não garante portabilidade. Em uma instalação limpa, importe os vídeos novamente;
não substitua nem apague o backup de trabalho do computador anterior.


## Preparação opcional 0.5: Ollama portable

Consulte [o guia 0.5](docs/VERSION_05.md). Para um Ollama novo e isolado:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/setup-ollama.ps1
& '.\Iniciar Ollama Local.bat'
```

O script obtém o ZIP oficial com checksum (~1,6 GiB); não baixa modelos. Com o
servidor local aberto, em outro terminal, escolha explicitamente um modelo:

```powershell
.\.tools\ollama\ollama.exe pull llama3.2:latest
```

O modelo 3B ocupa aproximadamente 2 GB. O servidor iniciado pelo .bat utiliza
data/ollama-models; não copie pesos/configurações de outro computador.
Se já tiver Ollama, reutilize-o e seus modelos; o script não o substitui.
Ctrl+C no terminal do Ollama encerra esse serviço separado; encerrar o Leonida
não encerra o Ollama. Para o teste contextual controlado: `.venv\Scripts\python.exe -m scripts.check_context --device cpu`.

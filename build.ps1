param([ValidateSet("sequencial", "mpi", "todos")][string]$Alvo = "sequencial")
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force bin | Out-Null
if ($Alvo -in @("sequencial", "todos")) {
    gcc -std=c11 -O2 -Wall -Wextra sequencial/main.c sequencial/processamento.c comum/imagem.c comum/saida_json.c -lm -o bin/sequencial.exe
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
if ($Alvo -in @("mpi", "todos")) {
    $inclui = 'C:\Program Files (x86)\Microsoft SDKs\MPI\Include'
    $biblioteca = 'C:\Program Files (x86)\Microsoft SDKs\MPI\Lib\x64\msmpi.lib'
    gcc -std=c11 -O2 -Wall -Wextra -I "$inclui" mpi/main.c mpi/processamento_mpi.c comum/imagem.c comum/saida_json.c "$biblioteca" -lm -o bin/mpi.exe
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

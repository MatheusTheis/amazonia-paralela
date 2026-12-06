param([ValidateSet("sequencial", "mpi", "hip", "todos")][string]$Alvo = "sequencial")
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force bin | Out-Null
if ($Alvo -in @("sequencial", "todos")) {
    gcc -std=c11 -O2 -Wall -Wextra -ffp-contract=off sequencial/main.c sequencial/processamento.c comum/imagem.c comum/saida_json.c -lm -o bin/sequencial.exe
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
if ($Alvo -in @("mpi", "todos")) {
    $inclui = 'C:\Program Files (x86)\Microsoft SDKs\MPI\Include'
    $biblioteca = 'C:\Program Files (x86)\Microsoft SDKs\MPI\Lib\x64\msmpi.lib'
    gcc -std=c11 -O2 -Wall -Wextra -ffp-contract=off -I "$inclui" mpi/main.c mpi/processamento_mpi.c comum/imagem.c comum/saida_json.c "$biblioteca" -lm -o bin/mpi.exe
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$hipcc = 'C:\Program Files\AMD\ROCm\7.2\bin\hipcc.exe'
if ($Alvo -eq "hip" -or ($Alvo -eq "todos" -and (Test-Path $hipcc))) {
    if (!(Test-Path $hipcc)) { throw "hipcc nao encontrado: $hipcc" }
    & $hipcc -D_CRT_SECURE_NO_WARNINGS -O2 -Wall -Wextra --offload-arch=gfx1201 -ffp-contract=off gpu/main.hip gpu/kernels.hip comum/imagem.c comum/saida_json.c -o bin/hip.exe
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

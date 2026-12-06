param(
    [ValidateSet("sequencial")]
    [string]$Alvo = "sequencial"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force bin | Out-Null

gcc -std=c11 -O2 -Wall -Wextra `
    sequencial/main.c sequencial/processamento.c `
    comum/imagem.c comum/saida_json.c -lm -o bin/sequencial.exe
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

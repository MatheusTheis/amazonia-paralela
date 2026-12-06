param(
    [Parameter(Mandatory=$true)][ValidateSet('sequencial','mpi')][string]$Versao,
    [string[]]$Tamanhos = @('p','m','g','xg'),
    [ValidateRange(1,2147483647)][int]$Repeticoes = 10,
    [int[]]$Processos = @(1,2,4,8,16)
)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz
New-Item -ItemType Directory -Force analise/resultados | Out-Null
foreach ($tam in $Tamanhos) {
    if ($Versao -eq 'sequencial') {
        $linhas = & ./bin/sequencial.exe "dados/bin/$tam" "saidas/sequencial/$tam" --repeticoes $Repeticoes --sem-saida
        if ($LASTEXITCODE -ne 0) { throw "Falha no sequencial: $tam" }
        [IO.File]::WriteAllLines("$raiz/analise/resultados/sequencial_$tam.jsonl", [string[]]$linhas, [Text.UTF8Encoding]::new($false))
    } else {
        foreach ($n in $Processos) {
            if ($n -lt 1) { throw 'Processos deve ser positivo' }
            $linhas = & 'C:/Program Files/Microsoft MPI/Bin/mpiexec.exe' -n $n ./bin/mpi.exe "dados/bin/$tam" "saidas/mpi/${tam}_p$n" --repeticoes $Repeticoes --sem-saida
            if ($LASTEXITCODE -ne 0) { throw "Falha no MPI: $tam, $n processos" }
            [IO.File]::WriteAllLines("$raiz/analise/resultados/mpi_${tam}_p$n.jsonl", [string[]]$linhas, [Text.UTF8Encoding]::new($false))
        }
    }
}

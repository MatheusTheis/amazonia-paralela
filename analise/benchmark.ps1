param(
    [Parameter(Mandatory=$true)][ValidateSet('sequencial','mpi','hip')][string]$Versao,
    [string[]]$Tamanhos = @('p','m','g','xg'),
    [ValidateRange(1,2147483647)][int]$Repeticoes = 10,
    [int[]]$Processos = @(1,2,4,8,16),
    [string[]]$Blocos = @('8x8','16x16','32x8','32x32'),
    [string[]]$Memorias = @('global','compartilhada'),
    [string[]]$Hosts = @('pageable','pinned')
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
    } elseif ($Versao -eq 'hip') {
        foreach ($bloco in $Blocos) {
            foreach ($memoria in $Memorias) {
                foreach ($hostmem in $Hosts) {
                    $linhas = & ./bin/hip.exe "dados/bin/$tam" "saidas/hip/${tam}_${bloco}_${memoria}_${hostmem}" --repeticoes $Repeticoes --sem-saida --bloco $bloco --memoria $memoria --host $hostmem
                    if ($LASTEXITCODE -ne 0) { throw "Falha no HIP: $tam, $bloco, $memoria, $hostmem" }
                    [IO.File]::WriteAllLines("$raiz/analise/resultados/hip_${tam}_${bloco}_${memoria}_${hostmem}.jsonl", [string[]]$linhas, [Text.UTF8Encoding]::new($false))
                }
            }
        }
    } else {
        foreach ($n in $Processos) {
            if ($n -lt 1) { throw 'Processos deve ser positivo' }
            $linhas = & 'C:/Program Files/Microsoft MPI/Bin/mpiexec.exe' -n $n ./bin/mpi.exe "dados/bin/$tam" "saidas/mpi/${tam}_p$n" --repeticoes $Repeticoes --sem-saida
            if ($LASTEXITCODE -ne 0) { throw "Falha no MPI: $tam, $n processos" }
            [IO.File]::WriteAllLines("$raiz/analise/resultados/mpi_${tam}_p$n.jsonl", [string[]]$linhas, [Text.UTF8Encoding]::new($false))
        }
    }
}

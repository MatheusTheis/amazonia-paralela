const express = require('express');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const raiz = path.resolve(__dirname, '..');
const windows = process.platform === 'win32';
const executavel = (versao) => path.join(raiz, 'bin', versao + (windows ? '.exe' : ''));
function encontrarMpi() {
  const candidatos = windows
    ? ['C:/Program Files/Microsoft MPI/Bin/mpiexec.exe']
    : [...(process.env.PATH || '').split(path.delimiter).map((pasta) => path.join(pasta, 'mpiexec')),
      '/opt/homebrew/bin/mpiexec', '/usr/local/bin/mpiexec'];
  return candidatos.find((caminho) => {
    try {
      fs.accessSync(caminho, fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}
function obterMaquina() {
  const mpi = encontrarMpi();
  const versoes = {};
  for (const versao of ['sequencial', 'mpi', 'hip']) {
    const existe = fs.existsSync(executavel(versao));
    const disponivel = existe && (versao !== 'mpi' || Boolean(mpi));
    let motivo = '';
    if (!disponivel) {
      motivo = versao === 'hip'
        ? 'Requer GPU AMD com ROCm/HIP — veja a referência acima'
        : versao === 'mpi' && existe
          ? 'mpiexec não encontrado'
          : 'Executável não compilado';
    }
    versoes[versao] = { disponivel, motivo };
  }
  return {
    sistema: { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }[process.platform] || os.type(),
    cpu: (os.cpus()[0]?.model || 'CPU desconhecida').replace(/\s+/g, ' ').trim(),
    nucleos: os.cpus().length,
    memoria_gb: Math.round(os.totalmem() / 1024 ** 3),
    versoes,
    tamanhos: ['p', 'm', 'g', 'xg'].filter((tamanho) =>
      fs.existsSync(path.join(raiz, 'dados', 'bin', tamanho, 'info.json'))),
  };
}

app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  next();
});

app.get('/maquina', (req, res) => res.json(obterMaquina()));

app.get('/resumo', (req, res) => {
  res.sendFile(path.join(raiz, 'frontend/public/visual/resumo.json'), (erro) => {
    if (erro && !res.headersSent) {
      res.status(404).json({ erro: 'Gere o resumo com analise/resumir_resultados.py.' });
    }
  });
});

app.get('/executar', (req, res) => {
  const { versao, tamanho } = req.query;
  const processos = req.query.processos || '1';
  const bloco = req.query.bloco || '16x16';
  const memoria = req.query.memoria || 'global';
  const host = req.query.host || 'pageable';
  const repeticoes = req.query.repeticoes || '3';

  if (
    !['sequencial', 'mpi', 'hip'].includes(versao) ||
    !['p', 'm', 'g', 'xg'].includes(tamanho) ||
    !['1', '2', '4', '8', '16'].includes(processos) ||
    !['8x8', '16x16', '32x8', '32x32'].includes(bloco) ||
    !['global', 'compartilhada'].includes(memoria) ||
    !['pageable', 'pinned'].includes(host) ||
    typeof repeticoes !== 'string' ||
    !/^([1-9]|10)$/.test(repeticoes)
  ) {
    return res.status(400).json({ erro: 'Parâmetros inválidos.' });
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  const enviar = (dados, evento) => {
    if (!res.writableEnded) {
      res.write(`${evento ? `event: ${evento}\n` : ''}data: ${JSON.stringify(dados)}\n\n`);
    }
  };
  const falhar = (mensagem) => {
    enviar({ erro: mensagem });
    enviar({ codigo: 1 }, 'fim');
    res.end();
  };

  const exe = executavel(versao);
  const mpiexec = encontrarMpi();
  if (!fs.existsSync(exe)) {
    return falhar(`Executável ${exe} não encontrado. Compile ${versao} com o script de build da plataforma.`);
  }
  if (versao === 'mpi' && !mpiexec) {
    return falhar(windows ? 'MS-MPI não encontrado (instale o Microsoft MPI).' : 'mpiexec não encontrado (instale o Open MPI: brew install open-mpi).');
  }

  const args = [
    path.join(raiz, 'dados/bin', tamanho),
    path.join(raiz, 'saidas', versao, tamanho),
    '--repeticoes',
    repeticoes,
    '--sem-saida',
  ];
  if (versao === 'hip') {
    args.push('--bloco', bloco, '--memoria', memoria, '--host', host);
  }

  let filho;
  try {
    filho = spawn(
      versao === 'mpi' ? mpiexec : exe,
      versao === 'mpi' ? [...(windows ? [] : ['--oversubscribe']), '-n', processos, exe, ...args] : args,
      { cwd: raiz, windowsHide: true },
    );
  } catch (erro) {
    return falhar(`Não foi possível iniciar o executável: ${erro.message}`);
  }

  let pendente = '';
  let erros = '';
  let finalizado = false;
  const processarLinha = (linha) => {
    if (!linha.trim()) return;
    try {
      enviar(JSON.parse(linha));
    } catch {
      enviar({ erro: `Saída inválida: ${linha}` });
    }
  };
  filho.stdout.setEncoding('utf8');
  filho.stdout.on('data', (dados) => {
    pendente += dados;
    const linhas = pendente.split(/\r?\n/);
    pendente = linhas.pop();
    linhas.forEach(processarLinha);
  });
  filho.stderr.setEncoding('utf8');
  filho.stderr.on('data', (dados) => {
    erros += dados;
  });
  filho.on('error', (erro) => {
    finalizado = true;
    falhar(`Não foi possível iniciar o executável: ${erro.message}`);
  });
  filho.on('close', (codigo, sinal) => {
    if (finalizado || res.writableEnded) return;
    finalizado = true;
    processarLinha(pendente);
    if (codigo !== 0) {
      enviar({ erro: `Processo terminou com código ${codigo ?? sinal}. ${erros}` });
    }
    enviar({ codigo, sinal }, 'fim');
    res.end();
  });
  res.on('close', () => {
    if (!finalizado && !filho.killed) filho.kill();
  });
});

app.listen(3001, () => console.log('Backend em http://localhost:3001'));

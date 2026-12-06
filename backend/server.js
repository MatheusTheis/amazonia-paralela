const express = require('express');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const app = express();
const raiz = path.resolve(__dirname, '..');
const mpiexec = 'C:/Program Files/Microsoft MPI/Bin/mpiexec.exe';

app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  next();
});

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

  const exe = path.join(raiz, 'bin', `${versao}.exe`);
  if (!fs.existsSync(exe)) {
    return falhar(`Executável ${exe} não encontrado. Execute ./build.ps1 para compilar ${versao}.`);
  }
  if (versao === 'mpi' && !fs.existsSync(mpiexec)) {
    return falhar(`MS-MPI não encontrado em ${mpiexec}.`);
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
      versao === 'mpi' ? ['-n', processos, exe, ...args] : args,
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

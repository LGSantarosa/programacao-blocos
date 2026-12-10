/* Transporte em WebAssembly do pacote web. Usa o mesmo editor do servidor. */
Rede.conectar = function (_url, eventos) {
  const tamanhoSaida = 64;
  let intervalo;
  let encerrado = false;
  let enviar;

  function fechar() {
    encerrado = true;
    clearInterval(intervalo);
    enviar = undefined;
  }

  criarRoboVirtual().then(function (vm) {
    if (encerrado) return;
    enviar = vm.cwrap('laco_linha', null, ['string']);
    const saida = vm._malloc(tamanhoSaida);
    vm._laco_init();

    intervalo = setInterval(function () {
      vm._laco_passo();
      while (vm._laco_proxima_saida(saida, tamanhoSaida)) {
        const [tipo, ...campos] = vm.UTF8ToString(saida).split(' ');
        const [a, b, c, d, e] = campos.map(Number);
        switch (tipo) {
          case 'P': eventos.aoPc(a); break;
          case 'E': eventos.aoEstado(a); break;
          case 'V': eventos.aoValor(a); break;
          case 'T':
            eventos.aoTelem({
              x: a / 1000,
              y: b / 1000,
              theta: c * Math.PI / 1800,
              dist: d,
              colidiu: e === 1,
            });
            break;
        }
      }
    }, 5);
    eventos.aoConectar();
  }).catch(function (erro) {
    if (encerrado) return;
    fechar();
    console.error('Não foi possível iniciar o robô virtual:', erro);
    eventos.aoDesconectar();
  });

  return {
    pronto: () => !!enviar,
    carregar: function (bytes) {
      if (!enviar) return;
      const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0'));
      enviar('L ' + hex.join(''));
    },
    arena: function (inicio, obstaculos) {
      if (!enviar) return;
      const mm = metros => Math.round(metros * 1000);
      const paredes = obstaculos || [];
      const campos = [
        mm(inicio.x), mm(inicio.y),
        Math.round(inicio.theta * 1800 / Math.PI), paredes.length,
      ];
      for (const parede of paredes) {
        campos.push(mm(parede.x0), mm(parede.y0), mm(parede.x1), mm(parede.y1));
      }
      enviar('A ' + campos.join(' '));
    },
    rodar: () => enviar?.('R'),
    parar: () => enviar?.('S'),
    fechar,
  };
};

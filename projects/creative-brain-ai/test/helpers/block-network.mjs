// Pré-carregado nos testes de CLI: qualquer tentativa de rede derruba o processo com código 99.
import net from 'node:net';

function blocked(what) {
  process.stderr.write(`REDE BLOQUEADA NO TESTE: ${what}\n`);
  process.exit(99);
}
globalThis.fetch = async (url) => blocked(`fetch ${url}`);
net.Socket.prototype.connect = function connect() { return blocked('socket'); };

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { google } from 'googleapis';
import { config } from './config.js';

async function main() {
  if (!fs.existsSync(config.oauthClientFile)) {
    throw new Error(`Não encontrei ${path.relative(process.cwd(), config.oauthClientFile)}. Baixe o JSON OAuth de aplicativo para computador no Google Cloud e salve nesse caminho.`);
  }

  const raw = JSON.parse(fs.readFileSync(config.oauthClientFile, 'utf8'));
  const creds = raw.installed || raw.web;
  if (!creds?.client_id || !creds?.client_secret) {
    throw new Error('O JSON OAuth não contém client_id/client_secret válidos. Use credenciais OAuth de aplicativo para computador.');
  }

  const state = crypto.randomBytes(24).toString('hex');
  const server = http.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
  const oauth2 = new google.auth.OAuth2(creds.client_id, creds.client_secret, redirectUri);
  const authUrl = oauth2.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: ['https://www.googleapis.com/auth/youtube.readonly'],
    state
  });

  console.log('\nAbra este endereço no navegador e escolha a mesma conta do YouTube que contém a playlist privada:\n');
  console.log(authUrl);
  console.log('\nAguardando autorização local...\n');

  const timeout = setTimeout(() => {
    console.error('Tempo de autorização expirou. Execute npm run auth:youtube novamente.');
    server.close();
    process.exitCode = 1;
  }, 5 * 60 * 1000);
  timeout.unref();

  server.on('request', async (req, res) => {
    try {
      const url = new URL(req.url, redirectUri);
      if (url.pathname !== '/oauth2callback') {
        res.writeHead(404).end('Not found');
        return;
      }
      if (url.searchParams.get('state') !== state) {
        res.writeHead(400).end('Falha de validação de segurança. Feche esta página e tente novamente.');
        return;
      }
      const error = url.searchParams.get('error');
      const code = url.searchParams.get('code');
      if (error || !code) {
        res.writeHead(400).end('Autorização não concluída. Volte ao terminal e tente novamente.');
        return;
      }
      const { tokens } = await oauth2.getToken(code);
      fs.mkdirSync(path.dirname(config.oauthTokenFile), { recursive: true });
      fs.writeFileSync(config.oauthTokenFile, JSON.stringify(tokens, null, 2), { mode: 0o600 });
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h2>Autorização concluída.</h2><p>Você pode voltar ao terminal e fechar esta aba.</p>');
      console.log('Autorização concluída. Token salvo localmente em credentials.');
      clearTimeout(timeout);
      server.close();
    } catch (err) {
      console.error(`Falha na autorização: ${err.message}`);
      res.writeHead(500).end('Falha ao concluir autorização. Consulte o terminal.');
      clearTimeout(timeout);
      server.close();
      process.exitCode = 1;
    }
  });
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});

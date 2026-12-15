import {createServer} from 'node:https';
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {once} from 'node:events';
import {join} from 'node:path';

// Certificat de test éphémère. Aucun fichier de clé ni certificat installé.
export async function httpsFixture() {
  const exe = process.env.OPENSSL_EXE || join(process.env.ProgramFiles || '', 'Git', 'usr', 'bin', 'openssl.exe');
  if (!existsSync(exe)) {
    console.warn('Essai HTTPS ignoré · définir OPENSSL_EXE pour l’activer.');
    return null;
  }
  const pem = execFileSync(exe, [
    'req','-x509','-newkey','rsa:2048','-nodes','-days','1',
    '-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1',
    '-keyout','-','-out','-'
  ], {windowsHide:true,stdio:['ignore','pipe','pipe']});
  let hits = 0;
  const server = createServer({cert:pem,key:pem}, (req,res) => {
    if (req.url !== '/secure') return res.writeHead(404).end();
    hits++;
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end('{"secure":true}');
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {url:'https://127.0.0.1:'+server.address().port+'/secure', hits:()=>hits, close:()=>server.close()};
}

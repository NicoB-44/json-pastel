import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { EXAMPLE_JSON } from '../viewer/example.fr.mjs';
import { cases } from './cases.mjs';

const sample = {mission:"Éclipse", équipe:["Hana","Noé"], coordonnées:{x:12,y:-5}, actif:true};
const json = 'application/json';
const plain = 'text/plain';
const routes = new Map([
  ['/exploration', [json, EXAMPLE_JSON]],
  ['/restreint', [json, JSON.stringify(sample)]],
  ['/texte', [plain, JSON.stringify(sample)]],
  ['/autre-site', [json, '{"test":"Deuxième hôte local"}']],
  ['/tableau', [plain, '  \n [1, 2, {"actif":true}]']],
  ['/journal', [plain, '[INFO] Server started']],
  ['/texte-invalide', [plain, '{"incomplet": }']],
  ['/nombre', [plain, '42']],
  ['/nombre-json', [json, '42']],
  ['/objet-vide', [plain, '{}']],
  ['/tableau-vide', [plain, '[]']],
  ['/booleen', [plain, 'false']],
  ['/chaine', [plain, '"{}"']],
  ['/nul', [plain, 'null']],
  ['/document.xml', ['application/xml', '<document>{"id":42}</document>']],
  ['/api/mission', [json, JSON.stringify(sample)]],
  ['/exemple.json', [json, '[{"id":1},{"id":2}]']],
  ['/probleme', ['application/problem+json', '{"status":404,"title":"Mission introuvable"}',404]],
  ['/invalide', [json, '{"mission": "Éclipse", "id": }']],
  ['/page.json', ['text/html','<!doctype html><meta charset="utf-8"><h1>Page HTML</h1><p>Cette page doit rester intacte, même si son adresse finit par .json.</p><pre>{"exemple":true}</pre>']],
  ['/notes', [plain, 'Ceci est une note de mission.']],
  ['/lent', [json, JSON.stringify(sample)]],
  ['/scalaire', [json,'false']],
  ['/utf8', [json,'{"nom":"🌔 Éclipse","trèsGrand":1234567890123456789012,"clé":1,"clé":2}']],
  ['/volumineux', [json, JSON.stringify({mesures:Array(120000).fill(123.456)})]],
  ['/compteur', [json, null]]
]);

export async function serve() {
  if (routes.size !== cases.length || new Set(cases.map(([path])=>path)).size !== routes.size ||
      cases.some(([path,type]) => routes.get('/'+path)?.[0] !== type)) {
    throw Error('Les cas de test et les types de réponse HTTP ne correspondent pas.');
  }
  const home = await readFile(new URL('index.html', import.meta.url));
  const icon = await readFile(new URL('extension/icon.svg', import.meta.url));
  const active = await readFile(new URL('extension/icon-active.svg', import.meta.url));
  const scenarios = await readFile(new URL('cases.mjs', import.meta.url));
  const hits = new Map();
  const server = createServer((req,res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const port = server.address().port;
    if (req.method !== 'GET' || !['127.0.0.1:'+port, 'localhost:'+port].includes(req.headers.host)) {
      res.writeHead(403).end(); return;
    }
    const path = req.url.split('?')[0];
    if (path === '/') return res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}).end(home);
    if (path === '/icon.svg') return res.writeHead(200, {'Content-Type':'image/svg+xml'}).end(icon);
    if (path === '/icon-active.svg') return res.writeHead(200, {'Content-Type':'image/svg+xml'}).end(active);
    if (path === '/cases.mjs') return res.writeHead(200, {'Content-Type':'text/javascript; charset=utf-8'}).end(scenarios);
    if (path === '/stats') return res.writeHead(200, {'Content-Type':json}).end(JSON.stringify(Object.fromEntries(hits)));
    if (!routes.has(path)) return res.writeHead(404).end();
    const [mime,body,status = 200] = routes.get(path);
    hits.set(path,(hits.get(path)||0)+1);
    console.log('GET',path,'·', hits.get(path));
    if (path === '/restreint') res.setHeader('Content-Security-Policy', "default-src 'none'; frame-src 'none'");
    res.writeHead(status, {'Content-Type': mime + '; charset=utf-8'});
    if (path === '/lent') {
      res.write(body.slice(0,12));
      setTimeout(() => res.end(body.slice(12)),1200);
    } else res.end(body ?? JSON.stringify({requêtes:hits.get(path)}));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return { hits, url:'http://127.0.0.1:'+server.address().port+'/', close:()=>server.close() };
}

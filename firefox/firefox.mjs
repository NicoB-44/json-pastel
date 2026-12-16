import { existsSync } from 'node:fs';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildFirefox } from './build.mjs';
import { createConnection } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

// Client minimal du protocole Marionette de Firefox, limité au profil de test.
async function connect(port) {
  const socket = createConnection({ port, host: '127.0.0.1' });
  await once(socket, 'connect');
  let buf = Buffer.alloc(0), seq = 0;
  const stream = socket.iterator({ destroyOnReturn: false });
  async function packet() {
    for (;;) {
      const sep = buf.indexOf(58);
      if (sep > 0) {
        const end = sep + 1 + Number(buf.subarray(0, sep).toString());
        if (buf.length >= end) {
          const message = JSON.parse(buf.subarray(sep + 1, end).toString());
          buf = buf.subarray(end);
          return message;
        }
      }
      const { done, value } = await stream.next();
      if (done) throw Error('Firefox a fermé la connexion.');
      buf = Buffer.concat([buf, value]);
    }
  }
  socket.setTimeout(30000, () => socket.destroy());
  const hello = await packet();
  if (hello.applicationType !== 'gecko') throw Error('Réponse Firefox inattendue');
  async function send(name, params = {}) {
    const data = JSON.stringify([0, ++seq, name, params]);
    socket.write(Buffer.byteLength(data) + ':' + data);
    const [, id, error, result] = await packet();
    if (error || id !== seq) throw Error(name + ' ' + JSON.stringify(error));
    return result;
  }
  return { send, disconnect: () => socket.end() };
}

export async function launch({ scenariosUrl, headless = false, testTLS = false }) {
  const extension = await buildFirefox();
  const exe = [process.env.FIREFOX_EXE, ...['ProgramFiles','ProgramFiles(x86)','LOCALAPPDATA']
    .map(key => join(process.env[key] || '', 'Mozilla Firefox', 'firefox.exe'))].find(x => x && existsSync(x));
  if (!exe) throw Error('Firefox introuvable. Définir FIREFOX_EXE vers firefox.exe.');
  const profile = await mkdtemp(join(tmpdir(), 'json-pastel-ff-'));
  const language = process.argv.includes('--en') ? 'en-US' : process.argv.includes('--fr') ? 'fr' : null;
  const prefs = {
    ...(language ? {'intl.locale.requested':language, 'intl.accept_languages':language} : {}),
    'marionette.port': 0, 'browser.shell.checkDefaultBrowser': false,
    'browser.startup.page': 0, 'browser.startup.homepage_override.mstone': 'ignore',
    'browser.aboutwelcome.enabled': false, 'browser.startup.firstrunSkipsHomepage': true,
    'browser.tabs.warnOnClose': false, 'browser.sessionstore.resume_from_crash': false,
    'datareporting.healthreport.uploadEnabled': false,
    'browser.newtabpage.enabled': false,
    ...(headless ? {
      'browser.download.folderList': 2, 'browser.download.dir': profile,
      'browser.download.useDownloadDir': true, 'browser.download.alwaysOpenPanel': false,
      'browser.helperApps.neverAsk.saveToDisk': 'application/json,text/html,image/png'
    } : {})
  };
  await writeFile(join(profile, 'user.js'), Object.entries(prefs)
    .map(([k,v]) => 'user_pref(' + JSON.stringify(k) + ', ' + JSON.stringify(v) + ');').join('\n'));
  const child = spawn(exe, ['-no-remote','-profile',profile,'-marionette',
    ...(headless ? ['-headless'] : []),'about:blank'], {
    windowsHide: headless, stdio: 'ignore',
    env: headless ? { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' } : process.env
  });
  const closed = new Promise(resolve => child.once('close',resolve)).then(async () => {
    await rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 })
      .catch(() => console.warn('Profil temporaire conservé dans', profile));
  });
  const stop = () => child.kill();
  let spawnError;
  child.once('error', error => { spawnError = error; });
  process.once('SIGINT', stop);
  try {
    let client;
    for (let i=0; i<200 && !client; i++) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) throw Error('Firefox a quitté au démarrage.');
      await delay(120);
      const port = Number(await readFile(join(profile,'MarionetteActivePort'),'utf8').catch(() => 0));
      if (port) client = await connect(port);
    }
    if (!client) throw Error('Firefox ne répond pas après 24 secondes.');
    const { send } = client;
    const session = await send('WebDriver:NewSession', headless && testTLS ? {acceptInsecureCerts:true} : {});
    if (session.capabilities['moz:profile'].toLowerCase() !== profile.toLowerCase()) throw Error('Profil inattendu.');
    // Charger le banc avant l’installation pour laisser les paramètres au premier plan.
    await send('WebDriver:Navigate', { url: scenariosUrl });
    await send('Addon:Install', { path: extension, temporary: true });
    return { ...client, closed, stop, profile };
  } catch (e) {
    stop();
    await closed;
    throw e;
  }
}

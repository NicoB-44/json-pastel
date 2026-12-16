import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {launch} from '../firefox.mjs';
import {buildFirefox} from '../build.mjs';

// Un profil indépendant pour choisir le mode manuel dès la première ouverture.
export async function checkManualWelcome() {
  const ff = await launch({scenariosUrl:'about:blank',headless:true});
  const {send} = ff;
  const js = async script => (await send('WebDriver:ExecuteScript',{script,args:[]})).value;
  const tabs = () => send('WebDriver:GetWindowHandles');
  const ready = async () => {
    for (let i=0;i<60;i++) {
      if (await js("return !!document.querySelector('#toggle:enabled')")) return;
      await delay(100);
    }
    throw Error('Paramètres indisponibles');
  };
  const visible = () => js("return !!document.querySelector('#welcome').offsetHeight");
  try {
    for (let i=0;i<60 && (await tabs()).length<2;i++) await delay(100);
    const [main,settings] = await tabs();
    await send('WebDriver:SwitchToWindow',{handle:settings});
    await ready();
    assert.equal(await visible(),true);
    const url = await js("return location.href");
    // La même URL ouverte dans un autre onglet ne doit pas rejouer l’accueil.
    await send('WebDriver:SwitchToWindow',{handle:main});
    await send('WebDriver:Navigate',{url});
    await ready();
    assert.equal(await visible(),false);
    await send('WebDriver:Navigate',{url:'about:blank'});
    await send('WebDriver:SwitchToWindow',{handle:settings});
    assert.equal(await visible(),true);
    const {value} = await send('WebDriver:FindElement',{using:'css selector',value:'#keep-manual'});
    await send('WebDriver:ElementClick',{id:Object.values(value)[0]});
    assert.equal(await visible(),false);
    assert.equal(await js("return document.querySelector('#detection').dataset.enabled"),'false');
    assert.equal(await js("return document.querySelector('#theme-settings').inert"),false);
    assert.deepEqual(await js("return window.browser.permissions.getAll().then(p=>p.origins)"),[]);
    await send('WebDriver:Refresh');
    await ready();
    assert.equal(await visible(),false);
    await send('WebDriver:CloseWindow');
    await send('WebDriver:SwitchToWindow',{handle:main});

    // Changer uniquement la version d’une copie assemblée dans le profil temporaire.
    const path = await buildFirefox(join(ff.profile,'upgrade'));
    const file = join(path,'manifest.json');
    const manifest = JSON.parse(await readFile(file,'utf8'));
    manifest.version = '99.0.0';
    await writeFile(file,JSON.stringify(manifest));
    await send('Addon:Install',{path,temporary:true});
    await delay(750);
    assert.deepEqual(await tabs(),[main]);
    await send('WebDriver:Navigate',{url});
    await ready();
    assert.equal(await js("return window.browser.runtime.getManifest().version"),manifest.version);
    assert.equal(await visible(),false);
    console.log('OK mode manuel sans permission, rechargement et mise à jour sans nouvel accueil');
  } finally {
    await send('Marionette:Quit',{flags:['eForceQuit']}).catch(() => ff.stop());
    await ff.closed;
  }
}

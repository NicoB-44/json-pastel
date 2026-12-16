import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {launch} from '../firefox.mjs';
import {buildFirefox} from '../build.mjs';

// Chaque sortie de l’accueil doit être testée sur une installation neuve.
export async function checkWelcomeExit(action) {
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
    const pressEscape = () => send('WebDriver:PerformActions',{actions:[{
      type:'key',id:'keyboard',actions:[{type:'keyDown',value:'\uE00C'},{type:'keyUp',value:'\uE00C'}]
    }]});
    if (action === 'escape') {
      await pressEscape();
    } else {
      const selector = action === 'manual' ? '#keep-manual' : '#toggle';
      const {value} = await send('WebDriver:FindElement',{using:'css selector',value:selector});
      await send('WebDriver:ElementClick',{id:Object.values(value)[0]});
    }
    const accepted = action === 'accept';
    if (action === 'cancel' || accepted) {
      await send('Marionette:SetContext',{value:'chrome'});
      const panel = "document.querySelector('#addon-webext-permissions-notification')";
      const open = () => js('return !!'+panel+'?.getBoundingClientRect().width');
      for (let i=0;i<60 && !await open();i++) await delay(100);
      assert.ok(await open());
      if (accepted) {
        await delay(800);
        await js(panel+'.button.click()');
      } else {
        await pressEscape();
      }
      await send('Marionette:SetContext',{value:'content'});
    }
    await ready();
    assert.equal(await visible(),false);
    assert.equal(await js("return document.querySelector('#detection').dataset.enabled"),String(accepted));
    assert.equal(await js("return document.querySelector('#theme-settings').inert"),false);
    const origins = await js("return window.browser.permissions.getAll().then(p=>p.origins.sort())");
    assert.deepEqual(origins,accepted ? ['http://*/*','https://*/*'] : []);
    assert.equal(await js("return document.querySelector('#feedback').textContent"),'');
    assert.ok(await js("return document.querySelector('#permission').offsetHeight > 0"));
    console.log('OK retour aux paramètres ·', action);
    if (action !== 'manual') return;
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

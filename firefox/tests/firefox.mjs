import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {launch} from '../firefox.mjs';
import {cases} from '../cases.mjs';
import {serve} from '../server.mjs';
import {httpsFixture} from './https.mjs';
import {checkWelcomeExit} from './welcome.mjs';

const tls = await httpsFixture();
const server = await serve();
const ff = await launch({scenariosUrl:server.url,headless:true,testTLS:!!tls}).catch(e => {server.close();tls?.close();throw e;});
const {send} = ff;
let lang;
const french = () => lang === 'fr';
const context = value => send('Marionette:SetContext',{value});
const js = async script => (await send('WebDriver:ExecuteScript',{script,args:[]})).value;
const find = async value => (await send('WebDriver:FindElement',{using:'css selector',value})).value;
const click = async selector => send('WebDriver:ElementClick',{id:Object.values(await find(selector))[0]});
const popupActor = "const actor=document.querySelector('browser.webextension-popup-browser')?.browsingContext.currentWindowGlobal.getActor('MarionetteCommands');";
const popup = script => js(popupActor+'return actor?.executeScript('+JSON.stringify(script)+',[],{})');
const button = selector => js(popupActor+"return actor.findElements('css selector','"+selector+"',{all:true}).then(els=>actor.clickElement(els[0],new Map()))");
const viewer = () => js("const f=document.querySelector('#json-pastel-viewer[data-ready]');return f && [f.dataset.state,f.dataset.mode,f.dataset.type]");
const switchFrame = id => send('WebDriver:SwitchToFrame',{id});
const escape = () => js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
async function until(check,label) {
  for (let i=0;i<60;i++) {
    const value = await check();
    if (value) return value;
    await delay(100);
  }
  throw Error('Délai dépassé · '+label);
}
async function navigate(path) {
  const url = new URL(path,server.url);
  if (path === 'autre-site') url.hostname = 'localhost';
  await send('WebDriver:Navigate',{url:url.href});
  await delay(200);
}
async function open() {
  await context('chrome');
  await click('#prototype_jsonpastel_net-BAP');
  return until(async () => {
    const status = await popup("return document.body?.dataset.state");
    return status || false;
  },'ouverture de la popup');
}
async function checkReloadNotice(temporary) {
  const notice = french() ? 'Un clic sur ce bouton rechargera la page.' : 'Clicking this button will reload the page.';
  const access = french() ? 'Firefox demandera un accès temporaire à ce site.' : 'Firefox will ask for temporary access to this site.';
  assert.equal(await popup("return document.querySelectorAll('#manual button').length"),1);
  assert.equal(await popup("return document.querySelector('#make + #why').textContent"),temporary ? notice+' '+access : notice);
  await snapshotPopup(temporary ? 'reload-permission' : 'reload');
}
async function cycleTheme(expected) {
  await button('#theme-toggle');
  assert.equal(await popup("return document.documentElement.dataset.theme"),expected);
  assert.deepEqual(await popup("return Array.from(document.querySelectorAll('#theme-icon g')).filter(g=>getComputedStyle(g).display!=='none').map(g=>g.dataset.mode)"),[expected]);
  assert.ok(await popup("return document.getElementById('theme-toggle').title.length>0"));
}
async function close() {
  await js("document.querySelector('#customizationui-widget-panel')?.hidePopup()");
  await context('content');
  await delay(300);
}
async function snapshotPopup(name) {
  if (!process.env.PASTEL_SCREENSHOT) return;
  await delay(350);
  const {writeFile} = await import('node:fs/promises');
  const value = await js(`
    const b = document.querySelector('browser.webextension-popup-browser');
    const target = b.browsingContext.currentWindowGlobal;
    return target.drawSnapshot(null, 1, 'white').then(bitmap => {
      const canvas = document.createElementNS('http://www.w3.org/1999/xhtml','canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext('2d').drawImage(bitmap,0,0);
      bitmap.close();
      return canvas.toDataURL().split(',')[1];
    });`);
  await writeFile(process.env.PASTEL_SCREENSHOT.replace('.png','-'+name+'.png'),Buffer.from(value,'base64'));
}
async function permission(accept=true) {
  const panel = "document.querySelector('#addon-webext-permissions-notification')";
  await until(() => js('return '+panel+'?.getBoundingClientRect().width'),'demande d’autorisation');
  await delay(800);
  assert.ok(await js("return !document.querySelector('#customizationui-widget-panel')?.getBoundingClientRect().width"),'La popup doit laisser la demande Firefox visible');
  await js(panel+(accept ? '.button' : '.secondaryButton')+'.click()');
  await delay(650);
}
async function checkUI() {
  const query = expression => js('return ' + expression);
  const displayed = selector => query("!!document.querySelector('" + selector + "')?.getClientRects().length");
  assert.equal(await query("document.querySelector('#max-level').value"),'7');
  const keys = () => query("Array.from(document.querySelectorAll('#preview .graphic-root > .graphic-row'), row => row.querySelector('.json-key').textContent)");
  const original = await keys();
  assert.equal(original[0], 'projet');
  const sorted = [...original].sort(new Intl.Collator('fr', {sensitivity:'accent'}).compare);
  const source = await query("document.querySelector('#json-input').value");
  for (const [order, expected] of [['asc', sorted], ['desc', [...sorted].reverse()], ['source', original]]) {
    await click('#key-sort');
    assert.equal(await query("document.querySelector('#key-sort').dataset.order"), order);
    const geometry = await js(`
      const sort = document.querySelector('#key-sort');
      const mode = document.querySelector('.preview-modes');
      const face = getComputedStyle(sort, '::before');
      const letters = getComputedStyle(sort.querySelector('.sort-letters'), '::before');
      return [
        sort.offsetWidth, sort.offsetHeight, getComputedStyle(sort).borderTopWidth,
        getComputedStyle(sort).borderColor === getComputedStyle(mode).borderColor,
        face.width, face.height, mode.querySelector('label').offsetHeight, letters.height
      ];
    `);
    assert.deepEqual(geometry.slice(0,7),[32,32,'1px',true,'26px','26px',26]);
    if (order !== 'source') assert.equal(geometry[7],'20px');
    assert.deepEqual(await keys(), expected);
    assert.equal(await query("document.querySelector('#json-input').value"), source);
  }
  console.log('OK tri des clés A-Z, Z-A et retour à la source intacte');
  // Sample the release in the same frame so this check is independent of CPU speed.
  const release = await js(`
    const sort = document.querySelector('#key-sort');
    const letters = sort.querySelector('.sort-letters');
    function sample() {
      const ink = getComputedStyle(letters, '::after');
      return [ink.maskPosition, ink.backgroundImage, getComputedStyle(letters, '::before').opacity];
    }
    const finish = () => sort.getAnimations({subtree:true}).forEach(animation => animation.finish());
    finish();
    const initial = sample();
    sort.click();
    sort.click();
    const descending = sample();
    sort.click();
    const start = sample();
    finish();
    return {initial, descending, start, end:sample(), reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
  `);
  assert.notEqual(release.descending[0],release.initial[0]);
  assert.deepEqual(release.start,release.reduced ? release.initial : release.descending);
  assert.deepEqual(release.end,release.initial);
  await click('#preview .fold-toggle');
  await until(() => displayed('#preview .fold-count'),'repli');
  await delay(350);
  await click('#preview .fold-count');
  await delay(350);
  await click('#line-search');
  await js("const field=document.querySelector('#line-search');field.value='Aurore';field.dispatchEvent(new Event('input',{bubbles:true}))");
  await until(() => displayed('#preview mark'),'recherche');
  await escape();
  assert.equal(await query("document.querySelector('#line-search').value"),'');
  await delay(350);
  for (const mode of ['colored','raw','graphic']) {
    await click('label:has(input[name=preview-mode][value='+mode+'])');
    await delay(400);
    assert.equal(await displayed('#preview.graphic .graphic-root'),mode==='graphic');
    assert.equal(await displayed('#preview.hierarchy-off'),mode==='raw');
  }
  const expandedText = await query("document.querySelector('#preview').textContent");
  await click('#depth-minus');
  await delay(350);
  assert.equal(await query("document.querySelector('#max-level').value"),'6');
  assert.notEqual(await query("document.querySelector('#preview').textContent"),expandedText);
  await click('#depth-plus');
  await until(() => query("document.querySelector('#preview').textContent").then(text => text === expandedText),'dernier niveau déplié');
  await click('#source-toggle');
  await delay(400);
  assert.equal(await query("document.querySelector('#source-panel').inert"),false);
  // A hold skips the intermediate depth but the gradient still traverses it.
  for (const [step,level,from,to] of [['minus','1',16,8],['plus','3',8,16]]) {
    const sweep = await js(`
      const icon = document.querySelector('#depth-icon');
      const width = () => parseFloat(getComputedStyle(icon).maskSize);
      const start = width();
      const button = document.querySelector('#depth-${step}');
      button.focus();
      button.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));
      button.querySelector('rect').getAnimations()[0].finish();
      button.dispatchEvent(new KeyboardEvent('keyup',{key:' ',bubbles:true}));
      const mask = icon.getAnimations().find(a => a.transitionProperty === 'mask-size');
      if (mask) mask.currentTime = mask.effect.getTiming().duration / 2;
      const middle = width();
      mask?.finish();
      return {level:icon.dataset.level,start,middle,end:width(),reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
    `);
    assert.deepEqual([sweep.level,sweep.start,sweep.end],[level,from,to]);
    if (sweep.reduced) assert.equal(sweep.middle,to);
    else assert.ok(Math.abs(sweep.middle-(from+to)/2)<0.1,JSON.stringify(sweep));
    await delay(350);
  }
  console.log('OK profondeur · maintien et dégradé dans les deux sens');
  const formatAction = () => query("document.querySelector('#source-format').dataset.action");
  if (await formatAction() === 'indent') await click('#source-format');
  assert.equal(await formatAction(),'compact');
  await click('#source-format');
  const compact = await query("document.querySelector('#json-input').value");
  assert.ok(!compact.includes('\n'));
  assert.deepEqual(JSON.parse(compact),JSON.parse(source));
  assert.equal(await formatAction(),'indent');
  // Complete a keyboard hold while already compact. Release must not re-indent.
  await js(`const button = document.querySelector('#source-format');
    button.focus();
    button.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));
    button.querySelector('rect').getAnimations()[0].finish();
    button.dispatchEvent(new KeyboardEvent('keyup',{key:' ',bubbles:true}));`);
  assert.equal(await query("document.querySelector('#json-input').value"),compact);
  assert.equal(await query("document.getElementById('toast').hidden"),false);
  await click('#source-format');
  assert.equal(await formatAction(),'compact');
  assert.equal(await query("document.querySelector('#preview').textContent"),expandedText);
  await click('#settings-tab');
  await until(() => displayed('#settings'),'paramètres');
  assert.match(await query("document.querySelector('#config-footer-url').textContent"),/^https:\/\/jsonpastel\.net\//);
  assert.equal(await query("document.querySelector('#config-code').value"), await query("document.querySelector('#config-footer-url').textContent.split('#cfg=')[1]"));
  await checkPaletteIcon();
  await click('#source-toggle');
  assert.equal(await query("document.documentElement.dataset.theme"),'light');
  await click('#export-toggle');
  for (const kind of ['png','html','json','copy']) {
    assert.ok(await displayed('#export-menu [data-export='+kind+'] > svg[aria-hidden=true]'),kind);
  }
  await escape();
  await escape();
  assert.ok(!await displayed('#export-menu'));
  assert.ok(await query("document.body.classList.contains('workspace-fullscreen')"));
  console.log('OK repli, recherche, modes, profondeur, panneau, thème, menu export et Échap');
  for (const kind of ['json','html','png']) {
    await click('#export-toggle');
    await click('#export-menu [data-export='+kind+'] > svg');
    const file = join(ff.profile,'json-pastel.'+kind);
    const data = await until(async () => {
      const bytes = await readFile(file).catch(() => null);
      return bytes?.length && bytes;
    },'export '+kind);
    if (kind === 'json') {
      assert.equal(JSON.parse(data).veille.station,'Aurore');
      assert.match(data.toString(),/900719925474099312345/);
    }
    if (kind === 'html') assert.match(data.toString(),/Observatoire des nuances/);
    if (kind === 'png') {
      assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      assert.ok(data.readUInt32BE(16) > 300 && data.readUInt32BE(20) > 300);
    }
    console.log('OK export',kind,data.length,'octets');
  }
}
async function checkPrimaryAction(selector) {
  const [fill, expected, border] = await js(`
    const action = getComputedStyle(document.querySelector('${selector}'));
    const sample = document.createElement('span');
    sample.style.backgroundColor = 'oklch(from var(--accent) l calc(c * 1.15) h)';
    document.body.append(sample);
    const expected = getComputedStyle(sample).backgroundColor;
    sample.remove();
    return [action.backgroundColor, expected, action.borderTopColor];
  `);
  assert.equal(fill, expected, selector);
  assert.equal(border, 'rgba(0, 0, 0, 0)', selector);
}
// Mesurer les quatre traits et les espaces du logo dans la barre à 16 px.
async function checkPaletteIcon() {
  const initial = await js("return document.getElementById('palette-hex').value");
  async function apply(colors) {
    await js("document.getElementById('palette-hex').value="+JSON.stringify(colors));
    await click('#apply-palette');
    await switchFrame(null);
    await context('chrome');
    await delay(200);
    const samples = await js(`
      const el = document.querySelector('#prototype_jsonpastel_net-BAP .toolbarbutton-icon');
      const img = new Image();
      img.src = getComputedStyle(el).listStyleImage.match(/url\\("([^"]+)"\\)/)[1];
      return img.decode().then(() => {
        const c = document.createElementNS('http://www.w3.org/1999/xhtml','canvas');
        c.width = c.height = 16;
        const ctx = c.getContext('2d');
        ctx.drawImage(img,0,0,16,16);
        const pixel = (x,y) => Array.from(ctx.getImageData(x,y,1,1).data);
        return {
          bars: [pixel(5,1),pixel(9,5),pixel(10,9),pixel(3,13)],
          gaps: [[14,1],[1,5],[2,9],[13,13],[6,3],[8,7],[6,11]].map(([x,y])=>pixel(x,y)[3])
        };
      });`);
    await context('content');
    await switchFrame(0);
    return samples;
  }
  const gradient = await apply('#FF0000, #00FF00, #0000FF');
  await checkPrimaryAction('#export-toggle');
  console.log('Couleurs de la barre',gradient);
  const darkToolbar = gradient.bars[0][1] === 77;
  assert.deepEqual(gradient.gaps,Array(7).fill(0));
  assert.deepEqual(gradient.bars[0],darkToolbar ? [255,77,77,255] : [179,0,0,255]);
  assert.deepEqual(gradient.bars[3],darkToolbar ? [77,77,255,255] : [0,0,179,255]);
  assert.ok(gradient.bars.every((pixel,i,bars)=>!i || pixel[0]<bars[i-1][0] && pixel[2]>bars[i-1][2]));
  async function checkPaletteSurfaces() {
    const sample = `
      const active = document.querySelector('.mode-graphic');
      const other = document.querySelector('.mode-colored');
      const base = getComputedStyle(document.body);
      const underlay = getComputedStyle(active,'::before');
      const control = document.querySelector('.preview-modes, .choices');
      return {
        backdrop:base.backgroundImage,
        accent:base.getPropertyValue('--accent'),
        icon:getComputedStyle(active,'::after').backgroundImage,
        sameGradient:getComputedStyle(active,'::after').backgroundImage === getComputedStyle(other,'::after').backgroundImage,
        opacity:underlay.opacity,
        matchesTrack:underlay.backgroundColor===getComputedStyle(control).backgroundColor,
        other:getComputedStyle(other,'::before').content
      };`;
    const view = await js(sample);
    await switchFrame(null);
    await open();
    const panel = await popup(sample);
    await close();
    await switchFrame(0);
    assert.deepEqual(panel,view);
    assert.match(panel.backdrop,/radial-gradient/);
    assert.match(panel.icon,/linear-gradient/);
    assert.equal(panel.opacity,'0.85');
    assert.equal(panel.other,'none');
    assert.ok(panel.matchesTrack && panel.sameGradient);
    return panel;
  }
  const first = await checkPaletteSurfaces();
  assert.match(first.icon,/rgb\(255, 77, 77\).*rgb\(77, 77, 255\)/);
  await click('#palette-preview button:nth-child(2)');
  assert.equal(await js("return document.querySelector('#color-picker-hex').value"), '#00FF00');
  await js(`const field = document.querySelector('#color-picker-hex');
    field.value = '#FF00FF';
    field.dispatchEvent(new Event('change', {bubbles:true}));`);
  assert.equal(await js("return document.querySelector('#palette-hex').value"), '#FF0000, #FF00FF, #0000FF');
  assert.equal(await js("return document.querySelector('#palette-editor [data-palette-hex=\"1\"]').value"), '#FF00FF');
  assert.equal(await js("return document.querySelector('#palette-preview [aria-expanded=true]').title"), '#FF00FF');
  await click('#color-picker .color-picker-close');
  assert.ok(await js("return document.activeElement.matches('#palette-preview button:nth-child(2)')"));
  await click('#palette-editor [data-palette-color="1"]');
  assert.equal(await js("return document.querySelector('#color-picker-hex').value"), '#FF00FF');
  await click('#color-picker .color-picker-close');
  console.log('OK sélection depuis le nuancier, synchronisation des pastilles et retour du focus');
  assert.deepEqual(await apply('#FF0000, #FF00FF, #0000FF'),gradient);
  const second = await checkPaletteSurfaces();
  assert.notEqual(first.backdrop,second.backdrop);
  assert.equal(first.icon,second.icon);
  assert.equal(first.accent,second.accent);
  console.log('OK fond du sélecteur à 85 %, dégradé et nuancier complet de l’onglet dans la popup');
  const flat = await apply('#123456');
  assert.deepEqual(flat.bars,Array(4).fill(darkToolbar ? [77,166,255,255] : [0,89,179,255]));
  const grey = await apply('#808080');
  assert.deepEqual(grey.bars,Array(4).fill(darkToolbar ? [166,166,166,255] : [89,89,89,255]));
  const reset = await apply(initial);
  assert.deepEqual(reset.gaps,gradient.gaps);
  assert.deepEqual(reset.bars,darkToolbar
    ? [[255,143,181,255],[131,193,255,255],[111,227,203,255],[255,218,119,255]]
    : [[227,97,144,255],[81,146,223,255],[50,160,139,255],[221,169,30,255]]);
  console.log('OK logo à quatre traits et couleurs de la favicon à 16 px');
  assert.equal(await js("return document.getElementById('palette-hex').value"),initial);
  assert.equal(await js("return !!document.querySelector('.preview-actions .theme-toggle')"),false);
  assert.ok(await js("return document.querySelector('#source-actions').hidden"));
  assert.equal(await js("return document.querySelector('#settings-theme-toggle').title"),await js("return document.querySelector('#theme-toggle').title"));
  await click('#settings-theme-toggle');
  assert.equal(await js("return document.documentElement.dataset.theme"),'light');
  const lightIcon = await js("return getComputedStyle(document.querySelector('.mode-graphic'),'::after').backgroundImage");
  assert.match(lightIcon,/rgb\(0, 24, 179\).*rgb\(0, 179, 121\)/);
  await apply('#808080');
  assert.deepEqual(await apply(initial),reset,'La barre Firefox reste indépendante du thème du visualiseur');
  console.log('OK couleurs renforcées, gris neutre, palette intacte et thèmes JSON Pastel');
  console.log('OK transparence, dégradé de la première à la dernière couleur et palette unie');
}
async function toolbar(active) {
  await context('chrome');
  const read = () => js(`const el=document.querySelector('#prototype_jsonpastel_net-BAP');
    const icon=el.querySelector('.toolbarbutton-icon');
    return [el.getAttribute('tooltiptext'),getComputedStyle(icon).listStyleImage];`);
  const expected = active ? /JSON Pastel (actif|is active)/ : /Affichage par défaut|Default view/;
  await until(async () => {
    const data = await read();
    return expected.test(data[0]) && (active ? /\/favicon\.svg|data:image\//.test(data[1]) : data[1].includes('/icon.svg'));
  }, 'icône ' + expected);
  await context('content');
}
async function checkAutomatic(path, label, type) {
  const before = server.hits.get('/'+path) || 0;
  await navigate(path);
  if (label) {
    const state = label === 'JSON valide' ? 'valid' : 'invalid';
    assert.deepEqual(await until(viewer,path),[state,'automatic',type]);
    assert.equal(await js("return document.querySelectorAll('#json-pastel-viewer').length"),1);
    const raw = await js("return document.querySelector('pre').textContent");
    const failed = path === 'volumineux' || state === 'invalid';
    await switchFrame(0);
    assert.ok(await js("return document.querySelector('#json-input').value") === raw, 'Source préservée ' + path);
    assert.equal(await js("return document.querySelector('#source-panel').inert"),!failed);
    assert.equal(await js("return document.documentElement.dataset.theme"),'dark');
    assert.equal(await js("return !!document.querySelector('#workspace-fullscreen')"),false);
    assert.equal(await js("return document.querySelector('#format-status').className"),failed?'invalid':'valid');
    assert.ok(await js("return document.body.classList.contains('workspace-fullscreen')"));
    if (!failed) assert.ok(await js("return !!document.querySelector('#preview.graphic .graphic-root')"));
    if (path === 'invalide') {
      await until(() => js("return !document.querySelector('.source-error').hidden"),'repère dans la source');
      assert.equal(await js("return document.querySelector('.source-lines').textContent"),'1');
      await js("document.querySelector('#error-message button').focus()");
      await until(() => js("return ['.source-highlight','.source-error mark'].every(s => getComputedStyle(document.querySelector(s)).opacity === '1')"),'ligne et caractère en erreur');
      // The panel slides in from the left. Wait until its gutter is on screen.
      await until(() => js(`const marker = document.querySelector('.source-marker');
        const rect = marker.getBoundingClientRect();
        return marker.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));`),'triangle accessible');
      await click('.source-marker');
      assert.equal(await js("return document.activeElement.id"),'json-input');
      assert.equal(await js("return document.activeElement.selectionStart"),raw.indexOf('}'));
      assert.equal(await js("return document.activeElement.value"),raw);
      await click('#clear');
      assert.equal(await js("return document.querySelector('#json-input').value"),raw);
      const clear = await js(`
        const button = document.querySelector('#clear');
        const input = document.querySelector('#json-input');
        const hint = document.getElementById('toast').textContent;
        button.focus();
        const key = type => button.dispatchEvent(new KeyboardEvent(type,{key:' ',bubbles:true}));
        key('keydown');
        const ring = button.querySelector('rect').getAnimations()[0];
        const {delay,duration} = ring.effect.getTiming();
        ring.finish();
        key('keyup');
        return [hint === button.title,delay,duration,input.value,button.disabled,document.activeElement === input];
      `);
      assert.deepEqual(clear,[true,0,1000,'',true,true]);
      console.log('OK Effacer · clic sans effet sur la source, contour immédiat et maintien au clavier');
    }
    if (path === 'api/mission') {
      const levels = () => js("return ['#max-level','#depth-minus','#depth-plus'].map((s,i)=>i?document.querySelector(s).disabled:document.querySelector(s).value)");
      const crew = () => js("return document.querySelector('#preview').textContent.includes('Hana')");
      assert.deepEqual(await levels(),['2',false,true]);
      assert.equal(await crew(),true);
      await click('#depth-minus');
      await until(async () => !await crew(),'niveau 1 sans le détail de l’équipe');
      assert.deepEqual(await levels(),['1',true,false]);
      assert.equal(await js("return document.querySelectorAll('#preview .fold-count').length"),2);
      await click('#depth-plus');
      await until(crew,'équipe dépliée au niveau 2');
      assert.deepEqual(await levels(),['2',false,true]);
    }
    if (['nombre-json','objet-vide','tableau-vide'].includes(path)) {
      assert.equal(await js("return document.querySelector('#max-level').value"),'1');
      assert.ok(await js("return ['#max-level','#depth-minus','#depth-plus'].every(s=>document.querySelector(s).disabled)"));
    }
    if (path === 'exploration') {
      assert.equal(await js("return document.documentElement.lang"),lang);
      await checkUI();
    }
    await switchFrame(null);
  } else assert.equal(await viewer(),null);
  await toolbar(!!label);
  assert.equal(server.hits.get('/'+path),before+1);
  console.log('OK', path, path === 'volumineux' ? 'limite dépassée' : label || 'ignoré', '· une requête');
}
try {
  await context('chrome');
  await until(() => js("return window.gBrowser.selectedBrowser.currentURI.spec.endsWith('/options.html')"),'paramètres au premier plan');
  await context('content');
  const tabs = await send('WebDriver:GetWindowHandles');
  assert.equal(tabs.length,2);
  const [bench, settings] = tabs;
  await send('WebDriver:SwitchToWindow',{handle:settings});
  await until(() => js("return location.pathname === '/options.html' && document.querySelector('#toggle:enabled') !== null"),'premier usage');
  const detectionEnabled = () => js("return document.querySelector('section').dataset.enabled");
  lang = await js("return document.documentElement.lang");
  assert.ok(['fr','en'].includes(lang));
  if (process.argv.includes('--en')) assert.equal(lang,'en');
  if (process.argv.includes('--fr')) assert.equal(lang,'fr');
  console.log('Langue de l’extension',lang);
  const welcome = () => js("return !!document.querySelector('#welcome').offsetHeight");
  assert.equal(await welcome(),true);
  assert.ok(await js("return !!document.querySelector('#toggle.switch[aria-checked=false]:not(.primary)')"));
  assert.equal(await js("return document.getElementById('toggle').offsetHeight"),44);
  assert.ok(await js("return ['.site-footer','#contact','[data-msg=privacyLead]'].every(s=>!document.querySelector(s).offsetHeight)"));
  assert.equal(await js("return document.title"),french()?'Bienvenue dans JSON Pastel !':'Welcome to JSON Pastel!');
  assert.equal(await js("return document.querySelector('#welcome h1').textContent"),await js("return document.title"));
  assert.equal(await js("return document.querySelector('#keep-manual').innerText"),french()?'Garder le mode manuel':'Keep manual mode');
  assert.ok(await js("return document.querySelector('#theme-settings').inert && !document.querySelector('#permission').offsetHeight"));
  assert.ok(await js("return document.documentElement.scrollWidth <= innerWidth"));
  if (process.env.PASTEL_SCREENSHOT) {
    const {writeFile} = await import('node:fs/promises');
    const {value} = await send('WebDriver:TakeScreenshot',{full:true});
    await writeFile(process.env.PASTEL_SCREENSHOT.replace('.png','-first.png'),Buffer.from(value,'base64'));
  }
  assert.equal(await js("return document.querySelector('#hint').textContent.includes('Make it')"),false);
  assert.equal(await detectionEnabled(),'false');
  const accessGranted = () => js("return document.querySelector('section').dataset.allowed");
  assert.equal(await accessGranted(),'false');
  await click('#toggle');
  await context('chrome');
  await permission(false);
  await context('content');
  await until(() => js("return !!document.querySelector('#toggle:enabled')"),'retour aux paramètres après refus');
  assert.equal(await welcome(),false);
  assert.equal(await detectionEnabled(),'false');
  assert.equal(await accessGranted(),'false');
  assert.ok(await js("return !document.querySelector('#feedback').textContent && document.querySelector('#permission').offsetHeight > 0"));
  assert.equal(await js("return document.title"),french()?'Paramètres de JSON Pastel':'JSON Pastel settings');
  if (process.env.PASTEL_SCREENSHOT) {
    const {writeFile} = await import('node:fs/promises');
    const {value} = await send('WebDriver:TakeScreenshot',{full:true});
    await writeFile(process.env.PASTEL_SCREENSHOT.replace('.png','-declined.png'),Buffer.from(value,'base64'));
  }
  await click('#toggle');
  await context('chrome');
  await permission();
  await context('content');
  await until(async () => await detectionEnabled() === 'true','activation après refus');
  assert.equal(await welcome(),false);
  assert.equal(await js("return document.querySelector('main > h1').innerText"),french()?'Paramètres':'Settings');
  assert.ok(await js("return !document.querySelector('#theme-settings').inert && document.querySelector('#permission').offsetHeight > 0"));

  // Vérifier les droits de Firefox lui-même, y compris après réouverture de la popup.
  for (const active of [false,true,false,true]) {
    await send('WebDriver:SwitchToWindow',{handle:bench});
    await open();
    assert.equal(await popup("return document.querySelector('#auto').checked"),!active);
    await button('#auto');
    await close();
    await context('chrome');
    assert.ok(await js("return !document.querySelector('#addon-webext-permissions-notification')?.getBoundingClientRect().width"));
    await context('content');
    await send('WebDriver:SwitchToWindow',{handle:settings});
    assert.ok(await js("return window.browser.permissions.contains({origins:['http://*/*','https://*/*']})"));
    await until(async () => await detectionEnabled() === String(active),'synchronisation de la détection');
    assert.equal(await accessGranted(),'true');
  }
  console.log('OK deux cycles de détection depuis la popup sans retrait ni nouvelle demande');

  await click('#toggle');
  await until(async () => await detectionEnabled() === 'false','désactivation');
  assert.ok(await js("const h=document.querySelector('#hint').offsetHeight;return h > 0 && h < 25"));
  assert.equal(await accessGranted(),'true');
  assert.ok(await js("return document.querySelector('#toggle[aria-checked=false]:enabled:not(.primary)') !== null"));
  await click('#permission');
  await until(async () => await accessGranted() === 'false','retrait de l’accès');
  await click('#permission');
  await context('chrome');
  await permission();
  await context('content');
  await until(async () => await accessGranted() === 'true','accès seul');
  assert.equal(await detectionEnabled(),'false');
  await click('#permission');
  await until(async () => await accessGranted() === 'false','retrait avant test manuel');
  await send('WebDriver:CloseWindow');
  await send('WebDriver:SwitchToWindow',{handle:bench});
  assert.equal(await js("return location.href"),server.url);
  assert.equal(await js("return document.links.length"),cases.length);
  console.log('OK premier usage, refus, nouvel accord, retrait et retour aux scénarios');

  if (process.env.PASTEL_SCREENSHOT) {
    const {writeFile} = await import('node:fs/promises');
    const {value} = await send('WebDriver:TakeScreenshot',{full:true});
    await writeFile(process.env.PASTEL_SCREENSHOT, Buffer.from(value,'base64'));
  }
  await click('button[data-mode=ignore]');
  assert.equal(await js("return document.querySelectorAll('tr[data-mode]:not([hidden])').length"),cases.filter(c=>c[3]==='ignore').length);
  await click('button[data-mode=all]');
  await navigate('page.json');
  assert.equal(await open(),'other');
  assert.equal(await popup("return document.querySelector('#make').textContent"),'Make it Pastel!');
  for (let i=0;i<2;i++) {
    await button('#make');
    await until(()=>popup("return !document.querySelector('#make').disabled"),'nouvel essai');
    assert.equal(await popup("return document.querySelector('#why').textContent"),french()?'Pas de JSON par ici…':'No JSON here…');
  }
  await close();
  assert.equal(await viewer(),null);
  await open();
  assert.equal(await popup("return document.querySelector('#why').textContent"),french()?'Afficher le JSON dans cet onglet uniquement.':'Show JSON in this tab only.');
  await close();
  await navigate('texte');
  assert.equal(await open(),'other');
  assert.equal(await popup("return document.querySelector('#auto').checked"),false);
  assert.equal(await popup("return document.getElementById('why').hidden"),false);
  assert.deepEqual(await popup(`
    return ['#theme-toggle','#options','.choices','.choices span','.mode-graphic']
      .map(selector => document.querySelector(selector).offsetHeight);
  `),[32,32,38,32,14]);
  assert.equal(await popup("return document.querySelector('#session').textContent"),'0');
  const site = french() ? 'https://jsonpastel.net/fr/' : 'https://jsonpastel.net/';
  assert.deepEqual(await popup("return Array.from(document.links,a=>[a.href,a.target])"), [
    [site,'_blank'], [site,'_blank'], [site + 'about.html','_blank']
  ]);
  assert.ok(await popup("return !!document.querySelector('#theme-toggle + #options') && !document.querySelector('input[name=theme]')"));
  await snapshotPopup('off');
  assert.equal(await popup("return document.querySelector('#why').textContent"),french()?'Afficher le JSON dans cet onglet uniquement.':'Show JSON in this tab only.');
  assert.deepEqual(await popup("const css=getComputedStyle(document.querySelector('.switch'));return [css.height,css.paddingLeft,css.paddingRight]"),['44px','12px','12px']);
  await close();
  assert.equal(await viewer(),null);
  assert.equal(server.hits.get('/texte'),1);
  console.log('OK ouvrir la popup ne lance pas le visualiseur');
  await navigate('api/mission');
  assert.equal(await open(),'other');
  assert.ok(await popup("return !document.querySelector('#manual').hidden"));
  await button('#auto');
  await permission(false);
  await close();
  assert.equal(await js('return document.contentType'),'application/json');
  assert.equal(server.hits.get('/api/mission'),1);
  assert.equal(await open(),'other');
  await button('#auto');
  await permission();
  await close();
  assert.deepEqual(await until(viewer,'activation sur le lecteur natif'),['valid','automatic','application/json']);
  assert.equal(server.hits.get('/api/mission'),2);
  await toolbar(true);
  assert.equal(await open(),'valid');
  assert.equal(await popup("return document.querySelector('#auto').checked"),true);
  assert.equal(await popup("return document.getElementById('why').hidden"),true);
  assert.equal(await popup("return document.querySelector('#total').textContent"),'1');
  await cycleTheme('light');
  await delay(350);
  assert.equal(await popup("return document.documentElement.dataset.theme"),'light');
  await close();
  await switchFrame(0);
  assert.equal(await js('return document.documentElement.dataset.theme'),'light');
  await switchFrame(null);
  await open();
  await cycleTheme('system');
  await cycleTheme('dark');
  await close();
  console.log('OK lecteur natif · refus sans requête puis accord avec un rechargement');
  if (tls) {
    await navigate(tls.url);
    assert.deepEqual(await until(viewer,'HTTPS'),['valid','automatic','application/json']);
    assert.equal(tls.hits(),1);
    console.log('OK HTTPS · une requête');
  }
  const mime = 'application/json';
  for (const [path,type,,expected] of cases) {
    await checkAutomatic(path,expected === 'ignore' ? null : path === 'invalide' ? 'JSON invalide' : 'JSON valide',type);
    if (path === 'nombre') {
      assert.equal(await open(),'other');
      await close();
      assert.equal(await viewer(),null);
      assert.equal(await js("return document.body.innerText.trim()"),'42');
    }
  }
  await navigate('utf8');
  await until(viewer,'utf8');
  assert.match(await js("return document.querySelector('pre').textContent"),/🌔 Éclipse.*1234567890123456789012.*"clé":1,"clé":2/);
  const fetched = await js("return fetch('/api/mission').then(async r=>[r.headers.get('Content-Type'),(await r.json()).mission])");
  assert.deepEqual(fetched,[mime+'; charset=utf-8','Éclipse']);
  assert.equal(await open(),'valid');
  const total = String(2 + cases.filter(c=>c[3]==='view').length + Number(!!tls));
  assert.equal(await popup("return document.querySelector('#session').textContent"),total);
  assert.equal(await popup("return document.querySelector('#total').textContent"),total);
  await close();
  await open();
  assert.equal(await popup("return document.querySelector('#total').textContent"),total);
  await snapshotPopup('on');
  console.log('OK compteurs locaux sans double comptage');
  await button('label:has([value=colored])');
  await cycleTheme('light');
  await snapshotPopup('light');
  assert.equal(await popup("return document.documentElement.dataset.theme"),'light');
  await close();
  async function checkDefaults(view,theme) {
    await until(viewer,'visualiseur');
    await switchFrame(0);
    assert.equal(await js("return document.querySelector('input[name=preview-mode]:checked').value"),view);
    assert.equal(await js("return document.getElementById('settings-theme').value"),theme);
    assert.equal(await js("return document.documentElement.dataset.theme"),theme==='system' ?
      await js("return matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'") : theme);
    await switchFrame(null);
  }
  await checkDefaults('graphic','light');
  assert.equal(server.hits.get('/utf8'),2);
  await navigate('texte');
  await checkDefaults('colored','light');
  await open();
  assert.equal(await popup("return document.querySelector('input[name=view]:checked').value"),'colored');
  await button('label:has([value=raw])');
  await cycleTheme('system');
  await close();
  await checkDefaults('colored','system');
  await navigate('texte');
  await checkDefaults('raw','system');
  await open();
  await button('label:has([value=graphic])');
  await cycleTheme('dark');
  await close();
  await checkDefaults('raw','dark');
  await navigate('utf8');
  await checkDefaults('graphic','dark');
  await open();
  assert.equal(await popup("return document.querySelector('#total').textContent"),String(Number(total)+3));
  console.log('OK 3 modes différés et 3 thèmes appliqués sans rechargement');
  await button('#auto');
  await delay(400);
  await close();
  assert.deepEqual(await viewer(),['valid','automatic',mime]);
  await navigate('api/mission');
  assert.equal(await viewer(),null);
  assert.equal(await js('return document.contentType'),mime);
  await navigate('autre-site');
  assert.equal(await js('return document.contentType'),mime);
  if (tls) {
    await navigate(tls.url);
    assert.equal(await js('return document.contentType'),mime);
  }
  console.log('OK conservation du texte, fetch intact, arrêt automatique et retour au lecteur natif');
  await navigate('page.json');
  const before = server.hits.get('/page.json');
  assert.equal(await open(),'other');
  await button('#auto');
  await close();
  assert.equal(server.hits.get('/page.json'),before);
  assert.equal(await js('return document.contentType'),'text/html');
  await checkAutomatic('autre-site','JSON valide',mime);
  console.log('OK activation depuis une page HTML sans la recharger');
  const first = await send('WebDriver:GetWindowHandles');
  // Keep the original tab open while a second one inherits the new preferences.
  await switchFrame(0);
  const readStyle = () => js("return ['palette-hex','fontSize','lineHeight'].map(id=>document.getElementById(id).value).concat(document.getElementById('radial-gradients').checked)");
  async function resetSettings() {
    const before = await readStyle();
    await js("document.getElementById('reset-settings').click()");
    assert.deepEqual(await readStyle(), before);
    const timing = await js(`
      const button = document.getElementById('reset-settings');
      const hint = document.getElementById('toast').textContent;
      const key = type => button.dispatchEvent(new KeyboardEvent(type,{key:'Enter',bubbles:true}));
      key('keydown');
      const ring = button.querySelector('rect').getAnimations()[0];
      const {delay,duration} = ring.effect.getTiming();
      ring.finish();
      key('keyup');
      return [hint === button.title,delay,duration];
    `);
    assert.deepEqual(timing,[true,0,1000]);
  }
  const initialStyle = await readStyle();
  await js(`document.getElementById('palette-hex').value='#127AAC, #DDCC99';
    document.getElementById('apply-palette').click();
    const font=document.getElementById('fontSize');
    font.value='16';
    font.dispatchEvent(new Event('input',{bubbles:true}));
    document.getElementById('radial-gradients').click();`);
  const chosenStyle = await readStyle();
  assert.deepEqual(chosenStyle, ['#127AAC, #DDCC99','16', initialStyle[2], !initialStyle[3]]);
  const code = await js("return document.getElementById('config-code').value");
  await resetSettings();
  const editCode = value => js(`const field=document.getElementById('config-code');
    field.value=${JSON.stringify(value)};
    field.dispatchEvent(new Event('input',{bubbles:true}));
    return [field.value,document.getElementById('import-config').disabled,document.getElementById('restore-config').hidden];`);
  assert.deepEqual(await editCode(' jsonpastel.net/?view=r&fs=0#cfg=\t'+code+' '),[code,false,true]);
  assert.deepEqual(await editCode('!'),['!',true,false]);
  await js("document.getElementById('restore-config').click()");
  assert.equal(await js("return document.getElementById('config-code').value"),code);
  assert.deepEqual(await readStyle(),initialStyle);
  await js("document.getElementById('import-config').click()");
  assert.deepEqual(await readStyle(),chosenStyle);
  assert.equal(await js("return document.querySelector('.preview-modes input:checked').value"),'graphic');
  assert.equal(await js("return document.body.classList.contains('workspace-fullscreen') && document.getElementById('link-fullscreen').checked"),true);
  await switchFrame(null);
  const second = await send('WebDriver:NewWindow',{type:'tab'});
  await send('WebDriver:SwitchToWindow',{handle:second.handle});
  await navigate('nombre-json');
  await checkDefaults('graphic','dark');
  await switchFrame(0);
  assert.deepEqual(await readStyle(),chosenStyle);
  await resetSettings();
  assert.deepEqual(await readStyle(),initialStyle);
  await switchFrame(null);
  await navigate('nombre-json');
  await checkDefaults('graphic','dark');
  await switchFrame(0);
  assert.deepEqual(await readStyle(),initialStyle);
  await switchFrame(null);
  console.log('OK réglages graphiques mémorisés entre onglets et réinitialisation');

  await open();
  await cycleTheme('light');
  await close();
  await checkDefaults('graphic','light');
  await send('WebDriver:SwitchToWindow',{handle:first[0]});
  await checkDefaults('graphic','dark');
  await switchFrame(0);
  assert.deepEqual(await readStyle(),chosenStyle);
  // Restore the original tab before testing the stock icon in the options legend.
  await resetSettings();
  assert.deepEqual(await readStyle(),initialStyle);
  await switchFrame(null);
  await send('WebDriver:SwitchToWindow',{handle:second.handle});
  await send('WebDriver:CloseWindow');
  await send('WebDriver:SwitchToWindow',{handle:first[0]});
  console.log('OK thème limité au visualiseur de l’onglet actif');
  await open();
  const optionsAccent = await popup("return getComputedStyle(document.body).getPropertyValue('--accent')");
  await button('#options');
  await context('content');
  await delay(750);
  const next = await send('WebDriver:GetWindowHandles');
  const handle = next.find(h=>!first.includes(h));
  assert.ok(handle);
  await send('WebDriver:SwitchToWindow',{handle});
  assert.equal(await js("return location.pathname"),'/options.html');
  assert.equal(await welcome(),false);
  assert.deepEqual(await js(`
    const footer = document.querySelector('.site-footer');
    return [...footer.querySelectorAll('a')].map(a => [
      a.href, a.getAttribute('aria-label') || a.querySelector('[data-msg]').textContent,
      a.target, a.offsetHeight >= 44
    ]);
  `), [
    [site, french() ? 'Ouvrir JSON Pastel' : 'Open JSON Pastel', '_blank', true],
    [site + 'about.html', french() ? 'À propos' : 'About', '_blank', true],
    ['https://www.buymeacoffee.com/cohuRTXFE', french() ? 'M’offrir un café' : 'Buy me a coffee', '_blank', true]
  ]);
  assert.ok(await js("const img=document.querySelector('#site img'); return img.decode().then(()=>img.width===20 && img.height===20)"));
  assert.deepEqual(await js(`
    const home = document.querySelector('.home-logo');
    const contact = document.getElementById('contact');
    return [home.href, home.target, contact.href, contact.target, contact.rel,
            contact.querySelector('[data-msg]').textContent, contact.offsetHeight >= 44];
  `), [
    site, '_blank', site + (french() ? 'about.html#contact' : 'about.html?lang=en#contact'),
    '_blank', 'noopener noreferrer', french() ? 'Donner mon avis' : 'Share feedback', true
  ]);
  assert.ok(await js(`
    return ['privacyLead','privacyText','privacyUsage','feedbackInvite'].every(key => {
      const el = document.querySelector('[data-msg=' + key + ']');
      return el.offsetHeight && el.textContent.trim() && !el.textContent.includes('Firefox');
    });
  `));
  const legend = await js(`
    const icons = Array.from(document.querySelectorAll('.icons img'));
    return Promise.all(icons.map(async img => {
      await img.decode();
      return [img.parentElement.textContent.trim(), img.getAttribute('src'), img.width, img.height];
    }));`);
  assert.deepEqual(legend, [
    [french() ? 'Affichage par défaut' : 'Default view','icon.svg',34,34],
    [french() ? 'JSON Pastel actif' : 'JSON Pastel active','favicon.svg',34,34]
  ]);
  assert.equal(await js("return getComputedStyle(document.body).getPropertyValue('--accent')"),optionsAccent);
  assert.deepEqual(await js(`
    return ['.choices','.choices span','#toggle'].map(selector=>document.querySelector(selector).offsetHeight);
  `),[44,38,44]);
  await toolbar(false);
  await send('WebDriver:SwitchToWindow',{handle:first[0]});
  await toolbar(true);
  await send('WebDriver:SwitchToWindow',{handle});
  await toolbar(false);
  console.log('OK icône et infobulle propres à chaque onglet');
  if (process.env.PASTEL_SCREENSHOT) {
    const {writeFile} = await import('node:fs/promises');
    const {value} = await send('WebDriver:TakeScreenshot',{full:true});
    await writeFile(process.env.PASTEL_SCREENSHOT.replace('.png','-options.png'),Buffer.from(value,'base64'));
  }
  assert.equal(await js("return document.querySelector('input[name=theme]:checked').value"),'light');
  for (const theme of ['system','light','dark']) {
    await click('label:has([value='+theme+'])');
    await until(()=>js("return window.browser.storage.local.get('theme').then(v=>v.theme==='"+theme+"')"),theme);
    assert.equal(await js("return document.documentElement.dataset.theme"),theme);
  }
  if (process.env.PASTEL_SCREENSHOT) {
    const {writeFile} = await import('node:fs/promises');
    const id = Object.values(await find('.icons'))[0];
    const {value} = await send('WebDriver:TakeScreenshot',{id,scroll:true});
    await writeFile(process.env.PASTEL_SCREENSHOT.replace('.png','-legend.png'),Buffer.from(value,'base64'));
  }
  await open();
  assert.equal(await popup("return document.documentElement.dataset.theme"),'dark');
  await cycleTheme('light');
  await close();
  assert.equal(await js("return document.querySelector('input[name=theme]:checked').value"),'light');
  console.log('OK bouton du thème et trois choix synchronisés avec les paramètres');
  await click('#toggle');
  await until(()=>js("return document.querySelector('section').dataset.enabled==='false'"),'désactivation depuis les paramètres');
  assert.equal(await accessGranted(),'true');
  await click('#toggle');
  await until(async () => await detectionEnabled()==='true','activation depuis les paramètres');
  console.log('OK page de paramètres, désactivation et réactivation');
  // Simuler le renouvellement de session dans ce profil jetable.
  await js("return window.browser.storage.session.remove('enhanced')");
  await open();
  assert.equal(await popup("return document.querySelector('#session').textContent"),'0');
  // Three view checks, one HTML-to-JSON navigation and two loads around the reset.
  assert.equal(await popup("return document.querySelector('#total').textContent"),String(Number(total)+6));
  await close();
  console.log('OK total local conservé après remise à zéro de la session');
  await click('#toggle');
  await until(async () => await detectionEnabled()==='false','mode manuel avec accès global');
  await send('WebDriver:SwitchToWindow',{handle:first[0]});
  await navigate('api/mission');
  const visitsWithAccess = server.hits.get('/api/mission');
  await open();
  await checkReloadNotice(false);
  assert.equal(server.hits.get('/api/mission'),visitsWithAccess);
  await button('#make');
  await close();
  assert.deepEqual(await until(viewer,'activation ponctuelle avec accès global'),['valid','manual',mime]);
  assert.equal(server.hits.get('/api/mission'),visitsWithAccess+1);
  await send('WebDriver:SwitchToWindow',{handle});
  assert.equal(await detectionEnabled(),'false');
  assert.equal(await accessGranted(),'true');
  await click('#toggle');
  await until(async () => await detectionEnabled()==='true','réactivation avant retrait');
  await click('#permission');
  await until(async () => await accessGranted()==='false' && await detectionEnabled()==='false','retrait coupe la détection');
  await send('WebDriver:SwitchToWindow',{handle:first[0]});
  await navigate('texte');
  await open();
  await button('#make');
  await close();
  assert.deepEqual(await until(viewer,'activation manuelle'),['valid','manual','text/plain']);
  assert.equal(await open(),'valid');
  assert.equal(await popup("return document.querySelector('#auto').checked"),false);
  assert.equal(await popup("return document.querySelector('#make').hidden"),true);
  assert.equal(await popup("return document.querySelector('#session').textContent"),'2');
  await close();
  await navigate('api/mission');
  const visits = server.hits.get('/api/mission');
  await open();
  await checkReloadNotice(true);
  assert.equal(server.hits.get('/api/mission'),visits);
  await button('#make');
  await permission(false);
  await close();
  assert.equal(server.hits.get('/api/mission'),visits);
  assert.equal(await viewer(),null);
  await open();
  await button('#make');
  await permission();
  await close();
  assert.deepEqual(await until(viewer,'lecteur natif à la demande'),['valid','manual',mime]);
  assert.equal(server.hits.get('/api/mission'),visits+1);
  await send('WebDriver:SwitchToWindow',{handle});
  await until(()=>js("return window.browser.permissions.getAll().then(p=>p.origins.length===0)"),'retrait de l’accès temporaire');
  assert.equal(await detectionEnabled(),'false');
  await send('WebDriver:SwitchToWindow',{handle:first[0]});
  await navigate('api/mission');
  assert.equal(await viewer(),null);
  console.log('OK mode manuel texte et lecteur natif, aucun droit conservé');
  await send('WebDriver:DeleteSession');
  await delay(500);
  await send('WebDriver:NewSession',{});
  console.log('OK session de lancement');
} finally {
  tls?.close();
  server.close();
  await send('Marionette:Quit',{flags:['eForceQuit']}).catch(() => ff.stop());
  await ff.closed;
}

for (const action of ['manual','escape','cancel','accept']) await checkWelcomeExit(action);

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildFirefox } from './build.mjs';
import { freshConfig } from '../viewer/config.mjs';

test('Firefox remembers visual edits without document state or stale writes from another tab', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'json-pastel-settings-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  await buildFirefox(dir);
  const {renderSettings} = await import(pathToFileURL(join(dir,'render-settings.mjs')));
  const values = {theme:'light', view:'colored'};
  const storage = {
    get: async keys => Object.fromEntries(keys.map(k=>[k, structuredClone(values[k])])),
    set: async fields => Object.assign(values,structuredClone(fields))
  };
  const first = await renderSettings(storage);
  const other = await renderSettings(storage);
  const config = first.read().config;
  config.palette = ['#336699','#7733AA'];
  config.paletteMode = 'hybrid';
  config.syntax.dark.string = '#EBCDEA';
  config.radialGradients = false;
  config.shadowBlur = 20;
  config.collapsed = [['0.1',true]];
  config.maxLevel = 3;
  config.sourceHidden = true;
  config.themeMode = 'dark';
  await first.write(config);
  const stale = other.read().config;
  stale.fontSize = 21;
  stale.lineHeight = 24;
  await other.write(stale);
  assert.deepEqual(Object.keys(values).sort(),[
    'render.fontSize','render.palette','render.paletteMode','render.radialGradients',
    'render.shadowBlur','render.syntax','theme','view'
  ]);
  assert.equal(values.theme,'light');
  assert.equal(values.view,'colored');
  const reload = async () => (await renderSettings(storage)).read().config;
  assert.deepEqual(await reload(), {
    ...freshConfig(), palette:config.palette, paletteMode:'hybrid', syntax:config.syntax,
    shadowBlur:20, radialGradients:false, fontSize:21, lineHeight:24
  });
  values['render.palette'] = [['bad color']];
  const repaired = await reload();
  assert.deepEqual(repaired.palette,freshConfig().palette);
  assert.equal(repaired.shadowBlur,20);
  await other.write(freshConfig(),true,true);
  assert.deepEqual(await reload(), freshConfig());
});

import { launch } from './firefox.mjs';
import { serve } from './server.mjs';

const server = await serve();
try {
  console.log('JSON Pastel Extension · Firefox');
  console.log('Tests locaux', server.url);
  console.log('Ouverture du profil temporaire…');
  const ff = await launch();
  try {
    await ff.send('WebDriver:Navigate', {url:server.url});
    await ff.send('WebDriver:DeleteSession');
    ff.disconnect();
    console.log('Ouvre les réglages avec l’icône {} ou Alt + Maj + J.');
    console.log('Garde cette console ouverte. Ferme le Firefox de test pour terminer.');
  } catch (e) {
    ff.stop();
    throw e;
  } finally { await ff.closed; }
} finally { server.close(); }

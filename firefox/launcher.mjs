import { launch } from './firefox.mjs';
import { serve } from './server.mjs';

const server = await serve();
try {
  console.log('JSON Pastel Extension · Firefox');
  console.log('Tests locaux', server.url);
  console.log('Ouverture du profil temporaire…');
  const ff = await launch({ scenariosUrl: server.url });
  try {
    await ff.send('WebDriver:DeleteSession');
    ff.disconnect();
    console.log('Premier usage · Clique sur « Activer la détection automatique » pour afficher la demande de Firefox.');
    console.log('Les scénarios de test sont dans l’autre onglet.');
    console.log('Garde cette console ouverte. Ferme le Firefox de test pour terminer.');
  } catch (e) {
    ff.stop();
    throw e;
  } finally { await ff.closed; }
} finally { server.close(); }

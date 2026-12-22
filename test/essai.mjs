// Parcours complet sur le faux serveur. Voir le README pour le lancer.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
const URL_SITE = 'http://127.0.0.1:8080/';
const sortie = process.argv[2] || '.';
const journal = () => readFileSync(`${sortie}/ecritures.log`, 'utf8');
writeFileSync(`${sortie}/ecritures.log`, '');
writeFileSync(`${sortie}/joint.txt`, 'essai');
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM });
const page = await nav.newPage({ viewport: { width: 1300, height: 800 } });
page.setDefaultTimeout(10000);
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Voyages' : undefined));
const verifier = (ok, quoi) => { if (!ok) erreurs.push('échec : ' + quoi); };
const voir = (t) => page.getByText(t).first().waitFor();
const fait = async (motif) => { await page.waitForTimeout(400); verifier(journal().includes(motif), motif); };
const menu = (groupe, entree) => page.locator('#menu .groupe', { has: page.locator('.tete', { hasText: groupe }) }).locator(`[data-vue=${entree}]`);

async function entrer(identifiant, motdepasse) {
  await page.fill('[name=identifiant]', identifiant);
  await page.fill('[name=motdepasse]', motdepasse);
  await page.click('#entrer');
}
await page.goto(URL_SITE);
verifier(await page.locator('#entrer').isDisabled(), 'connexion bloquée sans « J’ai compris »');
await page.screenshot({ path: `${sortie}/1-accueil.png` });
await page.check('#compris');
await entrer('parent', 'faux');
await voir('incorrect');
await page.fill('[name=motdepasse]', 'essai&+"é');
await page.click('#entrer');
await page.getByLabel('2010').check();
await page.click('#verification button');

// Parents : chaque menu mène à un écran qui affiche quelque chose
await voir('Réunion le 14 janvier');
for (const [vue, attendu] of [['documents', 'Bulletin 1er trimestre'], ['coordonnees', 'parent@example.org'], ['inscription', 'Validé'], ['formulaires', 'Sortie au musée'], ['espaces', 'Chorale'], ['finances', 'Cantine décembre']]) {
  await menu('Menu parents', vue).click();
  await voir(attendu);
}
await menu('Menu parents', 'finances').click();
await voir('Débit');
await page.screenshot({ path: `${sortie}/11-finances.png`, fullPage: true });
await page.getByRole('button', { name: 'Vos factures' }).click();
await voir('Aucune facture.');
await menu('Menu parents', 'documents').click();
const [doc] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Bulletin 1er trimestre' }).click()]);
verifier(!!doc, 'document');
await menu('Menu parents', 'espaces').click();
await page.getByRole('button', { name: 'Chorale', exact: true }).click();
await voir('notes.txt');
await page.screenshot({ path: `${sortie}/7-espaces.png` });
await menu('Menu parents', 'messagerie').click();

// Messagerie des parents
await voir('Sortie du 14 janvier');
await voir('Cantine');
await page.getByText('Sortie du 14 janvier').click();
await voir('autorisation avant vendredi');
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'autorisation.pdf' }).click()]);
verifier(dl.suggestedFilename() === 'autorisation.pdf', 'pièce jointe');
await page.screenshot({ path: `${sortie}/2-messagerie.png` });
for (const [nom, motif] of [['Marquer lu', '"action":"marquerCommeLu","ids":[2]'], ['Marquer non lu', '"action":"marquerCommeNonLu","ids":[2]'], ['Archiver', '"action":"archiver","ids":[2]']]) {
  await page.getByLabel('Sélectionner : Réunion').check();
  await page.locator('.selection').getByRole('button', { name: nom, exact: true }).click();
  await fait(motif);
  await voir('Réunion parents');
}
await page.getByLabel('Sélectionner : Réunion').check();
await page.getByLabel('Déplacer vers').selectOption({ label: 'Cantine' });
await fait('"ids":["2:-1"],"anneeMessages":"","idClasseur":5');
await page.getByRole('button', { name: 'Cantine', exact: true }).click();
await voir('Menu de janvier');
await page.getByRole('button', { name: 'Renommer' }).click();
await fait('put /v3/messagerie/classeur/5.awp');
await page.getByRole('button', { name: 'Nouveau dossier' }).click();
await fait('post /v3/messagerie/classeurs.awp {"libelle":"Voyages"}');
await page.getByRole('button', { name: 'Envoyés' }).click();
await voir('Absence de lundi');
await page.getByRole('button', { name: 'Archivés' }).click();
await voir('Aucun message');
await page.getByRole('button', { name: 'Boîte de réception' }).click();
await page.getByLabel('Rechercher dans les messages').fill('réunion');
await page.getByRole('button', { name: 'Chercher', exact: true }).click();
await page.getByText('Sortie du 14 janvier').waitFor({ state: 'detached' });

// Nouveau message avec pièce jointe
await page.getByRole('button', { name: 'Nouveau message' }).click();
await page.getByRole('button', { name: 'Professeurs', exact: true }).click();
await page.getByRole('button', { name: /EXEMPLE/ }).click();
await page.getByLabel('Objet').fill('Rendez-vous');
await page.getByLabel('Message', { exact: true }).fill('Bonjour <b>Madame</b>');
await page.setInputFiles('.ecrire input[type=file]', `${sortie}/joint.txt`);
await page.screenshot({ path: `${sortie}/3-ecrire.png` });
await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
await voir('Message envoyé');
await fait('post /v3/familles/3/messages.awp {"message":{"subject":"Rendez-vous"');
verifier(journal().includes('"libelle":"joint.txt"') && journal().includes('"brouillon":false') && journal().includes('"type":"P"'), 'contenu envoyé');
// Brouillon repris puis supprimé
await page.getByRole('button', { name: 'Brouillons' }).click();
await page.getByText('À finir').click();
await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
await fait('"brouillon":true,"draftId":4,"id":4');
await page.getByLabel('Sélectionner : À finir').check();
await page.locator('.selection').getByRole('button', { name: 'Supprimer' }).click();
await fait('"action":"supprimer","ids":[4],"anneeMessages":"","idDossier":-5');
// Répondre
await page.getByRole('button', { name: 'Boîte de réception' }).click();
await page.getByText('Réunion parents').click();
await page.getByRole('button', { name: 'Répondre' }).click();
await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
await fait('"responseId":2');

// Les enfants
await page.locator('.tete', { hasText: 'Camille' }).click();
await voir('SIXIEME A');
await menu('Camille', 'messagerie').click();
await voir('Sortie du 14 janvier');
for (const [vue, attendu] of [['accueil', 'Réunion le 14 janvier'], ['carnet', 'Oubli de matériel'], ['viescolaire', 'Bus'], ['viedeclasse', 'Photo de classe'], ['manuels', 'Manuel de français'], ['formulaires', 'Sortie au musée'], ['cloud', 'notes.txt']]) {
  await menu('Camille', vue).click();
  await voir(attendu);
}
await page.getByRole('button', { name: '📁 Dossier' }).click();
await voir('exercice.pdf');
await page.screenshot({ path: `${sortie}/8-cloud.png` });
await menu('Camille', 'edt').click();
await page.locator('.horaire').waitFor();
await page.screenshot({ path: `${sortie}/4-edt.png` });
await menu('Camille', 'notes').click();
await voir('Moyenne générale');
await page.getByRole('button', { name: 'Moyennes', exact: true }).click();
await voir('Appréciations');
await page.getByRole('button', { name: 'Graphiques' }).click();
await voir('Radar des moyennes');
await page.screenshot({ path: `${sortie}/9-graphiques.png`, fullPage: true });
await page.getByRole('button', { name: 'Compétences' }).click();
await voir('Aucune compétence évaluée');
await menu('Camille', 'viescolaire').click();
await page.screenshot({ path: `${sortie}/10-viescolaire.png`, fullPage: true });
await page.getByRole('button', { name: 'Autorisations annuelles' }).click();
await voir('Sortie libre');
await menu('Camille', 'devoirs').click();
await voir('MATHÉMATIQUES (contrôle)');
await page.screenshot({ path: `${sortie}/5-cahier.png` });
await page.locator('.ligne').first().click();
await voir('12 à 18');
await page.getByLabel('Effectué').check();
await fait('"idDevoirsEffectues":[55]');
verifier(await page.locator('.contenu img, .contenu script, .contenu a[href^=javascript]').count() === 0, 'HTML nettoyé');
await page.setViewportSize({ width: 620, height: 800 });
await menu('Camille', 'edt').click();
await page.locator('.horaire').waitFor();
await page.screenshot({ path: `${sortie}/6-etroit.png` });
verifier(await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length) === 0, 'rien dans le navigateur');
await page.click('#quitter');
verifier(await page.locator('#accueil').isVisible(), 'déconnexion');

// Contact : le courriel part vers un fichier, rien n'est envoyé.
await page.goto(URL_SITE + 'contact.php');
await page.fill('[name=mail]', 'parent@example.org');
await page.fill('[name=texte]', 'Essai : police plus grande ?');
await page.click('form button');
await voir('votre message est parti');
await nav.close();
console.log(erreurs.length ? erreurs.join('\n') : 'Tout passe.');
process.exit(erreurs.length ? 1 : 0);

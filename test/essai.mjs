// Parcours complet sur le faux serveur. Voir le README pour le lancer.
import { chromium } from 'playwright-core';
const URL_SITE = 'http://127.0.0.1:8080/';
const sortie = process.argv[2] || '.';
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM });
const page = await nav.newPage({ viewport: { width: 1200, height: 750 } });
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('dialog', (d) => { erreurs.push('boîte de dialogue : ' + d.message()); d.dismiss(); });
const verifier = (ok, quoi) => { if (!ok) erreurs.push('échec : ' + quoi); };
await page.goto(URL_SITE);
verifier(await page.locator('#entrer').isDisabled(), 'connexion bloquée sans « J’ai compris »');
await page.screenshot({ path: `${sortie}/1-accueil.png` });
await page.check('#compris');
await page.fill('[name=identifiant]', 'demo');
await page.fill('[name=motdepasse]', 'faux');
await page.click('#entrer');
await page.locator('#message:visible').waitFor();
verifier((await page.textContent('#message')).includes('incorrect'), 'mauvais mot de passe');
await page.fill('[name=motdepasse]', 'essai&+"é');
await page.click('#entrer');
await page.getByLabel('2010').check();
await page.click('#verification button');
await page.getByText('MATHÉMATIQUES (contrôle)').waitFor();
verifier(!(await page.getByText('ANGLAIS').count()), 'devoirs faits masqués');
await page.screenshot({ path: `${sortie}/2-devoirs.png` });
await page.locator('.ligne').first().click();
await page.getByText('12 à 18').waitFor();
verifier(await page.locator('.contenu img, .contenu script, .contenu a[href^=javascript]').count() === 0, 'HTML nettoyé');
for (const [vue, attendu, n] of [['edt', 'Semaine suivante', '3-edt'], ['notes', 'Moyenne générale', '4-notes'], ['messages', 'Réunion parents', '5-messages']]) {
  await page.click(`[data-vue=${vue}]`);
  await page.getByText(attendu).first().waitFor();
  await page.screenshot({ path: `${sortie}/${n}.png` });
}
await page.locator('.ligne').first().click();
await page.getByText('autorisation').waitFor();
await page.setViewportSize({ width: 390, height: 800 });
await page.click('[data-vue=devoirs]');
await page.getByText('MATHÉMATIQUES').first().waitFor();
await page.screenshot({ path: `${sortie}/6-etroit.png` });
verifier(await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length) === 0, 'rien dans le navigateur');
await page.setViewportSize({ width: 1200, height: 750 });
await page.click('[data-mode=fidele]');
for (const [vue, attendu, n] of [['devoirs', 'À venir', '7-fidele-cahier'], ['edt', 'Semaine suivante', '8-fidele-edt'], ['messages', 'Réunion parents', '9-fidele-messagerie']]) {
  await page.click(`[data-vue=${vue}]`);
  await page.getByText(attendu).first().waitFor();
  if (vue === 'edt') await page.locator('.horaire').waitFor();
  if (vue === 'messages') { await page.locator('.ligne').first().click(); await page.getByText('autorisation').waitFor(); }
  await page.screenshot({ path: `${sortie}/${n}.png` });
}
await page.click('#quitter');
verifier(await page.locator('#accueil').isVisible(), 'déconnexion');
verifier(await page.locator('#presentation').isHidden(), 'pas d’interrupteur avant connexion');
// Compte parent avec deux enfants.
await page.fill('[name=identifiant]', 'parent');
await page.fill('[name=motdepasse]', 'essai&+"é');
await page.click('#entrer');
await page.getByLabel('2010').check();
await page.click('#verification button');
await page.getByText('MATHÉMATIQUES (contrôle)').waitFor();
await page.selectOption('#eleve', { label: 'Sacha' });
await page.click('[data-vue=messages]');
await page.getByText('Réunion parents').waitFor();
// Contact : le courriel part vers un fichier (voir README), rien n'est envoyé.
await page.goto(URL_SITE + 'contact.php');
await page.screenshot({ path: `${sortie}/10-contact.png`, fullPage: true });
await page.fill('[name=mail]', 'parent@example.org');
await page.fill('[name=texte]', 'Essai : police plus grande ?');
await page.click('form button');
await page.getByText('votre message est parti').waitFor();
await nav.close();
console.log(erreurs.length ? erreurs.join('\n') : 'Tout passe.');
process.exit(erreurs.length ? 1 : 0);

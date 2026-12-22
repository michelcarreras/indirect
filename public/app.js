'use strict';
// Le jeton et les identifiants ne vivent que dans ces variables.
let jeton = '', compte = null, identifiants = null, vueActuelle = 'devoirs', tour = 0;
let fidele = false, mois = null, messageOuvert = null, montrerFaits = false, lundi = lundiDe(new Date()), periode = '';

const $ = (s) => document.querySelector(s);

// Tout texte venu d'École Directe passe par textContent.
function el(nom, attrs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.flat().filter((x) => x != null && x !== false));
  return e;
}

function b64(s) {
  if (!s) return '';
  try { return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0))); }
  catch { return s; }
}

// Le HTML des professeurs est reconstruit avec quelques balises seulement.
const BALISES = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'DIV', 'SPAN', 'TABLE', 'TBODY', 'TR', 'TD', 'TH', 'H3', 'H4', 'A', 'SUB', 'SUP']);
function riche(html) {
  const source = new DOMParser().parseFromString(html, 'text/html').body;
  const copier = (n) => {
    if (n.nodeType === 3) return n.textContent;
    if (n.nodeType !== 1 || ['SCRIPT', 'STYLE', 'TEMPLATE'].includes(n.tagName)) return null;
    const enfants = [...n.childNodes].map(copier);
    if (!BALISES.has(n.tagName)) return el('span', {}, enfants);
    const attrs = {};
    if (n.tagName === 'A' && /^(https?:|mailto:)/i.test(n.getAttribute('href') || '')) {
      Object.assign(attrs, { href: n.getAttribute('href'), target: '_blank', rel: 'noopener noreferrer' });
    }
    return el(n.tagName.toLowerCase(), attrs, enfants);
  };
  return el('div', { class: 'contenu' }, [...source.childNodes].map(copier));
}

function dire(texte) {
  $('#message').textContent = texte || '';
  $('#message').hidden = !texte;
  if (texte) setTimeout(() => dire(''), 8000);
}

async function relais(corps) {
  let r, j;
  try {
    r = await fetch('api.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Indirect': '1' }, body: JSON.stringify(corps) });
    j = await r.json();
  } catch { throw new Error('Le site ne répond pas.'); }
  if (!r.ok) {
    if (r.status === 401 && compte) deconnecter();
    throw new Error(j.erreur || 'Erreur.');
  }
  return j;
}

async function lire(action, plus = {}) {
  const j = await relais({ action, jeton, eleve: $('#eleve').value, ...plus });
  jeton = j.jeton;
  return j.data;
}

/* ---------- connexion ---------- */
$('#compris').onchange = (e) => { $('#entrer').disabled = !e.target.checked; };

async function connecter(fa) {
  const j = await relais({ action: 'connexion', ...identifiants, ...(fa && { fa }) });
  jeton = j.jeton;
  if (j.question !== undefined) {
    if (fa) throw new Error('La vérification a échoué.');
    $('#connexion').hidden = true;
    $('#verification').hidden = false;
    $('#question').textContent = b64(j.question);
    $('#choix').replaceChildren(...j.propositions.map((p) =>
      el('label', {}, el('input', { type: 'radio', name: 'choix', value: p, required: true }), ' ' + b64(p))));
    return;
  }
  compte = j;
  identifiants = null;
  $('#connexion').reset();
  $('#eleve').replaceChildren(...j.eleves.map((e) => el('option', { value: e.id }, e.prenom)));
  nommer();
  $('#accueil').hidden = true;
  $('#appli').hidden = $('#qui').hidden = false;
  ouvrir('devoirs');
}

async function envoyer(formulaire, travail) {
  const bouton = formulaire.querySelector('button');
  bouton.disabled = true;
  dire('');
  try { await travail(); } catch (e) { dire(e.message); revenirAuFormulaire(); }
  bouton.disabled = false;
}
function revenirAuFormulaire() { $('#connexion').hidden = false; $('#verification').hidden = true; }

$('#connexion').onsubmit = (e) => {
  e.preventDefault();
  if (!$('#compris').checked) return;
  identifiants = Object.fromEntries(new FormData(e.target));
  envoyer(e.target, () => connecter());
};
$('#verification').onsubmit = (e) => {
  e.preventDefault();
  const choix = new FormData(e.target).get('choix');
  envoyer(e.target, async () => {
    const fa = await relais({ action: 'qcm', jeton, choix });
    await connecter(fa);
    revenirAuFormulaire();
  });
};

function deconnecter() {
  jeton = ''; compte = null; identifiants = null; mois = messageOuvert = null; periode = ''; tour++;
  presenter('simple');
  $('#vue').replaceChildren();
  $('#choix').replaceChildren();
  $('#espace').replaceChildren();
  $('#eleve').replaceChildren();
  $('#appli').hidden = $('#qui').hidden = true;
  $('#accueil').hidden = false;
  revenirAuFormulaire();
}
$('#quitter').onclick = deconnecter;
$('#eleve').onchange = () => { nommer(); messageOuvert = null; ouvrir(vueActuelle === 'jour' ? 'devoirs' : vueActuelle === 'message' ? 'messages' : vueActuelle); };

function nommer() {
  const e = compte.eleves.find((x) => String(x.id) === $('#eleve').value) || compte.eleves[0];
  $('#eleve').hidden = compte.eleves.length < 2;
  $('#espace').replaceChildren(el('b', {}, compte.famille ? 'Mon espace Famille' : 'Mon espace Élève'), el('span', {}, e.prenom));
}

// Deux présentations des mêmes données. Le choix n'est pas enregistré.
function presenter(mode) {
  fidele = mode === 'fidele';
  document.body.classList.toggle('fidele', fidele);
  document.querySelectorAll('#presentation button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  const noms = fidele ? { devoirs: 'Cahier de textes', messages: 'Messagerie' } : { devoirs: 'Devoirs', messages: 'Messages' };
  for (const [vue, nom] of Object.entries(noms)) document.querySelector(`[data-vue=${vue}]`).textContent = nom;
}
document.querySelectorAll('#presentation button').forEach((b) => {
  b.onclick = () => { presenter(b.dataset.mode); ouvrir(vueActuelle); };
});
document.querySelectorAll('nav button').forEach((b) => { b.onclick = () => ouvrir(b.dataset.vue); });

async function ouvrir(vue, ...args) {
  vueActuelle = vue;
  const moi = ++tour;
  const rubrique = { jour: 'devoirs', message: 'messages' }[vue] || vue;
  document.querySelectorAll('nav button').forEach((b) => b.toggleAttribute('aria-current', b.dataset.vue === rubrique));
  $('#vue').replaceChildren(el('p', { class: 'petit' }, 'Chargement…'));
  try {
    const contenu = await VUES[vue](...args);
    if (moi === tour) $('#vue').replaceChildren(...contenu.filter(Boolean));
  } catch (e) {
    if (moi === tour && compte) { $('#vue').replaceChildren(); dire(e.message); }
  }
}

/* ---------- écrans ---------- */
const dateLongue = (d) => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function lundiDe(d) { const x = new Date(d); x.setHours(12); x.setDate(x.getDate() - ((x.getDay() + 6) % 7) + (x.getDay() === 0 ? 7 : 0)); return x; }
const titre = (t, ...outils) => el('div', { class: 'barre' }, el('h1', {}, t), ...outils);

const VUES = {
  async devoirs() {
    const data = await lire('devoirs');
    const lignes = Object.keys(data).sort().map((date) => {
      const liste = data[date].filter((d) => montrerFaits || !d.effectue);
      if (!liste.length) return null;
      return el('button', { class: 'ligne', onclick: () => ouvrir('jour', date) },
        el('b', {}, dateLongue(date)),
        el('span', {}, liste.map((d) => el('div', { class: d.effectue ? 'fait' : d.interrogation ? 'controle' : '' },
          d.matiere + (d.interrogation ? ' (contrôle)' : '')))));
    }).filter(Boolean);
    const faits = el('input', { type: 'checkbox', onchange: () => { montrerFaits = faits.checked; ouvrir('devoirs'); } });
    faits.checked = montrerFaits;
    const liste = lignes.length ? el('div', { class: 'liste' }, lignes) : el('p', {}, 'Rien à faire pour le moment.');
    return [titre(fidele ? 'Cahier de textes' : 'Devoirs', el('label', {}, faits, ' voir les devoirs faits')),
      fidele ? el('div', { class: 'deux' }, calendrier(data), el('div', {}, el('h2', {}, 'À venir'), liste)) : liste];
  },

  async jour(date) {
    const data = await lire('jour', { date });
    return [titre(dateLongue(date), el('button', { class: 'simple', onclick: () => ouvrir('devoirs') }, 'Retour')),
      ...(data.matieres || []).filter((m) => m.aFaire).map((m) => el('article', {},
        el('h3', {}, m.matiere, ' ', el('span', { class: 'petit' }, m.nomProf || '')),
        riche(b64(m.aFaire.contenu)),
        m.aFaire.documents?.length ? el('p', { class: 'petit' }, 'Pièces jointes, à télécharger sur le site officiel : ' + m.aFaire.documents.map((d) => d.libelle).join(', ')) : null))];
  },

  async edt() {
    const fin = new Date(lundi); fin.setDate(fin.getDate() + 5);
    const cours = await lire('edt', { debut: iso(lundi), fin: iso(fin) });
    const jours = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(lundi); d.setDate(d.getDate() + i);
      const duJour = cours.filter((c) => c.start_date.startsWith(iso(d))).sort((a, b) => a.start_date.localeCompare(b.start_date));
      if (i < 5 || duJour.length) jours.push({ date: iso(d), cours: duJour });
    }
    const aller = (n) => () => {
      if (n) { lundi = new Date(lundi); lundi.setDate(lundi.getDate() + n); } else lundi = lundiDe(new Date());
      ouvrir('edt');
    };
    return [titre('Emploi du temps',
      el('button', { class: 'simple', onclick: aller(-7) }, 'Semaine précédente'),
      el('button', { class: 'simple', onclick: aller(0) }, 'Aujourd’hui'),
      el('button', { class: 'simple', onclick: aller(7) }, 'Semaine suivante')),
      fidele ? grilleHoraire(jours) : listeSemaine(jours)];
  },

  async notes() {
    const data = await lire('notes');
    const periodes = (data.periodes || []).filter((p) => !p.annuel);
    const notes = data.notes || [];
    // Par défaut, la dernière période qui contient des notes.
    if (!periodes.some((p) => p.codePeriode === periode)) {
      periode = ([...periodes].reverse().find((p) => notes.some((n) => n.codePeriode === p.codePeriode)) || periodes[0])?.codePeriode;
    }
    const p = periodes.find((x) => x.codePeriode === periode);
    if (!p) return [titre('Notes'), el('p', {}, 'Pas encore de notes.')];
    const choix = el('select', { 'aria-label': 'Période', onchange: () => { periode = choix.value; ouvrir('notes'); } },
      periodes.map((x) => el('option', { value: x.codePeriode }, x.periode)));
    choix.value = periode;
    const ensemble = p.ensembleMatieres || {};
    const rangs = (ensemble.disciplines || []).filter((d) => !d.groupeMatiere).map((d) => el('tr', {},
      el('td', {}, d.discipline),
      el('td', {}, el('b', {}, d.moyenne || '')),
      el('td', {}, notes.filter((n) => n.codePeriode === periode && n.codeMatiere === d.codeMatiere && (n.codeSousMatiere || '') === (d.codeSousMatiere || ''))
        .map((n) => el('span', { class: 'n', title: `${n.devoir}, ${n.date}, coef. ${n.coef}` },
          n.valeur ? `${n.nonSignificatif ? '(' : ''}${n.valeur}/${n.noteSur}${n.nonSignificatif ? ')' : ''}` : 'évaluation')))));
    return [titre('Notes', choix),
      ensemble.moyenneGenerale ? el('p', {}, 'Moyenne générale : ', el('b', {}, ensemble.moyenneGenerale)) : null,
      el('table', {}, el('tr', {}, ['Matière', 'Moyenne', 'Notes'].map((t) => el('th', {}, t))), rangs)];
  },

  async messages() {
    const data = await lire('messages', { annee: compte.annee, famille: compte.famille });
    const recus = data.messages?.received || [];
    const lecture = el('article', { id: 'lecture' }, el('p', { class: 'petit' }, 'Choisissez un message.'));
    const liste = recus.length ? el('div', { class: 'liste' }, recus.map((m) =>
      el('button', { class: 'ligne', onclick: async () => {
        if (!fidele) return ouvrir('message', m.id);
        const demande = messageOuvert = m.id;
        try {
          const contenu = await unMessage(m.id);
          if (demande === messageOuvert) lecture.replaceChildren(el('h2', {}, contenu.sujet), ...contenu.corps.filter(Boolean));
        } catch (e) { dire(e.message); }
      } },
        el('span', {}, m.from?.name || '', el('div', { class: 'petit' }, (m.date || '').slice(0, 10).split('-').reverse().join('/'))),
        el(m.read ? 'span' : 'b', {}, m.subject || '(sans objet)')))) : el('p', {}, 'Aucun message reçu.');
    return [titre(fidele ? 'Messagerie' : 'Messages'), fidele ? el('div', { class: 'deux messagerie' }, liste, lecture) : liste];
  },

  async message(id) {
    const m = await unMessage(id);
    return [titre(m.sujet, el('button', { class: 'simple', onclick: () => ouvrir('messages') }, 'Retour')), ...m.corps];
  },
};

async function unMessage(id) {
  const m = await lire('message', { id: String(id), annee: compte.annee, famille: compte.famille });
  return {
    sujet: m.subject || '(sans objet)',
    corps: [el('p', { class: 'petit' }, m.from?.name || ''), riche(b64(m.content)),
      m.files?.length ? el('p', { class: 'petit' }, 'Pièces jointes, à télécharger sur le site officiel : ' + m.files.map((f) => f.libelle).join(', ')) : null],
  };
}

/* ---------- morceaux de présentation ---------- */
const couleur = (c) => (/^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#999999');

function blocCours(c) {
  const bloc = el('div', { class: 'cours' + (c.isAnnule ? ' annule' : '') },
    el('b', {}, c.matiere || c.text),
    el('span', {}, c.start_date.slice(11) + ' - ' + c.end_date.slice(11)),
    el('span', {}, [c.salle, c.prof].filter(Boolean).join(', ')),
    c.isAnnule ? el('b', {}, 'Annulé') : null);
  bloc.style.setProperty('--c', couleur(c));
  return bloc;
}

function listeSemaine(jours) {
  const grille = el('div', { class: 'semaine' }, jours.map((j) => el('div', {}, el('h3', {}, dateLongue(j.date)),
    j.cours.length ? j.cours.map(blocCours) : el('p', { class: 'petit' }, 'Pas de cours'))));
  grille.style.setProperty('--jours', jours.length);
  return grille;
}

// Comme l'original : les heures à gauche, chaque cours placé à sa hauteur.
function grilleHoraire(jours) {
  const minutes = (s) => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16));
  const tous = jours.flatMap((j) => j.cours);
  if (!tous.length) return el('p', {}, 'Pas de cours cette semaine.');
  const debut = Math.floor(Math.min(...tous.map((c) => minutes(c.start_date))) / 60) * 60;
  const fin = Math.ceil(Math.max(...tous.map((c) => minutes(c.end_date))) / 60) * 60;
  const px = 1.1;
  const colonne = (contenu) => {
    const corps = el('div', { class: 'corps' }, contenu);
    corps.style.height = (fin - debut) * px + 'px';
    return corps;
  };
  const heures = [];
  for (let m = debut; m < fin; m += 60) {
    const h = el('span', { class: 'heure' }, `${m / 60} h`);
    h.style.top = (m - debut) * px + 'px';
    heures.push(h);
  }
  const grille = el('div', { class: 'horaire' }, el('div', {}, el('h3', {}, '\u00a0'), colonne(heures)),
    jours.map((j) => el('div', {}, el('h3', {}, dateLongue(j.date)), colonne(j.cours.map((c) => {
      const bloc = blocCours(c);
      bloc.style.top = (minutes(c.start_date) - debut) * px + 'px';
      bloc.style.height = (minutes(c.end_date) - minutes(c.start_date)) * px - 2 + 'px';
      return bloc;
    })))));
  grille.style.setProperty('--jours', jours.length);
  return grille;
}

// Rouge : contrôle. Orange : devoir à faire. Vert : tout est fait.
function calendrier(data) {
  if (!mois) { mois = new Date(); mois.setDate(1); }
  const changer = (n) => () => { mois.setMonth(mois.getMonth() + n); ouvrir('devoirs'); };
  const cases = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => el('span', { class: 'petit' }, x));
  for (let i = 0; i < (mois.getDay() + 6) % 7; i++) cases.push(el('span'));
  const dernier = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate();
  for (let n = 1; n <= dernier; n++) {
    const date = iso(new Date(mois.getFullYear(), mois.getMonth(), n));
    const devoirs = data[date];
    const etat = !devoirs?.length ? '' : devoirs.some((d) => d.interrogation && !d.effectue) ? 'rouge' : devoirs.some((d) => !d.effectue) ? 'orange' : 'vert';
    cases.push(el('button', { class: etat, onclick: () => ouvrir('jour', date), 'aria-label': dateLongue(date) }, String(n)));
  }
  return el('div', { class: 'calendrier' },
    el('div', { class: 'barre' },
      el('button', { class: 'simple', onclick: changer(-1), 'aria-label': 'Mois précédent' }, '‹'),
      el('b', {}, mois.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })),
      el('button', { class: 'simple', onclick: changer(1), 'aria-label': 'Mois suivant' }, '›')),
    el('div', { class: 'jours' }, cases));
}

// Au bout de trente minutes sans rien faire, on oublie tout.
let veille;
for (const ev of ['click', 'keydown']) document.addEventListener(ev, () => {
  clearTimeout(veille);
  veille = setTimeout(() => compte && deconnecter(), 30 * 60000);
});

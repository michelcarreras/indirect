'use strict';
// Les autres menus. Les formats d'École Directe ne sont pas tous publiés :
// là où l'on ne sait pas, `fiche` affiche ce qui arrive, sans rien inventer.

const parents = () => qui === 'P';
const boiteCourante = () => (parents() ? { boite: 'familles', bid: String(compte.id), eleve: undefined } : { boite: 'eleves', bid: String(qui) });
const entete = (nom, ...plus) => titre(nom, parents() ? null : precision(), ...plus);
const vide = (t) => el('p', { class: 'petit' }, t);
const jourFr = (d) => String(d || '').slice(0, 10).replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$3/$2/$1');
const euros = (n) => (typeof n === 'number' ? n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }) : '');
const carte = (...c) => el('article', { class: 'carte' }, ...c);
const tableau = (lignes) => (lignes.length ? el('div', { class: 'liste' }, lignes) : null);
const rangee = (gauche, droite) => el('div', { class: 'rangee' }, el('span', {}, gauche), droite);
const fichier = (id, type, nom) => el('button', { class: 'lien', onclick: () => telecharger(id, type, nom) }, nom);
const texte64 = (s) => (s && /^[A-Za-z0-9+/=\s]+$/.test(s) && s.replace(/\s/g, '').length % 4 === 0 && s.length > 7 ? riche(b64(s)) : s ? riche(s) : null);

const TECHNIQUE = /^(id|uid|code|idLogin|token|photo|logo|couleur|color|html)$|^id[A-Z]|Id$|Token$/;
const libelle = (cle) => cle.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()).toLowerCase().replace(/^./, (c) => c.toUpperCase());
// Affichage lisible d'une réponse au format inconnu.
function fiche(v, profondeur = 0) {
  if (v == null || v === '' || profondeur > 4) return null;
  if (typeof v === 'boolean') return el('span', {}, v ? 'Oui' : 'Non');
  if (typeof v !== 'object') return el('span', {}, /^\d{4}-\d\d-\d\d/.test(v) ? jourFr(v) : String(v));
  if (Array.isArray(v)) {
    const l = v.map((x) => fiche(x, profondeur + 1)).filter(Boolean);
    return l.length ? el('div', {}, l.map((x) => carte(x))) : null;
  }
  const paires = Object.entries(v).filter(([k]) => !TECHNIQUE.test(k)).map(([k, x]) => {
    const rendu = /^(contenu|content|detail|resume)$/i.test(k) && typeof x === 'string' ? texte64(x) : fiche(x, profondeur + 1);
    return rendu ? [el('dt', {}, libelle(k)), el('dd', {}, rendu)] : null;
  }).filter(Boolean);
  return paires.length ? el('dl', { class: 'fiche' }, paires) : null;
}

VUES.accueil = async () => {
  const data = await lire('accueil', boiteCourante());
  const mots = data?.postits || [];
  return [entete('Accueil'), ...(mots.length ? mots.map((p) => carte(
    el('p', { class: 'petit' }, [p.dateDebut && jourFr(p.dateDebut), p.auteur && [p.auteur.prenom, p.auteur.nom].filter((x) => x && x !== '-').join(' ')].filter(Boolean).join(' · ')),
    texte64(p.contenu))) : [vide('Aucune annonce de l’établissement.')])];
};

// Sélecteur d'année, comme l'original : '' désigne l'année en cours.
function choixAnnee(valeur, changer) {
  const debut = Number((compte.annee || '').slice(0, 4)) || new Date().getFullYear();
  const s = el('select', { 'aria-label': 'Année', onchange: () => changer(s.value) },
    el('option', { value: '' }, `${debut}-${debut + 1} (en cours)`), [1, 2].map((i) => el('option', { value: `${debut - i}-${debut - i + 1}` }, `${debut - i}-${debut - i + 1}`)));
  s.value = valeur;
  return s;
}

const CATEGORIES = [['administratifs', 'Administratif'], ['viescolaire', 'Vie scolaire'], ['notes', 'Notes'], ['factures', 'Factures'], ['inscriptions', 'Inscription / Réinscription'], ['entreprises', 'Entreprises']];
VUES.documents = async (annee = '') => {
  const data = await lire('documents', { ...boiteCourante(), annee });
  const prenom = (id) => compte.eleves.find((e) => e.id === Number(id))?.prenom;
  const ligne = (d) => rangee(
    [el('button', { class: 'lien', onclick: () => telecharger(d.id, d.type || '', d.libelle || 'document', annee) }, d.libelle || 'Document'),
      d.signatureDemandee && !d.signature?.dateValidation ? el('b', { class: 'controle' }, ' à signer sur le site officiel') : null],
    el('span', { class: 'petit' }, d.signature?.dateValidation ? 'Signé le ' + jourFr(d.signature.dateValidation) : jourFr(d.date)));
  const blocs = CATEGORIES.flatMap(([cle, nom]) => {
    const liste = data?.[cle] || [];
    if (cle === 'entreprises' && !liste.length) return [];
    const groupes = new Map();
    for (const d of liste) {
      const pour = prenom(d.idEleve) ? 'Pour ' + prenom(d.idEleve) : 'Pour la famille';
      groupes.set(pour, [...(groupes.get(pour) || []), d]);
    }
    return [el('h2', {}, nom), ...(liste.length ? [...groupes].flatMap(([pour, l]) => [el('h3', {}, pour), tableau(l.map(ligne))]) : [vide('Aucun document')])];
  });
  return [entete('Documents', choixAnnee(annee, (a) => ouvrir('documents', qui, a))), ...blocs];
};

VUES.coordonnees = async () => {
  const data = await lire('coordonnees', boiteCourante());
  return [entete('Vos informations'), vide('Consultation seulement : pour les modifier, passez par le site officiel.'), fiche(data) || vide('Rien à afficher.')];
};

VUES.inscription = async () => {
  const data = await lire('inscription', boiteCourante());
  return [entete('Dossier d’inscription'), vide('Consultation seulement.'), fiche(data) || vide('Aucun dossier en cours.')];
};

VUES.formulaires = async () => {
  const data = await lire('formulaires', parents() ? boiteCourante() : {});
  const liste = Array.isArray(data) ? data : data?.forms || data?.sondages || data?.formulaires || [];
  return [entete('Formulaires & sondages'), vide('Les réponses se font sur le site officiel.'),
    ...(liste.length ? liste.map((f) => carte(el('h3', {}, f.titre || f.title || f.libelle || 'Sans titre'),
      el('p', { class: 'petit' }, [f.dateDebut && 'du ' + jourFr(f.dateDebut), f.dateFin && 'au ' + jourFr(f.dateFin),
        f.dateReponse || f.reponse?.date ? 'Répondu le ' + jourFr(f.dateReponse || f.reponse.date) : f.statut || f.status].filter(Boolean).join(' ')),
      f.description ? riche(f.description) : null)) : [vide('Aucun formulaire ni sondage.')])];
};

// Explorateur commun au cloud et aux espaces de travail.
function explorateur(genre, numero) {
  const zone = el('div', {});
  const pile = [];
  async function aller(noeud, chemin) {
    zone.replaceChildren(vide('Chargement…'));
    try {
      let n = noeud;
      if (!n || !n.children?.length) {
        const data = await lire('cloud', { genre, numero: String(numero), chemin });
        n = (Array.isArray(data) ? data[0] : data) || { children: [] };
      }
      pile.push({ n, chemin });
      dessiner();
    } catch (e) { zone.replaceChildren(vide(e.message)); }
  }
  function dessiner() {
    const { n } = pile[pile.length - 1];
    const lignes = (n.children || []).map((c) => {
      const nom = c.libelle || c.titre || 'Sans nom';
      const marque = `\\${genre}\\${numero}`;
      const dossier = Array.isArray(c.children) || c.type === 'folder';
      return rangee(dossier
        ? el('button', { class: 'lien', onclick: () => aller(c, String(c.id).slice(String(c.id).indexOf(marque) + marque.length)) }, '📁 ' + nom)
        : fichier(c.id, 'CLOUD', nom), el('span', { class: 'petit' }, jourFr(c.date)));
    });
    zone.replaceChildren(...[pile.length > 1 ? el('button', { class: 'simple', onclick: () => { pile.pop(); dessiner(); } }, 'Dossier précédent') : null,
      tableau(lignes) || vide('Dossier vide.')].filter(Boolean));
  }
  aller(null, '');
  return zone;
}

VUES.cloud = async () => [entete('Mon cloud'), vide('Consultation et téléchargement seulement.'), explorateur('E', qui)];

VUES.espaces = async () => {
  const data = await lire('espaces', boiteCourante());
  const liste = Array.isArray(data) ? data : data?.espaces || [];
  const contenu = el('div', {});
  return [entete('Espaces de travail'),
    ...(liste.length ? liste.map((e) => carte(el('button', { class: 'lien', onclick: () => contenu.replaceChildren(el('h2', {}, e.titre || e.libelle || 'Espace'), explorateur('W', e.id)) }, e.titre || e.libelle || 'Espace'),
      e.resume ? texte64(e.resume) : null)) : [vide('Aucun espace de travail.')]), contenu];
};

VUES.finances = async () => {
  const data = await lire('finances', boiteCourante());
  const comptes = data?.comptes || [];
  const ecritures = (liste) => tableau((liste || []).map((e) => rangee([jourFr(e.date), ' ', e.libelle || ''], el('span', { class: 'montant' }, euros(e.montant)))));
  return [entete('Situation financière'), vide('Les paiements se font sur le site officiel.'),
    ...(comptes.length ? comptes.flatMap((c) => [el('h2', {}, `${c.libelle || c.libelleCompte || c.codeCompte || 'Compte'} : ${euros(c.solde)}`),
      c.avenir?.length ? el('h3', {}, 'À venir') : null, ecritures(c.avenir), c.ecritures?.length ? el('h3', {}, 'Écritures') : null, ecritures(c.ecritures)]) : [vide('Aucun compte.')])];
};

VUES.carnet = async () => {
  const data = await lire('carnet');
  const liste = [...(data?.correspondances || [])].sort((a, b) => String(b.dateCreation).localeCompare(a.dateCreation));
  return [entete('Carnet de correspondance'), ...(liste.length ? liste.map((c) => carte(
    el('h3', {}, c.type || 'Communication'),
    el('p', { class: 'petit' }, [jourFr(c.dateCreation), [c.auteur?.prenom, c.auteur?.nom].filter(Boolean).join(' ')].filter(Boolean).join(' · ')),
    c.contenu ? texte64(c.contenu) : null,
    c.urlFichier ? fichier(c.urlFichier, 'CORRESPONDANCE', 'Voir le document') : null,
    c.isSignatureDemandee && !c.signature ? el('p', { class: 'controle' }, 'Signature demandée, à faire sur le site officiel.') : null)) : [vide('Aucune correspondance.')])];
};

VUES.viescolaire = async () => {
  const data = await lire('viescolaire');
  const propre = (t) => String(t || '').replace(/\n/g, ' ').trim();
  const bloc = (nom, liste, detail) => [el('h2', {}, nom), tableau((liste || []).map((a) => rangee(
    [el('b', {}, propre(a.displayDate || jourFr(a.date))), ' ', [a.typeElement || a.libelle, a.matiere, a.motif, a.par && 'par ' + a.par, a.commentaire].map(propre).filter(Boolean).join(' · ')], detail(a)))) || vide('Rien à signaler.')];
  return [entete('Vie scolaire'),
    ...bloc('Absences et retards', data?.absencesRetards, (a) => el('span', { class: a.justifie ? 'petit' : 'controle' }, a.justifie ? 'Justifié' : 'Non justifié')),
    ...bloc('Sanctions et encouragements', data?.sanctionsEncouragements, () => null),
    data?.dispenses?.length ? el('h2', {}, 'Dispenses') : null, data?.dispenses?.length ? fiche(data.dispenses) : null];
};

VUES.viedeclasse = async () => {
  const classe = eleveCourant()?.classe;
  if (!classe) return [entete('Vie de classe'), vide('Classe inconnue.')];
  const data = await lire('viedeclasse', { classe: String(classe) });
  return [entete('Vie de classe'), fiche(data) || vide('Rien pour le moment.')];
};

VUES.manuels = async () => {
  const data = await lire('manuels');
  const liste = Array.isArray(data) ? data : data?.manuels || [];
  return [entete('Manuels & ressources'), tableau(liste.map((m) => {
    const url = m.url || m.lienEleve || '';
    const nom = m.libelle || m.titre || m.nom || 'Manuel';
    return rangee(/^https?:\/\//i.test(url) ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, nom) : nom, el('span', { class: 'petit' }, m.editeur || ''));
  })) || vide('Aucun manuel numérique.')];
};

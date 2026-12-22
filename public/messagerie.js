'use strict';
// Dossiers fixes de l'original ; les classeurs personnels s'ajoutent après.
const FIXES = [['received', 'Boîte de réception'], ['sent', 'Envoyés'], ['draft', 'Brouillons'], ['archived', 'Archivés']];
let boiteOuverte = null;

VUES.messagerie = async () => {
  const boite = qui === 'P' ? { boite: 'familles', bid: String(compte.id) } : { boite: 'eleves', bid: String(qui) };
  const enfant = qui === 'P' ? null : eleveCourant();
  const etat = { genre: 'received', classeur: '0', page: 0, recherche: '', annee: '', nonLus: false, liste: [], classeurs: [], suite: false, choisis: new Set() };
  const moi = boiteOuverte = {};
  const demande = (action, plus = {}) => lire(action, { ...boite, annee: etat.annee, ...plus });

  const dossiers = el('div', { class: 'dossiers' });
  const outils = el('div', { class: 'selection barre' });
  const liste = el('div', { class: 'liste' });
  const lecture = el('article', { id: 'lecture' });
  const accueilLecture = () => lecture.replaceChildren(el('p', { class: 'petit' }, 'Choisissez un message.'));
  const essayer = async (travail) => { try { await travail(); } catch (e) { dire(e.message); } };

  async function charger(ajouter) {
    const jeton = etat.demande = {};
    if (!ajouter) { etat.page = 0; etat.choisis.clear(); liste.replaceChildren(el('p', { class: 'petit vide' }, 'Chargement…')); }
    const data = await demande('messages', { genre: etat.genre, classeur: etat.classeur, page: String(etat.page), recherche: etat.recherche });
    if (jeton !== etat.demande || moi !== boiteOuverte) return;
    const recus = data.messages?.[etat.genre === 'classeur' ? 'received' : etat.genre] || [];
    etat.liste = ajouter ? etat.liste.concat(recus) : recus;
    etat.suite = recus.length === 100;
    if (data.classeurs) etat.classeurs = data.classeurs;
    dessiner();
  }

  function dessiner() {
    const bouton = (genre, classeur, nom) => el('button', {
      class: 'dossier', 'aria-current': etat.genre === genre && etat.classeur === classeur ? 'true' : false,
      onclick: () => essayer(async () => { Object.assign(etat, { genre, classeur }); accueilLecture(); await charger(); }),
    }, nom);
    const courant = etat.classeurs.find((c) => String(c.id) === etat.classeur);
    dossiers.replaceChildren(
      ...FIXES.map(([g, nom]) => bouton(g, '0', nom)),
      ...etat.classeurs.map((c) => bouton('classeur', String(c.id), c.libelle)),
      el('button', { class: 'lien', onclick: () => dossier('creer') }, 'Nouveau dossier'),
      ...(courant ? [el('button', { class: 'lien', onclick: () => dossier('renommer', courant) }, 'Renommer'),
        el('button', { class: 'lien', onclick: () => dossier('supprimer', courant) }, 'Supprimer le dossier')] : []));
    dessinerListe();
  }

  const visibles = () => etat.liste.filter((m) => !etat.nonLus || !m.read);

  function dessinerListe() {
    const lignes = visibles().map((m) => {
      const coche = el('input', { type: 'checkbox', 'aria-label': 'Sélectionner : ' + (m.subject || ''), onchange: () => { etat.choisis[coche.checked ? 'add' : 'delete'](m.id); dessinerOutils(); } });
      coche.checked = etat.choisis.has(m.id);
      const autre = ['sent', 'draft'].includes(etat.genre) ? 'À : ' + (m.to || []).map((t) => t.name || t.nom).join(', ') : m.from?.name || '';
      return el('div', { class: 'message' + (m.read ? '' : ' non-lu') }, coche,
        el('button', { onclick: () => essayer(() => (etat.genre === 'draft' ? reprendre(m.id) : ouvrirMessage(m))) },
          el('span', { class: 'de' }, autre),
          el('span', { class: 'quand' }, (m.files?.length ? '📎 ' : '') + (m.date || '').slice(0, 16).replace(/^(\d+)-(\d+)-(\d+)/, '$3/$2')),
          el('span', { class: 'sujet' }, m.subject || '(sans objet)')));
    });
    liste.replaceChildren(...(lignes.length ? lignes : [el('p', { class: 'vide' }, 'Aucun message.')]),
      ...(etat.suite ? [el('button', { class: 'lien vide', onclick: () => essayer(async () => { etat.page++; await charger(true); }) }, 'Messages plus anciens')] : []));
    dessinerOutils();
  }

  function dessinerOutils() {
    const tout = el('input', { type: 'checkbox', onchange: () => {
      visibles().forEach((m) => etat.choisis[tout.checked ? 'add' : 'delete'](m.id)); dessinerListe();
    } });
    tout.checked = !!visibles().length && visibles().every((m) => etat.choisis.has(m.id));
    const nonLus = el('input', { type: 'checkbox', onchange: () => { etat.nonLus = nonLus.checked; dessinerListe(); } });
    nonLus.checked = etat.nonLus;
    const n = etat.choisis.size;
    const geste = (nom, ...suite) => el('button', { class: 'simple', onclick: () => agir([...etat.choisis], ...suite) }, nom);
    let actions = [];
    if (n && etat.genre === 'draft') actions = [geste('Supprimer', ['supprimer'])];
    else if (n) {
      const ranger = etat.genre === 'archived' ? geste('Désarchiver', ['desarchiver']) : geste('Archiver', ['archiver']);
      const vers = etat.classeurs.length ? el('select', { 'aria-label': 'Déplacer vers', onchange: (e) => e.target.value && agir([...etat.choisis], ['deplacer'], e.target.value) },
        el('option', { value: '' }, 'Déplacer vers…'), etat.genre === 'classeur' ? el('option', { value: '0' }, 'Boîte de réception') : null,
        etat.classeurs.map((c) => el('option', { value: String(c.id) }, c.libelle))) : null;
      actions = [geste('Marquer lu', ['marquerCommeLu']), geste('Marquer non lu', ['marquerCommeNonLu']), ranger,
        etat.genre === 'archived' ? null : geste('Marquer lu et archiver', ['marquerCommeLu', 'archiver']), vers];
    }
    outils.replaceChildren(...[el('label', {}, tout, n ? ` ${n} choisi${n > 1 ? 's' : ''}` : ' Tout'), el('label', {}, nonLus, ' Non lus seulement'), ...actions].filter(Boolean));
  }

  // Un geste après l'autre : au premier échec, la suite n'est pas faite.
  const agir = (ids, gestes, classeur) => essayer(async () => {
    if (gestes[0] === 'supprimer' && !confirm(`Supprimer ${ids.length} brouillon(s) ?`)) return;
    for (const g of gestes) await demande('marquer', { geste: g, ids, classeur });
    dire('C’est fait.', true);
    accueilLecture();
    await charger();
  });

  const dossier = (geste, courant) => essayer(async () => {
    let libelle;
    if (geste === 'supprimer') { if (!confirm(`Supprimer le dossier « ${courant.libelle} » ?`)) return; }
    else if (!(libelle = prompt('Nom du dossier', courant?.libelle || '')?.trim())) return;
    await demande('dossier', { geste, libelle, classeur: courant && String(courant.id) });
    if (geste === 'supprimer') Object.assign(etat, { genre: 'received', classeur: '0' });
    etat.classeurs = geste === 'supprimer' ? etat.classeurs.filter((c) => c.id !== courant.id) : etat.classeurs;
    await charger();
  });

  const contenuDe = (id) => demande('message', { id: String(id), mode: ['sent', 'draft'].includes(etat.genre) ? 'expediteur' : 'destinataire' });

  async function ouvrirMessage(m) {
    lecture.replaceChildren(el('p', { class: 'petit' }, 'Chargement…'));
    lecture.scrollIntoView({ block: 'nearest' });
    const d = await contenuDe(m.id);
    if (!m.read) { m.read = true; dessinerListe(); }
    const b = (nom, f) => el('button', { class: 'simple', onclick: () => essayer(f) }, nom);
    lecture.replaceChildren(el('h2', {}, d.subject || '(sans objet)'),
      el('p', { class: 'petit' }, 'De : ' + (d.from?.name || ''), el('br'), 'À : ' + (d.to || []).map((t) => t.name || t.nom).join(', '), el('br'), (d.date || '').replace(/^(\d+)-(\d+)-(\d+)/, '$3/$2/$1')),
      el('div', { class: 'barre' },
        etat.genre === 'sent' ? null : b('Répondre', () => ecrire({ reponseA: m.id, sujet: 'Re: ' + (d.subject || ''), destinataires: [destinataire(d.from)], citation: d })),
        b('Transférer', () => ecrire({ transfertDe: m.id, sujet: 'Tr: ' + (d.subject || ''), transferes: d.files || [], citation: d })),
        etat.genre === 'sent' ? null : b(etat.genre === 'archived' ? 'Désarchiver' : 'Archiver', () => agir([m.id], [etat.genre === 'archived' ? 'desarchiver' : 'archiver']))),
      piecesJointes(d.files, 'PIECE_JOINTE'),
      riche(b64(d.content)));
  }

  async function reprendre(id) {
    const d = await contenuDe(id);
    const texte = new DOMParser().parseFromString(b64(d.content).replace(/<(br|\/p|\/div)[^>]*>/gi, '\n$&'), 'text/html').body.textContent.trim();
    await ecrire({ brouillonId: id, reponseA: d.responseId, transfertDe: d.forwardId, sujet: d.subject, texte, transferes: d.files || [],
      destinataires: (d.to || []).map((t) => ({ ...destinataire(t), alreadySave: true, to_cc_cci: t.to_cc_cci || 'to' })) });
  }

  const destinataire = (p) => ({ id: p.id, type: String(p.role || p.type), civilite: p.civilite || '', nom: p.nom || p.name || '', prenom: p.prenom || '' });
  const nomDe = (p) => [p.civilite, p.prenom, p.nom].filter(Boolean).join(' ') || p.name || '';

  async function ecrire(depart = {}) {
    const choisis = [...(depart.destinataires || [])];
    const transferes = [...(depart.transferes || [])];
    const puces = el('div', { class: 'puces' });
    const dessinerPuces = () => puces.replaceChildren(...choisis.map((d, i) =>
      el('button', { type: 'button', class: 'simple', title: 'Retirer', onclick: () => { choisis.splice(i, 1); dessinerPuces(); } }, nomDe(d) + ' ×')));
    const annuaire = el('div', { class: 'annuaire' });
    const filtre = el('input', { type: 'search', placeholder: 'Chercher un destinataire', hidden: true });
    let contacts = [];
    const montrer = () => annuaire.replaceChildren(...contacts
      .filter((c) => (nomDe(c) + ' ' + c.detail).toLowerCase().includes(filtre.value.toLowerCase()))
      .map((c) => el('button', { type: 'button', class: 'lien', onclick: () => { if (!choisis.some((d) => d.id === c.id && d.type === c.type)) choisis.push(c.fiche); dessinerPuces(); } },
        nomDe(c), c.detail ? el('span', { class: 'petit' }, ' ' + c.detail) : null)));
    filtre.oninput = montrer;
    const carnet = (action, type, nom) => el('button', { type: 'button', class: 'simple', onclick: () => essayer(async () => {
      const enfants = enfant ? [enfant] : compte.eleves;
      const listes = action === 'professeurs'
        ? await Promise.all(enfants.map((e) => demande(action, { eleve: String(e.id), classe: String(e.classe) })))
        : [await demande(action)];
      const vus = new Map();
      for (const c of listes.flatMap((l) => l.contacts || [])) {
        const t = String(c.type || type);
        const matiere = (c.classes || []).map((x) => x.matiere).filter(Boolean)[0];
        vus.set(c.id, { id: c.id, type: t, civilite: c.civilite, nom: c.nom, prenom: c.prenom, detail: matiere || c.fonction?.libelle || '', fiche: { ...c, type: t, classe: undefined, classes: undefined } });
      }
      contacts = [...vus.values()];
      filtre.hidden = false;
      montrer();
      if (!contacts.length) annuaire.replaceChildren(el('p', { class: 'petit' }, 'Personne dans cette liste.'));
    }) }, nom);

    const sujet = el('input', { value: depart.sujet || '', maxlength: 300 });
    const texte = el('textarea', { rows: 10 });
    texte.value = depart.texte || '';
    const fichiers = el('input', { type: 'file', multiple: true });
    const joints = el('p', { class: 'pieces' });
    const dessinerJoints = () => joints.replaceChildren(...(transferes.length ? ['Déjà joints : ', ...transferes.map((f, i) =>
      el('button', { type: 'button', class: 'lien', title: 'Retirer', onclick: () => { transferes.splice(i, 1); dessinerJoints(); } }, f.libelle + ' ×'))] : []));
    const citation = depart.citation ? b64(depart.citation.content) : '';

    async function poster(brouillon, formulaire) {
      if (!sujet.value.trim()) return dire('Écrivez un objet.');
      if (!brouillon && !choisis.length) return dire('Choisissez un destinataire.');
      if (!brouillon && !confirm(`Envoyer « ${sujet.value} » à ${choisis.map(nomDe).join(', ')} ?`)) return;
      const boutons = formulaire.querySelectorAll('.envoi button');
      boutons.forEach((b) => { b.disabled = true; });
      try {
        const envoyes = [];
        for (const f of fichiers.files) {
          const corps = new FormData();
          corps.append('jeton', jeton);
          corps.append('file', f);
          const r = await reponseJson(await appeler({ headers: { 'X-Indirect': '1' }, body: corps }));
          jeton = r.jeton;
          if (!r.data.unc) throw new Error(`« ${f.name} » n’a pas été transmis. Rien n’est parti.`);
          envoyes.push({ id: '0', libelle: r.data.libelle || f.name, displayText: r.data.libelle || f.name, unc: r.data.unc });
        }
        const echapper = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const html = texte.value.split('\n').map((l) => `<p>${echapper(l) || '<br>'}</p>`).join('') + (citation ? '<p>---</p>' + citation : '');
        await demande('envoyer', { brouillon, sujet: sujet.value.trim(), contenu: enB64(html), destinataires: choisis, fichiers: envoyes, transferes,
          brouillonId: depart.brouillonId && String(depart.brouillonId), reponseA: depart.reponseA ? String(depart.reponseA) : undefined, transfertDe: depart.transfertDe ? String(depart.transfertDe) : undefined });
        dire(brouillon ? 'Brouillon enregistré.' : 'Message envoyé.', true);
        accueilLecture();
        await charger();
      } catch (e) { dire(e.message); boutons.forEach((b) => { b.disabled = false; }); }
    }

    const formulaire = el('form', { class: 'ecrire', onsubmit: (e) => e.preventDefault() },
      el('h2', {}, depart.brouillonId ? 'Brouillon' : 'Nouveau message'),
      el('div', { class: 'barre' }, 'À :', carnet('professeurs', 'P', 'Professeurs'), carnet('personnels', 'A', 'Personnels')),
      puces, filtre, annuaire,
      el('label', {}, 'Objet', sujet),
      el('label', {}, 'Message', texte),
      citation ? el('details', {}, el('summary', {}, 'Message d’origine, joint à la suite'), riche(citation)) : null,
      joints,
      el('label', {}, 'Joindre des fichiers (10 Mo au plus chacun)', fichiers),
      el('div', { class: 'barre envoi' },
        el('button', { type: 'button', onclick: () => poster(false, formulaire) }, 'Envoyer'),
        el('button', { type: 'button', class: 'simple', onclick: () => poster(true, formulaire) }, 'Enregistrer le brouillon'),
        el('button', { type: 'button', class: 'lien', onclick: accueilLecture }, 'Annuler')));
    dessinerPuces();
    dessinerJoints();
    lecture.replaceChildren(formulaire);
  }

  const chercher = el('input', { type: 'search', placeholder: 'Rechercher dans les messages', 'aria-label': 'Rechercher dans les messages' });
  const debut = Number((compte.annee || '').slice(0, 4)) || new Date().getFullYear();
  const annees = el('select', { 'aria-label': 'Année', onchange: () => essayer(async () => { etat.annee = annees.value; accueilLecture(); await charger(); }) },
    el('option', { value: '' }, `${debut}-${debut + 1} (en cours)`), [1, 2].map((i) => el('option', { value: `${debut - i}-${debut - i + 1}` }, `${debut - i}-${debut - i + 1}`)));
  const barre = el('form', { class: 'barre', onsubmit: (e) => { e.preventDefault(); essayer(async () => { etat.recherche = chercher.value.trim(); await charger(); }); } },
    el('h1', {}, 'Messagerie'), qui === 'P' ? null : precision(), annees, chercher,
    el('button', { class: 'simple' }, 'Chercher'),
    el('button', { type: 'button', class: 'simple', onclick: () => essayer(() => charger()) }, 'Rafraîchir'),
    el('button', { type: 'button', onclick: () => essayer(() => ecrire()) }, 'Nouveau message'));

  accueilLecture();
  await charger();
  return [barre, el('div', { class: 'messagerie' }, dossiers, el('div', {}, outils, liste), lecture)];
};

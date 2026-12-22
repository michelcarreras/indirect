<?php
// Faux École Directe, données inventées. Identifiant : demo / motdepasse : essai&+"é
header('Content-Type: application/json');
$chemin = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$d = json_decode($_POST['data'] ?? '{}', true) ?: [];
$r = function ($data, $code = 200) { echo json_encode(['code' => $code, 'token' => '', 'message' => '', 'data' => $data]); exit; };
$b = 'base64_encode';
$j = fn($n) => date('Y-m-d', strtotime("+$n day"));
$lundi = date('Y-m-d', strtotime('monday this week'));
if (str_ends_with($chemin, '/login.awp')) {
    if (isset($_GET['gtk'])) { setcookie('GTK', 'gtk-essai'); exit; }
    if (($_SERVER['HTTP_X_GTK'] ?? '') !== 'gtk-essai' || ($_COOKIE['GTK'] ?? '') !== 'gtk-essai') $r([], 505);
    if (!in_array($d['identifiant'] ?? '', ['demo', 'parent'], true) || ($d['motdepasse'] ?? '') !== 'essai&+"é') $r([], 505);
    header('X-Token: jeton-essai');
    if (!isset($d['fa'])) $r([], 250);
    if ($d['identifiant'] === 'parent') $r(['accounts' => [['id' => 3, 'typeCompte' => '1', 'prenom' => 'Claude', 'anneeScolaireCourante' => '2026-2027', 'main' => true, 'profile' => ['eleves' => [['id' => 7, 'prenom' => 'Camille', 'nom' => 'Essai', 'classe' => ['id' => 44, 'libelle' => 'SIXIEME A']], ['id' => 8, 'prenom' => 'Sacha', 'nom' => 'Essai']]]]]]);
    $r(['accounts' => [['id' => 7, 'typeCompte' => 'E', 'prenom' => 'Camille', 'anneeScolaireCourante' => '2026-2027', 'main' => true]]]);
}
if (($_SERVER['HTTP_X_TOKEN'] ?? '') !== 'jeton-essai') $r([], 520);
if (str_ends_with($chemin, '/doubleauth.awp')) {
    if ($_GET['verbe'] === 'get') $r(['question' => $b('Quelle est votre année de naissance ?'), 'propositions' => [$b('2010'), $b('2011')]]);
    $r(['cn' => $b('cn'), 'cv' => $b('cv')]);
}
if (str_ends_with($chemin, '/cahierdetexte.awp') && ($_GET['verbe'] ?? '') === 'put') { file_put_contents(getenv('JOURNAL') ?: '/dev/null', "put $chemin " . json_encode($d) . "\n", FILE_APPEND); $r([]); }
if (preg_match('#/cahierdetexte/\d{4}-\d\d-\d\d\.awp$#', $chemin)) $r(['matieres' => [['matiere' => 'FRANÇAIS', 'nomProf' => 'Mme Exemple', 'id' => 55, 'aFaire' => ['idDevoir' => 55, 'contenu' => $b('<p>Lire les pages <b>12 à 18</b>.<img src=x onerror=alert(1)><a href="javascript:alert(1)">lien</a><script>alert(1)</script></p>'), 'documents' => [['libelle' => 'fiche.pdf']]]]]]);
if (str_ends_with($chemin, '/cahierdetexte.awp')) $r([$j(1) => [['matiere' => 'FRANÇAIS', 'effectue' => false, 'interrogation' => false], ['matiere' => 'MATHÉMATIQUES', 'effectue' => false, 'interrogation' => true]], $j(3) => [['matiere' => 'ANGLAIS', 'effectue' => true, 'interrogation' => false]], $j(4) => [['matiere' => 'HISTOIRE-GÉOGRAPHIE', 'effectue' => false, 'interrogation' => false]]]);
if (str_ends_with($chemin, '/emploidutemps.awp')) {
    $c = [];
    foreach (range(0, 4) as $i) foreach ([['08', 'FRANÇAIS', '#e0a060'], ['09', 'MATHÉMATIQUES', '#6090d0'], ['10', 'ANGLAIS', '#60b080']] as [$h, $m, $col]) {
        $day = date('Y-m-d', strtotime("$lundi +$i day"));
        $c[] = ['matiere' => $m, 'start_date' => "$day $h:00", 'end_date' => "$day $h:55", 'salle' => 'B12', 'prof' => 'M. Exemple', 'color' => $col, 'isAnnule' => $i === 2 && $h === '09'];
    }
    $r($c);
}
if (str_ends_with($chemin, '/notes.awp')) $r(['periodes' => [['codePeriode' => 'A001', 'periode' => '1er trimestre', 'annuel' => false, 'ensembleMatieres' => ['moyenneGenerale' => '13,4', 'disciplines' => [['codeMatiere' => 'FR', 'discipline' => 'FRANÇAIS', 'moyenne' => '12,5', 'moyenneClasse' => '11,8', 'moyenneMin' => '6', 'moyenneMax' => '18'], ['codeMatiere' => 'MA', 'discipline' => 'MATHÉMATIQUES', 'moyenne' => '14,3', 'moyenneClasse' => '12,1', 'moyenneMin' => '5', 'moyenneMax' => '19'], ['codeMatiere' => 'AN', 'discipline' => 'ANGLAIS LV1', 'moyenne' => '16', 'moyenneClasse' => '13', 'moyenneMin' => '8', 'moyenneMax' => '19']]]]], 'notes' => [['codePeriode' => 'A001', 'codeMatiere' => 'FR', 'devoir' => 'Dictée', 'date' => '2026-11-03', 'coef' => '1', 'valeur' => '12,5', 'noteSur' => '20'], ['codePeriode' => 'A001', 'codeMatiere' => 'MA', 'devoir' => 'Calcul', 'date' => '2026-11-10', 'coef' => '1', 'valeur' => '15', 'noteSur' => '20'], ['codePeriode' => 'A001', 'codeMatiere' => 'MA', 'devoir' => 'Géométrie', 'date' => '2026-12-01', 'coef' => '2', 'valeur' => '14', 'noteSur' => '20']]]);
// Messagerie inventée. Chaque écriture est notée dans ecritures.log, que le test relit.
$noter = function () use ($chemin, $d) { file_put_contents(getenv('JOURNAL') ?: '/dev/null', ($_GET['verbe'] ?? '') . " $chemin " . json_encode($d, JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND); };
// Les autres menus
if (str_ends_with($chemin, '/timelineAccueilCommun.awp')) $r(['postits' => [['dateDebut' => '2026-12-18', 'contenu' => $b('<p>Réunion le 14 janvier.</p>'), 'auteur' => ['nom' => 'Direction']]]]);
if (str_ends_with($chemin, '/familledocuments.awp')) $r(['notes' => [['id' => 11, 'libelle' => 'Bulletin 1er trimestre', 'type' => 'Note', 'date' => '2026-12-17', 'idEleve' => 7]], 'factures' => []]);
if (str_ends_with($chemin, '/famillecoordonnees.awp')) $r(['responsable' => ['nom' => 'Essai', 'email' => 'parent@example.org', 'telMobile' => '0600000000', 'idPersonne' => 4]]);
if (str_ends_with($chemin, '/familleDossierInscription.awp')) $r(['etat' => 'Validé', 'isReinscription' => true]);
if (str_ends_with($chemin, '/edforms.awp')) { if ($_GET['verbe'] !== 'getlist') $r([], 404); $r([['titre' => 'Sortie au musée', 'dateFin' => '2027-01-10']]); }
if (str_ends_with($chemin, '/espacestravail.awp')) $r([['id' => 468, 'titre' => 'Chorale', 'resume' => $b('<p>Partitions</p>')]]);
if (preg_match('#/cloud/([EW])/(\d+)\.awp$#', $chemin, $m)) {
    $base = "\\0000\\{$m[1]}\\{$m[2]}";
    if (($_GET['idFolder'] ?? '') !== '') $r([['id' => $base . '\\Dossier', 'libelle' => 'Dossier', 'type' => 'folder', 'children' => [['id' => $base . '\\Dossier\\exercice.pdf', 'libelle' => 'exercice.pdf', 'type' => 'file']]]]);
    $r([['id' => $base, 'libelle' => 'Racine', 'children' => [['id' => $base . '\\Dossier', 'libelle' => 'Dossier', 'type' => 'folder', 'children' => []], ['id' => $base . '\\notes.txt', 'libelle' => 'notes.txt', 'type' => 'file']]]]);
}
if (str_ends_with($chemin, '/comptes/detail.awp')) $r(['comptes' => [['libelle' => 'Scolarité', 'solde' => -120.5, 'ecritures' => [['date' => '2026-12-01', 'libelle' => 'Cantine décembre', 'montant' => -120.5]]]]]);
if (str_ends_with($chemin, '/eleveCarnetCorrespondance.awp')) $r(['correspondances' => [['type' => 'Information', 'dateCreation' => '2026-12-10 09:00', 'auteur' => ['nom' => 'Exemple'], 'contenu' => $b('<p>Oubli de matériel.</p>')]]]);
if (str_ends_with($chemin, '/viescolaire.awp')) $r(['absencesRetards' => [['typeElement' => 'Retard', 'displayDate' => 'le 03/12', 'motif' => 'Bus', 'justifie' => true]], 'sanctionsEncouragements' => [['typeElement' => 'Félicitation', 'displayDate' => 'le 06/10', 'libelle' => 'Points positifs', 'par' => 'Mme Exemple']]]);
if (str_ends_with($chemin, '/autorisationsSortie.awp')) $r(['autorisations' => [['libelle' => 'Sortie libre', 'accord' => true]]]);
if (str_ends_with($chemin, '/viedelaclasse.awp')) $r(['actualites' => [['titre' => 'Photo de classe', 'date' => '2026-12-01']]]);
if (str_ends_with($chemin, '/manuelsNumeriques.awp')) $r([['libelle' => 'Manuel de français', 'url' => 'https://example.org/manuel']]);
if (str_ends_with($chemin, '/televersement.awp')) { $r(['unc' => 'tmp/' . $_FILES['file']['name'], 'libelle' => $_FILES['file']['name']]); }
if (str_ends_with($chemin, '/telechargement.awp')) { header('Content-Type: application/pdf'); echo 'contenu du fichier'; exit; }
if (str_contains($chemin, '/contacts/professeurs.awp')) $r(['contacts' => [['id' => 21, 'civilite' => 'Mme', 'nom' => 'EXEMPLE', 'prenom' => 'A.', 'classes' => [['matiere' => 'FRANÇAIS']]]]]);
if (str_contains($chemin, '/contacts/personnels.awp')) $r(['contacts' => [['id' => 31, 'civilite' => 'M.', 'nom' => 'MODELE', 'prenom' => 'B.', 'fonction' => ['libelle' => 'CPE']]]]);
if (str_contains($chemin, '/classeur')) { $noter(); $r(['id' => 5]); }
if (preg_match('#/messages/(\d+)\.awp$#', $chemin)) $r(['id' => 1, 'subject' => 'Sortie du 14 janvier', 'date' => '2026-12-18 10:00', 'from' => ['id' => 31, 'role' => 'A', 'name' => 'M. MODELE B.', 'nom' => 'MODELE'], 'to' => [['id' => 3, 'role' => '1', 'name' => 'Claude Essai']], 'content' => $b('<p>Bonjour,</p><p>Merci de rapporter l\'autorisation avant vendredi.</p>'), 'files' => [['id' => 90, 'libelle' => 'autorisation.pdf', 'type' => 'PIECE_JOINTE']]]);
if (str_ends_with($chemin, '/messages.awp')) {
    if (($_GET['verbe'] ?? '') !== 'get') { $noter(); $r([]); }
    $type = $_GET['typeRecuperation'];
    $m = fn($id, $sujet, $lu, $de = 'M. MODELE B.') => ['id' => $id, 'subject' => $sujet, 'from' => ['name' => $de], 'to' => [['name' => 'Claude Essai']], 'date' => '2026-12-18 10:00', 'read' => $lu, 'files' => $id === 1 ? [['id' => 90]] : []];
    $tous = ['received' => [$m(1, 'Sortie du 14 janvier', false), $m(2, 'Réunion parents-professeurs', true, 'Direction')], 'sent' => [$m(3, 'Absence de lundi', true)], 'draft' => [$m(4, 'À finir', true)], 'archived' => [], 'classeur' => []];
    if (($_GET['query'] ?? '') !== '') $tous['received'] = [$m(2, 'Réunion parents-professeurs', true, 'Direction')];
    if ($type === 'classeur') $r(['classeurs' => [['id' => 5, 'libelle' => 'Cantine']], 'messages' => ['received' => [$m(6, 'Menu de janvier', true)]]]);
    $r(['classeurs' => [['id' => 5, 'libelle' => 'Cantine']], 'messages' => [$type => $tous[$type]]]);
}
http_response_code(404); $r([], 404);

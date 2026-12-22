<?php
// Relais entre le navigateur et École Directe.
// Rien n'est écrit : ni session, ni fichier, ni base, ni journal applicatif.
// Le jeton de connexion repart vers le navigateur, qui le garde en mémoire.

declare(strict_types=1);
ini_set('display_errors', '0');
ini_set('log_errors', '0');

// Le relais s'annonce sous son propre nom : ni faux navigateur, ni faux Origin.
const AGENT = 'Indirect/0.1 (client non officiel)';
const VERSION_API = '4.104.3';
// true : le relais refuse tout, avant le moindre appel à École Directe.
// Pour rouvrir : mettre false ici et rétablir le formulaire dans index.html.
const SUSPENDU = true;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function repondre(array $r, int $statut = 200): never {
    http_response_code($statut);
    echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function refuser(string $message, int $statut = 400): never {
    repondre(['erreur' => $message], $statut);
}

$base = getenv('ED_API_BASE') ?: 'https://api.ecoledirecte.com/v3';
$local = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
$https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['SERVER_PORT'] ?? '') === '443';

if (SUSPENDU) refuser('La connexion par Indirect est suspendue.', 503);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') refuser('Méthode refusée.', 405);
if (!$https && !$local) refuser('Connexion non chiffrée refusée.', 403);
// Seules les pages de ce site peuvent utiliser le relais.
if (($_SERVER['HTTP_X_INDIRECT'] ?? '') !== '1') refuser('Appel refusé.', 403);
$origine = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origine !== '') {
    $p = parse_url($origine);
    $hote = ($p['host'] ?? '') . (isset($p['port']) ? ':' . $p['port'] : '');
    if ($hote !== ($_SERVER['HTTP_HOST'] ?? '')) refuser('Appel refusé.', 403);
}

// Une pièce jointe arrive en multipart : PHP la pose dans un fichier temporaire,
// effacé à la fin de la demande. Le reste arrive en JSON.
if (isset($_FILES['file'])) {
    $q = ['action' => 'televerser', 'jeton' => (string)($_POST['jeton'] ?? '')];
} else {
    $brut = file_get_contents('php://input', false, null, 0, 300000);
    $q = json_decode($brut ?: '', true);
}
if (!is_array($q)) refuser('Demande illisible.');

function texte(array $q, string $cle, int $max = 200): string {
    $v = $q[$cle] ?? null;
    if (!is_string($v) || $v === '' || strlen($v) > $max) refuser("Champ manquant : $cle.");
    return $v;
}
function motif(array $q, string $cle, string $regex): string {
    $v = (string)($q[$cle] ?? '');
    if (!preg_match($regex, $v)) refuser("Champ invalide : $cle.");
    return $v;
}

// Une seule poignée curl par demande : les cookies restent en mémoire.
$curl = curl_init();
curl_setopt_array($curl, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_COOKIEFILE => '',
    CURLOPT_TIMEOUT => 25,
    CURLOPT_USERAGENT => AGENT,
    CURLOPT_PROTOCOLS => CURLPROTO_HTTPS | ($local ? CURLPROTO_HTTP : 0),
]);

$etat = ['token' => '', 'tfa' => '', 'cookies' => []];
if (isset($q['jeton'])) {
    $lu = json_decode(base64_decode((string)$q['jeton'], true) ?: '', true);
    if (!is_array($lu)) refuser('Session illisible, reconnectez-vous.', 401);
    foreach (['token', 'tfa'] as $c) {
        $v = (string)($lu[$c] ?? '');
        if (preg_match('/[\r\n]/', $v)) refuser('Session illisible.', 401);
        $etat[$c] = $v;
    }
    foreach ((array)($lu['cookies'] ?? []) as $ligne) {
        // Format Netscape : sept champs séparés par des tabulations.
        if (is_string($ligne) && !preg_match('/[\r\n]/', $ligne) && substr_count($ligne, "\t") === 6) {
            curl_setopt($curl, CURLOPT_COOKIELIST, $ligne);
        }
    }
}

function appel(string $chemin, array $params, array|CURLFile|null $donnees, array $entetes = []): array {
    global $curl, $base, $etat;
    $recus = [];
    if ($etat['token'] !== '') $entetes[] = 'X-Token: ' . $etat['token'];
    if ($etat['tfa'] !== '') $entetes[] = '2FA-Token: ' . $etat['tfa'];
    curl_setopt($curl, CURLOPT_URL, $base . $chemin . '?' . http_build_query($params + ['v' => VERSION_API]));
    curl_setopt($curl, CURLOPT_HEADERFUNCTION, function ($c, $l) use (&$recus) {
        $p = explode(':', $l, 2);
        if (count($p) === 2) $recus[strtolower(trim($p[0]))] = trim($p[1]);
        return strlen($l);
    });
    if ($donnees === null) {
        curl_setopt($curl, CURLOPT_HTTPGET, true);
    } elseif ($donnees instanceof CURLFile) {
        curl_setopt($curl, CURLOPT_POSTFIELDS, ['file' => $donnees]);
    } else {
        $json = json_encode((object)$donnees, JSON_UNESCAPED_UNICODE);
        curl_setopt($curl, CURLOPT_POSTFIELDS, 'data=' . rawurlencode($json));
        $entetes[] = 'Content-Type: application/x-www-form-urlencoded';
    }
    curl_setopt($curl, CURLOPT_HTTPHEADER, $entetes);
    $corps = curl_exec($curl);
    if ($corps === false) refuser("École Directe ne répond pas.", 502);
    if (!empty($recus['x-token'])) $etat['token'] = $recus['x-token'];
    if (!empty($recus['2fa-token'])) $etat['tfa'] = $recus['2fa-token'];
    return [(int)curl_getinfo($curl, CURLINFO_RESPONSE_CODE), (string)$corps];
}

function lire(array $reponse): array {
    [$statut, $corps] = $reponse;
    $j = json_decode($corps, true);
    // Une page HTML ou un refus : on s'arrête là, sans essayer autre chose.
    if (!is_array($j)) refuser("École Directe a refusé la demande du relais (HTTP $statut).", 502);
    return $j;
}

function jeton(): string {
    global $curl, $etat;
    $etat['cookies'] = curl_getinfo($curl, CURLINFO_COOKIELIST) ?: [];
    return base64_encode(json_encode($etat));
}

function controler(array $j): array {
    $code = (int)($j['code'] ?? 0);
    if ($code === 200 || $code === 210) return (array)($j['data'] ?? []);
    if ($code === 520 || $code === 525) refuser('Session expirée, reconnectez-vous.', 401);
    refuser((string)($j['message'] ?? '') ?: "Erreur École Directe $code.", 502);
}

function connexion(array $q): never {
    global $curl;
    [$statut] = appel('/login.awp', ['gtk' => 1], null);
    $gtk = '';
    foreach (curl_getinfo($curl, CURLINFO_COOKIELIST) ?: [] as $ligne) {
        $c = explode("\t", $ligne);
        if (($c[5] ?? '') === 'GTK') $gtk = $c[6];
    }
    if ($gtk === '') refuser("École Directe a refusé la demande du relais (HTTP $statut).", 502);

    $donnees = [
        'identifiant' => texte($q, 'identifiant'),
        'motdepasse' => texte($q, 'motdepasse'),
        'isReLogin' => false,
        'uuid' => '',
    ];
    if (isset($q['fa'])) {
        $fa = ['cn' => texte((array)$q['fa'], 'cn', 500), 'cv' => texte((array)$q['fa'], 'cv', 500)];
        $donnees += $fa + ['fa' => [$fa]];
    }
    $j = lire(appel('/login.awp', [], $donnees, ["X-Gtk: $gtk"]));
    $code = (int)($j['code'] ?? 0);

    if ($code === 250) {
        $qcm = controler(lire(appel('/connexion/doubleauth.awp', ['verbe' => 'get'], [])));
        repondre(['question' => $qcm['question'] ?? '', 'propositions' => $qcm['propositions'] ?? [], 'jeton' => jeton()]);
    }
    if ($code === 505) refuser('Identifiant ou mot de passe incorrect.', 401);
    $data = controler($j);

    // On ne renvoie au navigateur que ce que les écrans utilisent.
    $compte = null;
    foreach ($data['accounts'] ?? [] as $a) {
        if ($compte === null || !empty($a['main'])) $compte = $a;
    }
    if (!$compte) refuser('Aucun compte trouvé.', 502);
    $eleve = ($compte['typeCompte'] ?? '') === 'E';
    $liste = $eleve ? [$compte] : ($compte['profile']['eleves'] ?? []);
    $eleves = array_values(array_map(fn($e) => [
        'id' => (int)$e['id'],
        'prenom' => $e['prenom'] ?? '',
        'nom' => $e['nom'] ?? '',
        'classe' => (int)($e['classe']['id'] ?? $e['profile']['classe']['id'] ?? 0),
        'libelleClasse' => $e['classe']['libelle'] ?? $e['profile']['classe']['libelle'] ?? '',
    ], $liste));
    if (!$eleves) refuser("Ce type de compte n'est pas encore pris en charge.", 501);
    repondre([
        'jeton' => jeton(),
        'prenom' => $compte['prenom'] ?? '',
        'id' => (int)$compte['id'],
        'famille' => $eleve ? 0 : (int)$compte['id'],
        'etablissement' => $compte['nomEtablissement'] ?? '',
        'annee' => $compte['anneeScolaireCourante'] ?? '',
        'eleves' => $eleves,
    ]);
}

$action = (string)($q['action'] ?? '');
if ($action === 'connexion') connexion($q);
if (!isset($q['jeton'])) refuser('Reconnectez-vous.', 401);

if ($action === 'qcm') {
    $d = controler(lire(appel('/connexion/doubleauth.awp', ['verbe' => 'post'], ['choix' => texte($q, 'choix', 1000)])));
    repondre(['cn' => $d['cn'] ?? '', 'cv' => $d['cv'] ?? '']);
}

// Liste fermée d'adresses : le relais n'en appelle aucune autre.
$id = fn() => motif($q, 'eleve', '/^\d{1,12}$/');
$num = fn(string $c) => motif($q, $c, '/^\d{1,12}$/');
$jour = fn(string $c) => motif($q, $c, '/^\d{4}-\d{2}-\d{2}$/');
$annee = fn() => motif($q, 'annee', '/^(\d{4}-\d{4})?$/');
$boite = fn() => '/' . motif($q, 'boite', '/^(eleves|familles)$/') . '/' . $num('bid');
$ids = function () use ($q): array {
    $l = array_values(array_filter((array)($q['ids'] ?? []), fn($v) => is_int($v) && $v > 0));
    if (!$l || count($l) > 200) refuser('Aucun message choisi.');
    return $l;
};
function repondreApres(array $reponse): never {
    $data = controler(lire($reponse));
    repondre(['data' => $data, 'jeton' => jeton()]);
}

if ($action === 'televerser') {
    $f = $_FILES['file'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK || $f['size'] > 10 * 1024 * 1024) refuser('Pièce jointe refusée (10 Mo au plus).');
    $nom = mb_substr(preg_replace('/[\x00-\x1f\/\\\\]+/', '_', (string)$f['name']), 0, 150);
    repondreApres(appel('/televersement.awp', ['verbe' => 'post'], new CURLFile($f['tmp_name'], 'application/octet-stream', $nom)));
}

if ($action === 'telecharger') {
    $params = [
        'verbe' => 'get',
        'fichierId' => motif($q, 'fichier', '/^[^\x00-\x1f]{1,300}$/u'),
        'leTypeDeFichier' => motif($q, 'type', '/^[A-Za-z0-9_]{1,40}$/'),
    ];
    $ancienne = motif($q, 'annee', '/^(\d{4}-\d{4})?$/');
    [$statut, $corps] = appel('/telechargement.awp', $params, ['forceDownload' => 0, 'archive' => $ancienne !== '', 'anneeArchive' => $ancienne]);
    $erreur = json_decode($corps, true);
    if ($statut !== 200 || (is_array($erreur) && isset($erreur['code']))) refuser('Fichier indisponible.', 502);
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment');
    echo $corps;
    exit;
}

// Cocher ou décocher un devoir
if ($action === 'cocher') {
    $n = (int)$num('devoir');
    $fait = !empty($q['fait']);
    repondreApres(appel("/Eleves/{$id()}/cahierdetexte.awp", ['verbe' => 'put'], ['idDevoirsEffectues' => $fait ? [$n] : [], 'idDevoirsNonEffectues' => $fait ? [] : [$n]]));
}

// Cloud d'un élève (E) ou espace de travail (W)
$nuage = fn() => '/cloud/' . motif($q, 'genre', '/^[EW]$/') . '/' . $num('numero') . '.awp';
$dossierCloud = function () use ($q): array {
    $d = (string)($q['chemin'] ?? '');
    if (strlen($d) > 600 || preg_match('/[\x00-\x1f]|\.\./', $d)) refuser('Dossier invalide.');
    return $d === '' ? [] : ['idFolder' => $d];
};

if ($action === 'marquer') {
    $geste = motif($q, 'geste', '/^(marquerCommeLu|marquerCommeNonLu|archiver|desarchiver|deplacer|supprimer)$/');
    $donnees = ['action' => $geste, 'ids' => $ids(), 'anneeMessages' => $annee()];
    if ($geste === 'deplacer') {
        $donnees['idClasseur'] = (int)$num('classeur');
        $donnees['ids'] = array_map(fn($i) => "$i:-1", $donnees['ids']);
    }
    if ($geste === 'supprimer') $donnees['idDossier'] = -5; // brouillons seulement
    repondreApres(appel($boite() . '/messages.awp', ['verbe' => 'put'], $donnees));
}

if ($action === 'dossier') {
    $geste = motif($q, 'geste', '/^(creer|renommer|supprimer)$/');
    if ($geste === 'creer') repondreApres(appel('/messagerie/classeurs.awp', ['verbe' => 'post'], ['libelle' => texte($q, 'libelle', 100)]));
    $n = (int)$num('classeur');
    if ($geste === 'supprimer') repondreApres(appel("/messagerie/classeur/$n.awp", ['verbe' => 'delete'], []));
    repondreApres(appel("/messagerie/classeur/$n.awp", ['verbe' => 'put'], ['id' => $n, 'type' => 'classeur', 'libelle' => texte($q, 'libelle', 100)]));
}

if ($action === 'envoyer') {
    $brouillon = !empty($q['brouillon']);
    $choisir = fn(array $source, array $cles) => array_intersect_key($source, array_flip($cles));
    $groupes = [];
    foreach ((array)($q['destinataires'] ?? []) as $d) {
        if (!is_array($d) || !preg_match('/^(P|A|E|T|W|1|2)$/', (string)($d['type'] ?? '')) || empty($d['id'])) refuser('Destinataire invalide.');
        $groupes[$d['type']][] = $choisir($d, ['id', 'type', 'civilite', 'nom', 'prenom', 'particule', 'sexe', 'matiere', 'fonction', 'classe', 'responsable', 'isPP', 'uniqID', 'alreadySave', 'to_cc_cci']) + ['to_cc_cci' => 'to', 'isSelected' => true];
    }
    if (!$groupes && !$brouillon) refuser('Choisissez au moins un destinataire.');
    $fichiers = fn(string $c) => array_values(array_map(fn($f) => $choisir((array)$f, ['id', 'libelle', 'displayText', 'unc', 'type', 'date', 'taille']), (array)($q[$c] ?? [])));
    $message = [
        'subject' => texte($q, 'sujet', 300),
        'content' => motif($q, 'contenu', '/^[A-Za-z0-9+\/=]*+$/'), // taille bornée par la lecture de la demande
        'groupesDestinataires' => array_map(fn($type, $l) => ['destinataires' => $l, 'selection' => ['type' => (string)$type]], array_keys($groupes), array_values($groupes)),
        'transfertFiles' => $fichiers('transferes'),
        'files' => array_merge($fichiers('fichiers'), $fichiers('transferes')),
        'date' => (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d H:i:s'),
        'read' => true,
        'from' => ['role' => motif($q, 'boite', '/^(eleves|familles)$/') === 'familles' ? '1' : 'E', 'id' => (int)$num('bid'), 'read' => true],
        'brouillon' => $brouillon,
    ];
    if (!empty($q['brouillonId'])) $message['id'] = $message['draftId'] = (int)$num('brouillonId');
    if (!empty($q['reponseA'])) $message['responseId'] = (int)$num('reponseA');
    if (!empty($q['transfertDe'])) $message['forwardId'] = (int)$num('transfertDe');
    repondreApres(appel($boite() . '/messages.awp', ['verbe' => 'post'], ['message' => $message, 'anneeMessages' => $annee()]));
}

[$chemin, $params, $donnees] = match ($action) {
    'devoirs' => ["/Eleves/{$id()}/cahierdetexte.awp", [], []],
    'jour' => ["/Eleves/{$id()}/cahierdetexte/{$jour('date')}.awp", [], []],
    'notes' => ["/eleves/{$id()}/notes.awp", [], ['anneeScolaire' => '']],
    'edt' => ["/E/{$id()}/emploidutemps.awp", [], ['dateDebut' => $jour('debut'), 'dateFin' => $jour('fin'), 'avecTrous' => false]],
    'messages' => [$boite() . '/messages.awp', [
        'force' => 'false', 'typeRecuperation' => motif($q, 'genre', '/^(received|sent|draft|archived|classeur)$/'),
        'idClasseur' => $num('classeur'), 'orderBy' => 'date', 'order' => 'desc',
        'query' => mb_substr((string)($q['recherche'] ?? ''), 0, 100), 'onlyRead' => '',
        'page' => $num('page'), 'itemsPerPage' => 100, 'getAll' => 0,
    ], ['anneeMessages' => $annee()]],
    'message' => [$boite() . '/messages/' . $num('id') . '.awp', ['mode' => motif($q, 'mode', '/^(destinataire|expediteur)$/')], ['anneeMessages' => $annee()]],
    'professeurs' => ['/messagerie/contacts/professeurs.awp', ['nom' => '', 'idEleve' => $id(), 'idClasse' => $num('classe')], []],
    'personnels' => ['/messagerie/contacts/personnels.awp', [], []],
    'accueil' => [motif($q, 'boite', '/^(eleves|familles)$/') === 'familles' ? '/1/' . $num('bid') . '/timelineAccueilCommun.awp' : '/E/' . $num('bid') . '/timelineAccueilCommun.awp', [], []],
    'documents' => ['/familledocuments.awp', ['archive' => $annee()], []],
    'coordonnees' => ['/famillecoordonnees.awp', [], []],
    'inscription' => ['/inscriptions/familleDossierInscription.awp', [], []],
    'formulaires' => ['/edforms.awp', [], empty($q['eleve']) ? [] : ['eleveId' => (int)$id()]],
    'espaces' => [(empty($q['eleve']) ? '/1/' . $num('bid') : '/E/' . $id()) . '/espacestravail.awp', ['typeModule' => 'espaceTravail'], []],
    'cloud' => [$nuage(), $dossierCloud(), []],
    'finances' => ['/comptes/detail.awp', [], []],
    'carnet' => ["/eleves/{$id()}/eleveCarnetCorrespondance.awp", [], []],
    'viescolaire' => ["/eleves/{$id()}/viescolaire.awp", [], []],
    'autorisations' => ["/eleves/{$id()}/niveaux/0/autorisationsSortie.awp", [], []],
    'viedeclasse' => ['/Classes/' . $num('classe') . '/viedelaclasse.awp', [], []],
    'manuels' => ["/Eleves/{$id()}/manuelsNumeriques.awp", [], []],
    default => refuser('Action inconnue.'),
};
repondreApres(appel($chemin, ['verbe' => $action === 'formulaires' ? 'getlist' : 'get'] + $params, $donnees));

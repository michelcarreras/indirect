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

$brut = file_get_contents('php://input', false, null, 0, 40000);
$q = json_decode($brut ?: '', true);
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

function appel(string $chemin, array $params, ?array $donnees, array $entetes = []): array {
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
    $eleves = array_values(array_map(fn($e) => ['id' => (int)$e['id'], 'prenom' => $e['prenom'] ?? ''], $liste));
    if (!$eleves) refuser("Ce type de compte n'est pas encore pris en charge.", 501);
    repondre([
        'jeton' => jeton(),
        'prenom' => $compte['prenom'] ?? '',
        'famille' => $eleve ? 0 : (int)$compte['id'],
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

// Liste fermée : le relais ne sait que lire ces adresses.
$id = fn() => motif($q, 'eleve', '/^\d{1,12}$/');
$jour = fn(string $c) => motif($q, $c, '/^\d{4}-\d{2}-\d{2}$/');
$annee = fn() => motif($q, 'annee', '/^(\d{4}-\d{4})?$/');
$boite = fn() => !empty($q['famille'])
    ? '/familles/' . motif($q, 'famille', '/^\d{1,12}$/')
    : '/eleves/' . $id();

[$chemin, $params, $donnees] = match ($action) {
    'devoirs' => ["/Eleves/{$id()}/cahierdetexte.awp", [], []],
    'jour' => ["/Eleves/{$id()}/cahierdetexte/{$jour('date')}.awp", [], []],
    'notes' => ["/eleves/{$id()}/notes.awp", [], ['anneeScolaire' => '']],
    'edt' => ["/E/{$id()}/emploidutemps.awp", [], ['dateDebut' => $jour('debut'), 'dateFin' => $jour('fin'), 'avecTrous' => false]],
    'messages' => [$boite() . '/messages.awp', ['force' => 'false', 'typeRecuperation' => 'received', 'idClasseur' => 0, 'orderBy' => 'date', 'order' => 'desc', 'query' => '', 'onlyRead' => '', 'page' => 0, 'itemsPerPage' => 100, 'getAll' => 0], ['anneeMessages' => $annee()]],
    'message' => [$boite() . '/messages/' . motif($q, 'id', '/^\d{1,12}$/') . '.awp', ['mode' => 'destinataire'], ['anneeMessages' => $annee()]],
    default => refuser('Action inconnue.'),
};
$data = controler(lire(appel($chemin, ['verbe' => 'get'] + $params, $donnees)));
repondre(['data' => $data, 'jeton' => jeton()]);

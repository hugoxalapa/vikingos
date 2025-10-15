<?php
// Scoreboard storage via MySQL (PDO).
// Supports:
//   GET  scores.php?action=list  -> { ok: true, scores: [ ... ] }
//   POST scores.php (JSON or form) -> { ok: true }

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
  http_response_code(204);
  exit;
}

function logmsg($msg){
  @error_log('[scores.php] ' . $msg);
}

function envv($key, $default = null){
  $v = getenv($key);
  return ($v === false || $v === null || $v === '') ? $default : $v;
}

function cfg($key, $default = null){
  static $cfg = null;
  if ($cfg === null) {
    $cfg = [];
    // Look for PHP config files that return an array
    foreach ([__DIR__ . DIRECTORY_SEPARATOR . 'config.php', __DIR__ . DIRECTORY_SEPARATOR . 'scores.config.php'] as $path) {
      if (is_file($path)) {
        $arr = @include $path;
        if (is_array($arr)) { $cfg = $arr; break; }
      }
    }
  }
  if (array_key_exists($key, $cfg)) { return $cfg[$key]; }
  return envv($key, $default);
}

function db(){
  static $pdo = null;
  if($pdo){ return $pdo; }
  $host = cfg('MYSQL_HOST', '127.0.0.1');
  $port = (int)cfg('MYSQL_PORT', '3306');
  $db   = cfg('MYSQL_DB', cfg('MYSQL_DATABASE', 'vikingos'));
  $user = cfg('MYSQL_USER', cfg('MYSQL_USERNAME', 'root'));
  $pass = cfg('MYSQL_PASSWORD', '');
  $charset = 'utf8mb4';
  $dsn = "mysql:host={$host};port={$port};dbname={$db};charset={$charset}";
  $opts = [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
  ];
  try {
    $pdo = new PDO($dsn, $user, $pass, $opts);
  } catch(Exception $e){
    logmsg('db_connect_error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([ 'ok' => false, 'error' => 'db_connect_error' ]);
    exit;
  }
  return $pdo;
}

function ensure_table($pdo){
  $table = cfg('MYSQL_TABLE', 'scores');
  $sql = "CREATE TABLE IF NOT EXISTS `{$table}` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(40) NOT NULL,
    `rival_name` VARCHAR(40) NOT NULL DEFAULT '',
    `player` INT NOT NULL,
    `rival` INT NOT NULL,
    `win` TINYINT(1) NOT NULL,
    `date` VARCHAR(40) NOT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_date` (`date`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;";
  try { $pdo->exec($sql); } catch(Exception $e){ logmsg('ensure_table_error: ' . $e->getMessage()); }
  return $table;
}

function parse_input(){
  $ct = isset($_SERVER['CONTENT_TYPE']) ? strtolower($_SERVER['CONTENT_TYPE']) : '';
  if (strpos($ct, 'application/json') !== false) {
    $raw = file_get_contents('php://input');
    logmsg('add_score: raw_len=' . strlen($raw));
    $data = json_decode($raw, true);
    if(!is_array($data)) { $data = []; }
  } else {
    $data = $_POST;
    if(!is_array($data)) { $data = []; }
  }
  return $data;
}

function list_scores_db(){
  $pdo = db();
  $table = ensure_table($pdo);
  try {
    $stmt = $pdo->prepare("SELECT name, rival_name, player, rival, win, `date` FROM `{$table}` ORDER BY id DESC LIMIT 50");
    $stmt->execute();
    $rows = $stmt->fetchAll();
    $out = [];
    foreach($rows as $r){
      $out[] = [
        'name' => (string)$r['name'],
        'rivalName' => (string)$r['rival_name'],
        'player' => (int)$r['player'],
        'rival' => (int)$r['rival'],
        'win' => (bool)$r['win'],
        'date' => (string)$r['date'],
      ];
    }
    echo json_encode([ 'ok' => true, 'scores' => $out ]);
  } catch(Exception $e){
    logmsg('list_scores_error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([ 'ok' => false, 'error' => 'db_query_error' ]);
  }
}

function add_score_db(){
  $pdo = db();
  $table = ensure_table($pdo);
  $data = parse_input();

  $name = isset($data['name']) ? substr((string)$data['name'], 0, 40) : 'Anónimo';
  $rivalName = isset($data['rivalName']) ? substr((string)$data['rivalName'], 0, 40) : '';
  $player = isset($data['player']) ? intval($data['player']) : 0;
  $rival = isset($data['rival']) ? intval($data['rival']) : 0;
  $win = !empty($data['win']) ? 1 : 0;
  $date = isset($data['date']) ? substr((string)$data['date'], 0, 40) : date('c');

  try {
    logmsg("insert_attempt name={$name} rivalName={$rivalName} player={$player} rival={$rival} win={$win} date={$date}");
    $stmt = $pdo->prepare("INSERT INTO `{$table}` (name, rival_name, player, rival, win, `date`) VALUES (?,?,?,?,?,?)");
    $stmt->execute([$name, $rivalName, $player, $rival, $win, $date]);
    $id = (int)$pdo->lastInsertId();
    logmsg("insert_ok id={$id}");
    echo json_encode([ 'ok' => true ]);
  } catch(Exception $e){
    logmsg('add_score_error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([ 'ok' => false, 'error' => 'db_insert_error' ]);
  }
}

$method = $_SERVER['REQUEST_METHOD'];
logmsg('entry: method=' . $method);
if($method === 'GET'){
  list_scores_db();
} elseif($method === 'POST'){
  add_score_db();
} else {
  http_response_code(405);
  echo json_encode([ 'ok' => false, 'error' => 'method_not_allowed' ]);
}

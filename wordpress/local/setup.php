<?php
// Cấu hình WordPress local dùng SQLite (chỉ để test 365home). Chạy: php setup.php
$site = __DIR__ . '/site';
$plugin = $site . '/wp-content/plugins/sqlite-database-integration';

// 1) SQLite drop-in
$db = file_get_contents($plugin . '/db.copy');
$db = str_replace(
    ['{SQLITE_IMPLEMENTATION_FOLDER_PATH}', '{SQLITE_PLUGIN}'],
    [str_replace('\\', '/', $plugin), 'sqlite-database-integration/load.php'],
    $db
);
file_put_contents($site . '/wp-content/db.php', $db);

// 2) wp-config.php
$salt = fn() => bin2hex(random_bytes(32));
$keys = '';
foreach (['AUTH_KEY', 'SECURE_AUTH_KEY', 'LOGGED_IN_KEY', 'NONCE_KEY', 'AUTH_SALT', 'SECURE_AUTH_SALT', 'LOGGED_IN_SALT', 'NONCE_SALT'] as $k) {
    $keys .= "define( '$k', '" . $salt() . "' );\n";
}
$config = <<<PHP
<?php
define( 'DB_NAME', 'wp' );
define( 'DB_USER', 'wp' );
define( 'DB_PASSWORD', '' );
define( 'DB_HOST', 'localhost' );
define( 'DB_CHARSET', 'utf8mb4' );
define( 'DB_COLLATE', '' );
define( 'DB_DIR', __DIR__ . '/wp-content/database/' );
define( 'DB_FILE', '.ht.sqlite' );
$keys
\$table_prefix = 'wp_';
define( 'WP_DEBUG', true );
define( 'WP_DEBUG_LOG', true );
define( 'WP_DEBUG_DISPLAY', false );
define( 'WP_ENVIRONMENT_TYPE', 'local' );
// 365home (Next.js) — giá trị được ghi bởi configure-next.php
if ( file_exists( __DIR__ . '/nextjs-config.php' ) ) { require __DIR__ . '/nextjs-config.php'; }
if ( ! defined( 'ABSPATH' ) ) { define( 'ABSPATH', __DIR__ . '/' ); }
require_once ABSPATH . 'wp-settings.php';
PHP;
file_put_contents($site . '/wp-config.php', $config);

// 3) Router cho php -S (permalink đẹp)
$router = <<<'PHP'
<?php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$file = __DIR__ . '/site' . $path;
if ($path !== '/' && file_exists($file) && !is_dir($file)) return false;
if (is_dir($file) && file_exists($file . '/index.php')) { chdir($file); require $file . '/index.php'; return; }
// Giống nginx/apache: front controller là /index.php (php -S đặt SCRIPT_NAME = đường dẫn file khi file không tồn tại)
$_SERVER['SCRIPT_NAME'] = $_SERVER['PHP_SELF'] = '/index.php';
$_SERVER['SCRIPT_FILENAME'] = __DIR__ . '/site/index.php';
unset($_SERVER['PATH_INFO'], $_SERVER['ORIG_PATH_INFO']); // nginx/apache không đặt PATH_INFO cho URL đẹp
chdir(__DIR__ . '/site');
require __DIR__ . '/site/index.php';
PHP;
file_put_contents(__DIR__ . '/router.php', $router);

echo "configured\n";

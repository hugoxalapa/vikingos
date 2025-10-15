Vikingos – Scores (MySQL)

This repo includes a simple PHP endpoint to store and list scores. It now uses MySQL (via PDO) instead of the old XML file.

Endpoint

- GET `scores.php?action=list` → `{ ok: true, scores: [...] }`
- POST `scores.php` (JSON or `application/x-www-form-urlencoded`) → `{ ok: true }`

Client config

- The frontend posts to `scores.php` by default (relative URL).
- To point to a different path/domain, define `window.SCORE_API_URL = 'https://yourdomain.com/path/scores.php'` before loading `game.js` in `index.html`.

MySQL Configuration

Set these environment variables in your web server (Apache/Nginx + PHP-FPM) or hosting panel:

- `MYSQL_HOST` (default `127.0.0.1`)
- `MYSQL_PORT` (default `3306`)
- `MYSQL_DB` or `MYSQL_DATABASE` (default `vikingos`)
- `MYSQL_USER` or `MYSQL_USERNAME` (default `root`)
- `MYSQL_PASSWORD` (default empty)
- `MYSQL_TABLE` (optional, default `scores`)

Schema

The table is auto-created on first request if not present. Equivalent SQL:

```
CREATE TABLE IF NOT EXISTS `scores` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(40) NOT NULL,
  `rival_name` VARCHAR(40) NOT NULL DEFAULT '',
  `player` INT NOT NULL,
  `rival` INT NOT NULL,
  `win` TINYINT(1) NOT NULL,
  `date` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_date` (`date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

Notes

- CORS is enabled for GET/POST/OPTIONS.
- Response format matches the client expectations (`rivalName` camelCase in JSON).
- Ensure `pdo_mysql` is enabled in PHP (`php -m | findstr pdo_mysql`).

Config file (cPanel)

If you can’t set environment variables in your hosting panel (e.g., cPanel), place a `config.php` next to `scores.php` with your DB credentials. Use the provided template `config.php.example`:

Example `config.php`:

```
<?php
return [
  'MYSQL_HOST' => 'localhost',
  'MYSQL_PORT' => 3306,
  'MYSQL_DATABASE' => 'vikingos',
  'MYSQL_USERNAME' => 'cpanel_user',
  'MYSQL_PASSWORD' => 'secret',
  'MYSQL_TABLE' => 'scores', // optional
];
```

Security tip: if possible, keep `config.php` outside the public web root. If it must live in the web root, leaving it as a `.php` file prevents accidental download because the server executes it (it’s not served as plain text).

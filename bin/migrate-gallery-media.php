<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once dirname(__DIR__) . '/src/Db.php';

$pdo = Db::pdo();
$pdo->exec("ALTER TABLE gallery ADD COLUMN IF NOT EXISTS mime_type TEXT CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp'))");
$pdo->exec('ALTER TABLE gallery ADD COLUMN IF NOT EXISTS image_data BYTEA');

$root = dirname(__DIR__) . '/public/uploads/';
$rows = Db::fetchRows('SELECT id, url FROM gallery ORDER BY id');
$stored = 0;
$missing = 0;
$update = $pdo->prepare(
    "UPDATE gallery SET url = :url, mime_type = COALESCE(mime_type, :mime),
        image_data = COALESCE(image_data, decode(:data, 'base64')) WHERE id = :id"
);

foreach ($rows as $row) {
    if (!preg_match('#^/uploads/([A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp))$#i', $row['url'], $match)) continue;
    $path = $root . basename($match[1]);
    if (!is_file($path)) { $missing++; continue; }

    $bytes = file_get_contents($path);
    $info = $bytes === false ? false : @getimagesizefromstring($bytes);
    $mime = $info['mime'] ?? '';
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) { $missing++; continue; }

    $pdo->beginTransaction();
    try {
        $update->execute([
            ':id' => $row['id'], ':mime' => $mime, ':data' => base64_encode($bytes),
            ':url' => '/api/publik/media/' . rawurlencode($row['id']),
        ]);
        $pdo->commit();
        $stored++;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

fwrite(STDOUT, sprintf("Galeri dipindahkan: %d; file lokal tidak ditemukan/valid: %d\n", $stored, $missing));
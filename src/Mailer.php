<?php
declare(strict_types=1);
require_once __DIR__ . '/DbConfig.php';

/**
 * Pengirim email sederhana.
 *   MAIL_DRIVER = smtp | mail | log   (default: smtp bila SMTP_HOST diisi, selain itu mail())
 *   SMTP_HOST, SMTP_PORT (587), SMTP_SECURE (tls|ssl|none), SMTP_USER, SMTP_PASS
 *   MAIL_FROM, MAIL_FROM_NAME
 * Driver "log" hanya menulis ke error_log (untuk development).
 */
final class Mailer
{
    public static function kirim(string $to, string $subject, string $html, string $text): bool
    {
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return false;

        $host = DbConfig::get('SMTP_HOST');
        $driver = strtolower(DbConfig::get('MAIL_DRIVER', $host !== '' ? 'smtp' : 'mail'));
        $from = DbConfig::get('MAIL_FROM', 'no-reply@localhost');
        $fromName = DbConfig::get('MAIL_FROM_NAME', 'SIMASIF Flamboyan Studio');

        if ($driver === 'log') {
            error_log("[Mailer:log] to=$to subject=$subject\n$text");
            return true;
        }

        $b = 'b' . bin2hex(random_bytes(12));
        $enc = fn(string $s) => '=?UTF-8?B?' . base64_encode($s) . '?=';
        $headers = [
            'Date: ' . date('r'),
            'From: ' . $enc($fromName) . " <$from>",
            "To: <$to>",
            'Subject: ' . $enc($subject),
            'Message-ID: <' . bin2hex(random_bytes(8)) . '@' . (parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? 'localhost'), PHP_URL_HOST) ?: 'localhost') . '>',
            'MIME-Version: 1.0',
            "Content-Type: multipart/alternative; boundary=\"$b\"",
        ];
        $part = fn(string $type, string $c) => "--$b\r\nContent-Type: $type; charset=UTF-8\r\n"
            . "Content-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($c));
        $body = $part('text/plain', $text) . $part('text/html', $html) . "--$b--\r\n";

        try {
            if ($driver === 'smtp') {
                return self::smtp($to, $from, implode("\r\n", $headers) . "\r\n\r\n" . $body);
            }
            return @mail($to, $enc($subject), $body, implode("\r\n", array_slice($headers, 1)), '-f' . $from);
        } catch (\Throwable $e) {
            error_log('Mailer gagal: ' . $e->getMessage());
            return false;
        }
    }

    private static function smtp(string $to, string $from, string $raw): bool
    {
        $host = DbConfig::get('SMTP_HOST');
        $port = (int) DbConfig::get('SMTP_PORT', '587');
        $secure = strtolower(DbConfig::get('SMTP_SECURE', 'tls'));
        $user = DbConfig::get('SMTP_USER');
        $pass = DbConfig::get('SMTP_PASS');

        $fp = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . "$host:$port", $en, $es, 15);
        if (!$fp) throw new \RuntimeException("SMTP tidak terhubung: $es");
        stream_set_timeout($fp, 15);

        $read = function () use ($fp): string {
            $r = '';
            while (($l = fgets($fp, 515)) !== false) { $r .= $l; if (strlen($l) < 4 || $l[3] === ' ') break; }
            return $r;
        };
        $cmd = function (string $c, array $ok) use ($fp, $read): string {
            if ($c !== '') fwrite($fp, $c . "\r\n");
            $r = $read();
            if (!in_array(substr($r, 0, 3), $ok, true)) throw new \RuntimeException('SMTP: ' . trim($r));
            return $r;
        };

        $cmd('', ['220']);
        $ehlo = 'EHLO ' . (gethostname() ?: 'localhost');
        $cmd($ehlo, ['250']);
        if ($secure === 'tls') {
            $cmd('STARTTLS', ['220']);
            if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT))
                throw new \RuntimeException('SMTP: gagal mengaktifkan TLS');
            $cmd($ehlo, ['250']);
        }
        if ($user !== '') {
            $cmd('AUTH LOGIN', ['334']);
            $cmd(base64_encode($user), ['334']);
            $cmd(base64_encode($pass), ['235']);
        }
        $cmd("MAIL FROM:<$from>", ['250']);
        $cmd("RCPT TO:<$to>", ['250', '251']);
        $cmd('DATA', ['354']);
        fwrite($fp, preg_replace('/^\./m', '..', $raw) . "\r\n.\r\n");
        $cmd('', ['250']);
        try { $cmd('QUIT', ['221']); } catch (\Throwable) {}
        fclose($fp);
        return true;
    }
}
<?php
declare(strict_types=1);
require_once __DIR__ . '/V.php';
require_once __DIR__ . '/ValidateAuth.php';
require_once __DIR__ . '/ValidatePelanggan.php';

/** Validasi POST/PUT /api/pegawai. Array error kosong = valid. */
final class ValidatePegawai
{
    /**
     * @param callable(string):bool $emailTaken  email kanonik sudah dipakai akun lain?
     * @param callable(string):bool $nomorTaken  nomor sudah dipakai akun lain?
     */
    public static function validate(mixed $b, bool $baru, callable $emailTaken, callable $nomorTaken): array
    {
        $e = [];
        $b = is_array($b) ? $b : [];

        $nama = ValidatePelanggan::cleanNama($b['nama'] ?? null);
        if ($nama === '') $e['nama'] = 'Nama pegawai wajib diisi.';
        elseif (!preg_match('/^[\p{L}\s]+$/u', $nama)) $e['nama'] = 'Nama hanya boleh berisi huruf dan spasi.';
        elseif (V::len($nama) < 3 || V::len($nama) > 100) $e['nama'] = 'Nama harus 3-100 karakter.';

        $email = ValidateAuth::email($b['email'] ?? null);
        if ($m = ValidateAuth::emailError($email)) $e['email'] = $m;
        elseif ($emailTaken($email)) $e['email'] = 'Email sudah digunakan akun lain.';

        $nomor = V::str($b['nomor'] ?? null);                       // opsional
        if ($nomor !== '') {
            if (!preg_match('/^\+?\d+$/', $nomor)) $e['nomor'] = 'Nomor hanya boleh berisi angka, tanpa huruf, spasi, atau simbol lain.';
            elseif (!preg_match('/^(\+62|08)/', $nomor)) $e['nomor'] = 'Nomor harus diawali +62 atau 08.';
            elseif (strlen(ltrim($nomor, '+')) < 10 || strlen(ltrim($nomor, '+')) > 15) $e['nomor'] = 'Nomor harus 10-15 digit.';
            elseif ($nomorTaken($nomor)) $e['nomor'] = 'Nomor telepon sudah digunakan akun lain.';
        }

        $pw = $b['password'] ?? null;
        if ($pw === null || $pw === '') {
            if ($baru) $e['password'] = 'Password wajib diisi.';     // saat edit boleh kosong = tidak diubah
        } elseif (!is_string($pw)) {
            $e['password'] = 'Password tidak valid.';
        } elseif ($m = ValidateAuth::passwordError($pw)) {
            $e['password'] = $m;
        }

        if (array_key_exists('aktif', $b) && !is_bool($b['aktif'])) $e['aktif'] = 'aktif harus boolean.';
        return $e;
    }
}
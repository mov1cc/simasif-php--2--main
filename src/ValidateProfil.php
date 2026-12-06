<?php
declare(strict_types=1);
require_once __DIR__ . '/V.php';
require_once __DIR__ . '/ValidateAuth.php';
require_once __DIR__ . '/ValidatePelanggan.php';

/** Validasi PUT /api/profil dan PUT /api/profil/password. Array error kosong = valid. */
final class ValidateProfil
{
    /**
     * @param callable(string):bool $emailTaken email kanonik dipakai akun lain?
     * @param callable(string):bool $nomorTaken nomor dipakai akun lain?
     */
    public static function profil(mixed $b, callable $emailTaken, callable $nomorTaken): array
    {
        $e = [];
        $b = is_array($b) ? $b : [];

        $nama = ValidatePelanggan::cleanNama($b['nama'] ?? null);
        if ($nama === '') $e['nama'] = 'Nama wajib diisi.';
        elseif (!preg_match('/^[\p{L}\s]+$/u', $nama)) $e['nama'] = 'Nama hanya boleh berisi huruf dan spasi.';
        elseif (V::len($nama) < 3 || V::len($nama) > 100) $e['nama'] = 'Nama harus 3-100 karakter.';

        $email = ValidateAuth::email($b['email'] ?? null);
        if ($m = ValidateAuth::emailError($email)) $e['email'] = $m;
        elseif ($emailTaken($email)) $e['email'] = 'Email sudah digunakan akun lain.';

        $nomor = V::str($b['nomor'] ?? null);   // opsional
        if ($nomor !== '') {
            $digit = strlen(ltrim($nomor, '+'));
            if (!preg_match('/^\+?\d+$/', $nomor)) $e['nomor'] = 'Nomor hanya boleh berisi angka, tanpa huruf, spasi, atau simbol lain.';
            elseif (!preg_match('/^(\+62|08)/', $nomor)) $e['nomor'] = 'Nomor harus diawali +62 atau 08.';
            elseif ($digit < 10 || $digit > 15) $e['nomor'] = 'Nomor harus 10-15 digit.';
            elseif ($nomorTaken($nomor)) $e['nomor'] = 'Nomor telepon sudah digunakan akun lain.';
        }

        $pw = $b['password_saat_ini'] ?? null;
        if ($pw !== null && (!is_string($pw) || strlen($pw) > 128)) $e['password_saat_ini'] = 'Password tidak valid.';
        return $e;
    }

    public static function password(mixed $b): array
    {
        $e = [];
        $b = is_array($b) ? $b : [];

        $lama = $b['password_saat_ini'] ?? null;
        if (!is_string($lama) || $lama === '') $e['password_saat_ini'] = 'Password saat ini wajib diisi.';
        elseif (strlen($lama) > 128) $e['password_saat_ini'] = 'Password terlalu panjang.';

        $baru = $b['password_baru'] ?? null;
        if (!is_string($baru)) $e['password_baru'] = 'Password baru wajib diisi.';
        elseif ($m = ValidateAuth::passwordError($baru)) $e['password_baru'] = $m;
        elseif ($baru === $lama) $e['password_baru'] = 'Password baru tidak boleh sama dengan password saat ini.';
        return $e;
    }
}
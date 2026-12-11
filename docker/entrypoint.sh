#!/bin/sh
set -eu

sed -i "s/Listen 80/Listen ${PORT}/" /etc/apache2/ports.conf
sed -i "s/*:80/*:${PORT}/" /etc/apache2/sites-available/000-default.conf

(
    while :; do
        php /var/www/html/bin/hapus-kedaluwarsa.php >/dev/null || true
        sleep 60
    done
) &

exec apache2-foreground
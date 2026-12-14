FROM php:8.5-apache

RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq-dev \
    && docker-php-ext-install pdo_pgsql \
    && a2enmod rewrite headers deflate expires \
    && rm -rf /var/lib/apt/lists/*

ENV APACHE_DOCUMENT_ROOT=/var/www/html/public
ENV PORT=10000

COPY docker/000-default.conf /etc/apache2/sites-available/000-default.conf

WORKDIR /var/www/html

COPY . /var/www/html

RUN mkdir -p /var/www/html/public/uploads /var/www/html/data/foto /var/www/html/data/bukti \
    && chown -R www-data:www-data /var/www/html/public/uploads \
    && chmod 0755 /var/www/html/public/uploads \
    && chown -R www-data:www-data /var/www/html/data/foto /var/www/html/data/bukti \
    && chmod 0750 /var/www/html/data/foto /var/www/html/data/bukti

CMD ["sh", "/var/www/html/docker/entrypoint.sh"]

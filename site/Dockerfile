FROM debian:bookworm-slim

RUN groupadd -g 10001 shimu && useradd -u 10001 -g 10001 -M -s /usr/sbin/nologin shimu

WORKDIR /app

COPY --chmod=0755 shimu-site /app/shimu-site
COPY public /app/public
COPY api.catalog /app/api.catalog

RUN chown -R 10001:10001 /app

USER 10001:10001

ENV HOME=/tmp \
    TMPDIR=/tmp

EXPOSE 8080

ENTRYPOINT ["/app/shimu-site", "0.0.0.0:8080"]

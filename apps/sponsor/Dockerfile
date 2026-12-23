# ARP's sponsoring service, hosted (task 78, ADR 0149). Testnet 13579 by default, mainnet 1155 for skill listings with SPONSOR_CHAIN_ID (ADR 0230).
#   docker build -f apps/sponsor/Dockerfile -t arp-sponsor .
# The build context is the repository root: the service imports packages/protocol and reads
# data/deployments/13579.json, data/deployments/1155.json, data/catalogue/domains.proposal.json and data/catalogue/x402-declared-wallets.json at start.
# apps/sponsor/Dockerfile.dockerignore is an allowlist: only the files named there enter the context.
#
# The image holds no key and no ledger. At run time it needs:
#   - the treasury key, a file mounted by the host and named by SPONSOR_KEY_FILE;
#   - a persistent volume on /data, where the ledger, the category log and the signed line requests live;
#   - one container at a time on that volume (apps/web/DEPLOY.md, "The sponsor").

FROM oven/bun:1.3.14
WORKDIR /repo

COPY . .
# No build of packages/protocol: under bun, its `package.json` exports resolve to `src/` (task 124).
RUN bun install --frozen-lockfile --ignore-scripts

# The volume mounted here is created from this directory the first time, so it belongs to `bun`.
RUN mkdir -p /data && chown bun:bun /data && chmod 700 /data \
    && chmod 755 apps/sponsor/docker-entrypoint.sh

ENV ARP_HOME=/data \
    SPONSOR_LISTEN=0.0.0.0 \
    SPONSOR_PORT=3200

USER bun
EXPOSE 3200
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
    CMD bun -e "fetch('http://127.0.0.1:3200/').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
ENTRYPOINT ["/repo/apps/sponsor/docker-entrypoint.sh"]

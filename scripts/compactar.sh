#!/usr/bin/env bash
# Publicação: compacta código e estilos (mesmo comportamento, arquivos menores) e marca a versão do service worker.
# Roda no Netlify a cada publicação e no teste automático do GitHub (que testa o resultado compactado).
set -euo pipefail
npx --yes esbuild@0.24.0 js/*.js --minify --outdir=js --allow-overwrite --log-level=warning
npx --yes esbuild@0.24.0 css/style.css --minify --outfile=css/style.css --allow-overwrite --log-level=warning
V="${COMMIT_REF:-$(date +%Y%m%d%H%M%S)}"
sed -i "s/const VERSAO = '[^']*'/const VERSAO = '${V:0:12}'/" sw.js
echo "compactado: $(du -sh js | cut -f1) de JS, versão ${V:0:12}"

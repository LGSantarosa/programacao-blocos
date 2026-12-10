#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
versao="${1:?Informe a versão do pacote}"
if [[ "$versao" == *[!a-zA-Z0-9._-]* ]]; then
  printf 'Versão inválida: %s\n' "$versao" >&2
  exit 1
fi

mkdir -p dist
temporario=$(mktemp -d dist/.pacote-web.XXXXXX)
trap 'rm -rf -- "$temporario"' EXIT
pacote="$temporario/prog_blocos"

cp -R web "$pacote"
cp tool/robo_local.js "$pacote/"
awk -v versao="$versao" '
  { gsub(/%VERSAO%/, versao); print }
  /src="rede\.js"/ {
    print "  <script src=\"robo_vm.js\"></script>"
    print "  <script src=\"robo_local.js\"></script>"
    insercoes++
  }
  END { if (insercoes != 1) exit 1 }
' web/index.html > "$pacote/index.html"

"${EMCC:-emcc}" -O2 -Icore -Ihost \
  core/vm.c host/laco.c host/hal_sim.c host/physics.c host/relogio.c \
  --no-entry -sENVIRONMENT=web -sMODULARIZE=1 -sEXPORT_NAME=criarRoboVirtual \
  -sEXPORTED_FUNCTIONS='["_laco_init","_laco_linha","_laco_passo","_laco_proxima_saida","_malloc"]' \
  -sEXPORTED_RUNTIME_METHODS='["cwrap","UTF8ToString"]' -o "$pacote/robo_vm.js"
chmod 644 "$pacote/robo_vm.wasm"

tar -C "$temporario" --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner \
  --mode='u+rwX,go+rX,go-w' \
  -cf - prog_blocos | gzip -n > "$temporario/prog_blocos-web.tar.gz"
mv "$temporario/prog_blocos-web.tar.gz" dist/prog_blocos-web.tar.gz

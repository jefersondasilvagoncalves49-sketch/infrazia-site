#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
ROOT="$(cd -- "$SCRIPT_DIR/../.." && pwd -P)"
SOURCE="$ROOT/scripts/linux/infrazia-smart-status"
TARGET="/usr/local/sbin/infrazia-smart-status"
SUDOERS="/etc/sudoers.d/infrazia-smart"

if [[ "$EUID" -ne 0 ]]; then
  echo "Execute como root: sudo $0"
  exit 1
fi

command -v visudo >/dev/null
command -v install >/dev/null
id zabbix >/dev/null
test -f "$SOURCE"

install -o root -g root -m 0755 "$SOURCE" "$TARGET"

TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT
cat >"$TMP" <<'EOF'
zabbix ALL=(root) NOPASSWD: /usr/local/sbin/infrazia-smart-status
EOF
chmod 0440 "$TMP"
visudo -cf "$TMP"
install -o root -g root -m 0440 "$TMP" "$SUDOERS"
visudo -cf /etc/sudoers

echo "Auxiliar instalado: $TARGET"
echo "Sudo restrito validado: $SUDOERS"
echo "Teste: sudo -u zabbix sudo -n $TARGET sda"

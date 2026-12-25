#!/bin/bash
# 이 맥에서 서명·공증해 릴리스한다. 서명 인증서가 이 맥의 키체인에만 있어 CI에서는 만들지 않는다.
# 사용법: scripts/release.sh          빌드와 검사만
#         scripts/release.sh publish  GitHub 릴리스와 Homebrew까지
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
OUT=release
set -a; source .env; set +a
# 공증은 App Store Connect API 키로 한다(~/.claude/.env의 ASC_*). 앱 암호는 만료돼서 쓰지 않는다.
unset APPLE_ID APPLE_APP_SPECIFIC_PASSWORD
asc() { ( set -a; source "$HOME/.claude/.env"; set +a; printenv "$1" ); }
KEY_FILE=$(asc ASC_KEY_FILE)
export APPLE_API_KEY="${KEY_FILE/#\~/$HOME}" APPLE_API_KEY_ID="$(asc ASC_KEY_ID)" APPLE_API_ISSUER="$(asc ASC_ISSUER_ID)"
[ -f "$APPLE_API_KEY" ] || { echo "애플 API 키 파일이 없어요(ASC_KEY_FILE)"; exit 1; }

rm -f "$OUT"/latest-mac.yml "$OUT"/Claude-Inspector-"$VERSION"-*
npm run test:unit
npm run predist
npx electron-builder --mac --publish never

FILES=("$OUT/latest-mac.yml")
for arch in arm64 x64; do
  for ext in dmg zip; do
    f="Claude-Inspector-$VERSION-$arch.$ext"
    [ -f "$OUT/$f" ] || { echo "없음: $f"; exit 1; }
    grep -q "url: $f" "$OUT/latest-mac.yml" || { echo "latest-mac.yml에 없음: $f"; exit 1; }
    FILES+=("$OUT/$f")
    [ -f "$OUT/$f.blockmap" ] && FILES+=("$OUT/$f.blockmap")
  done
done
for app in "$OUT/mac-arm64/Claude Inspector.app" "$OUT/mac/Claude Inspector.app"; do
  codesign --verify --deep --strict "$app"
  xcrun stapler validate -q "$app"
done
echo "빌드 확인 끝: v$VERSION"
[ "${1:-}" = publish ] || exit 0

[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "커밋하지 않은 변경이 있어요"; exit 1; }
git fetch -q origin && [ "$(git rev-parse HEAD)" = "$(git rev-parse '@{u}')" ] || { echo "먼저 푸시하세요"; exit 1; }
gh release create "v$VERSION" "${FILES[@]}" --target "$(git rev-parse HEAD)" --title "v$VERSION" --generate-notes

ARM=$(shasum -a 256 "$OUT/Claude-Inspector-$VERSION-arm64.dmg" | cut -d' ' -f1)
X64=$(shasum -a 256 "$OUT/Claude-Inspector-$VERSION-x64.dmg" | cut -d' ' -f1)
TAP=$(mktemp -d); trap 'rm -rf "$TAP"' EXIT
gh repo clone kangraemin/homebrew-tap "$TAP" -- -q --depth 1
CASK="$TAP/Casks/claude-inspector.rb" VERSION="$VERSION" ARM="$ARM" X64="$X64" node -e '
const fs = require("fs"), { CASK, VERSION, ARM, X64 } = process.env;
let n = 0;
const sums = [ARM, X64];
const out = fs.readFileSync(CASK, "utf8")
  .replace(/version "[^"]*"/, () => `version "${VERSION}"`)
  .replace(/sha256 "[^"]*"/g, () => `sha256 "${sums[n++]}"`);
if (n !== 2) throw new Error("sha256 줄이 2개가 아님: " + n);
fs.writeFileSync(CASK, out);
'
git -C "$TAP" add Casks/claude-inspector.rb
git -C "$TAP" commit -qm "chore: claude-inspector $VERSION"
git -C "$TAP" push -q
echo "릴리스 끝: v$VERSION"

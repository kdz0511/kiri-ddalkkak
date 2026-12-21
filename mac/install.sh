#!/bin/bash
# 키리 시리즈 맥 설치 · 업데이트 · 삭제
#   설치:   bash -c "$(curl -fsSL https://raw.githubusercontent.com/kdz0511/kiri-ddalkkak/main/mac/install.sh)"
#   업데이트: 위 명령 뒤에 -- --update   ·   삭제: -- --uninstall
# (bash 3.2에서 빈 배열에 set -u를 쓰면 멈춰서 안 씀)
REPO="kdz0511/kiri-ddalkkak"
EXT="$HOME/Library/Application Support/Adobe/CEP/extensions"
MODE="install"
for a in "$@"; do
  case "$a" in --update) MODE="update" ;; --uninstall) MODE="uninstall" ;; esac
done
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
B=$'\033[1m'; D=$'\033[2m'; C=$'\033[38;5;209m'; R=$'\033[0m'

echo ""
echo "${B}키리 시리즈${R} ${D}· 프리미어 프로 플러그인 (맥)${R}"
echo ""

installed_ver() {   # $1 = id → 깔린 버전 (없으면 빈 줄)
  local mf="$EXT/com.kiri.$1/CSXS/manifest.xml"
  [ -f "$mf" ] && sed -n 's/.*ExtensionBundleVersion="\([^"]*\)".*/\1/p' "$mf" | head -1
}

if [ "$MODE" = "uninstall" ]; then
  found=0
  for d in "$EXT"/com.kiri.*; do [ -d "$d" ] && found=1 && echo "  ${D}-${R} $(basename "$d")"; done
  [ $found = 0 ] && { echo "깔린 키리 플러그인이 없어요."; exit 0; }
  printf "위 플러그인을 모두 지울까요? (y/n) "; read -r ok
  [ "$ok" = "y" ] || { echo "취소했어요."; exit 0; }
  rm -rf "$EXT"/com.kiri.*
  echo "지웠어요. 프리미어를 다시 켜면 메뉴에서 사라져요. (설정 파일은 ~/Library/Application Support 에 남아 있어요)"
  exit 0
fi

echo "${D}최신 목록 받는 중…${R}"
if ! curl -fsSL "https://github.com/$REPO/releases/latest/download/kiri-manifest.json" -o "$TMP/m.json"; then
  echo "목록을 못 받았어요. 인터넷 연결을 확인하고 다시 해주세요."; exit 1
fi
# JSON → "id|이름|버전|파일|os|설명" 줄 (맥에 기본으로 있는 JavaScript로 읽음)
LIST="$(osascript -l JavaScript -e "ObjC.import('Foundation');
var s = \$.NSString.stringWithContentsOfFileEncodingError('$TMP/m.json', 4, null).js, m = JSON.parse(s);
'v' + m.version + '\n' + m.plugins.map(function (p) { return [p.id, p.name, p.version, p.file, p.os || 'win', p.desc].join('|'); }).join('\n');")"
LATEST="$(echo "$LIST" | head -1)"
echo "$LIST" | tail -n +2 | grep -E '\|[^|]*mac[^|]*\|[^|]*$' > "$TMP/mac.txt"
echo "$LIST" | tail -n +2 | grep -vE '\|[^|]*mac[^|]*\|[^|]*$' > "$TMP/win.txt"

n=0; ids=(); files=()
echo ""
echo "${B}맥에서 쓸 수 있는 플러그인${R} ${D}($LATEST)${R}"
while IFS='|' read -r id name ver file os desc; do
  [ -z "$id" ] && continue
  n=$((n+1)); ids+=("$id"); files+=("$file")
  have="$(installed_ver "$id")"
  tag=""
  if [ -n "$have" ]; then [ "$have" = "$ver" ] && tag=" ${D}(깔림)${R}" || tag=" ${C}(업데이트 $have → $ver)${R}"; fi
  printf "  %2d. ${B}%s${R}%s\n      ${D}%s${R}\n" "$n" "$name" "$tag" "$desc"
done < "$TMP/mac.txt"
if [ -s "$TMP/win.txt" ]; then
  echo ""
  echo "${D}맥은 준비 중: $(cut -d'|' -f2 "$TMP/win.txt" | paste -sd ' ' - | sed 's/ /, /g')${R}"
fi
echo ""

pick=()
if [ "$MODE" = "update" ]; then
  for i in "${!ids[@]}"; do [ -n "$(installed_ver "${ids[$i]}")" ] && pick+=("$i"); done
  [ ${#pick[@]} = 0 ] && { echo "깔린 키리 플러그인이 없어요. 설치는 -- --update 없이 다시 실행해주세요."; exit 0; }
  echo "깔린 ${#pick[@]}개를 최신으로 바꿔요."
else
  printf "설치할 번호를 띄어서 써주세요 (그냥 엔터 = 전부): "; read -r ans
  if [ -z "$ans" ]; then for i in "${!ids[@]}"; do pick+=("$i"); done
  else for k in $ans; do
    case "$k" in ''|*[!0-9]*) continue ;; esac
    [ "$k" -ge 1 ] && [ "$k" -le "$n" ] && pick+=("$((k-1))")
  done; fi
  [ ${#pick[@]} = 0 ] && { echo "고른 게 없어요."; exit 0; }
fi

mkdir -p "$EXT"
ok=0
for i in "${pick[@]}"; do
  id="${ids[$i]}"; file="${files[$i]}"
  printf "  ${D}받는 중${R} %s… " "$id"
  rm -rf "$TMP/x"; mkdir -p "$TMP/x"
  if curl -fsSL "https://github.com/$REPO/releases/latest/download/$file" -o "$TMP/p.zip" && unzip -q -o "$TMP/p.zip" -d "$TMP/x" && [ -d "$TMP/x/com.kiri.$id" ]; then
    rm -rf "$EXT/com.kiri.$id"
    mv "$TMP/x/com.kiri.$id" "$EXT/"
    xattr -dr com.apple.quarantine "$EXT/com.kiri.$id" 2>/dev/null
    echo "완료"; ok=$((ok+1))
  else
    echo "${C}실패${R}"
  fi
done

# 서명 안 된 패널도 프리미어가 읽게 (CEP 9~13)
for v in 9 10 11 12 13; do defaults write "com.adobe.CSXS.$v" PlayerDebugMode 1 2>/dev/null; done

# 키리쇼츠·키리트래킹은 ffmpeg가 필요
need_ff=0
for id in shorts track; do [ -d "$EXT/com.kiri.$id" ] && need_ff=1; done
if [ $need_ff = 1 ] && ! command -v ffmpeg >/dev/null && [ ! -x /opt/homebrew/bin/ffmpeg ] && [ ! -x /usr/local/bin/ffmpeg ]; then
  echo ""
  echo "키리쇼츠·키리트래킹은 ${B}ffmpeg${R}가 있어야 영상을 읽어요."
  if command -v brew >/dev/null || [ -x /opt/homebrew/bin/brew ]; then
    printf "지금 Homebrew로 설치할까요? (y/n) "; read -r yn
    if [ "$yn" = "y" ]; then "$(command -v brew || echo /opt/homebrew/bin/brew)" install ffmpeg; fi
  else
    echo "Homebrew(https://brew.sh)를 깐 다음 터미널에서  brew install ffmpeg  를 실행해주세요."
  fi
fi

echo ""
echo "${B}$ok개 설치했어요.${R}"
if pgrep -f "Adobe Premiere Pro" >/dev/null 2>&1; then
  echo "프리미어를 껐다 켜면 ${B}창 > 확장${R} 메뉴에 나와요."
else
  echo "프리미어를 켜고 ${B}창 > 확장${R} 메뉴에서 열어주세요."
fi
echo "${D}맥에서는 단축키(키리펙트 Ctrl+Space, 패드 단축키)가 아직 안 돼요. 다음 업데이트에서 넣을게요.${R}"
echo ""

#!/usr/bin/env bash
# Builds CoHab.apk without Gradle: aapt2 for resources, javac + d8 for code, apksigner to sign.
# Needs: SDK=<folder with build-tools (bt/<ver>) and platform (pf/android-34)>, LIBS=<folder of
# downloaded androidx .aar/.jar files>, the signing key at android/keys/cohab.jks (not in git), and
# KS_PASS set to its password.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
BT="$(ls -d "$SDK"/bt/*/ | head -1)"
JAR="$SDK/pf/android-34/android.jar"
OUT="$HERE/build"; rm -rf "$OUT"; mkdir -p "$OUT"/{flat,gen,classes,x,dex}

# Unpack libraries; compile every resource folder.
CP=""; PKGS=""
for f in "$LIBS"/*.aar "$LIBS"/*.jar; do
  n="$(basename "${f%.*}")"
  if [[ "$f" == *.aar ]]; then
    mkdir -p "$OUT/x/$n"; (cd "$OUT/x/$n" && unzip -qo "$f")
    CP="$CP:$OUT/x/$n/classes.jar"
    p="$(grep -o 'package="[^"]*"' "$OUT/x/$n/AndroidManifest.xml" | cut -d'"' -f2)"
    if [ -d "$OUT/x/$n/res" ] && [ -n "$(ls -A "$OUT/x/$n/res")" ]; then
      "$BT/aapt2" compile --dir "$OUT/x/$n/res" -o "$OUT/flat/$n.zip"
      PKGS="$PKGS:$p"
    fi
  else
    CP="$CP:$f"
  fi
done
"$BT/aapt2" compile --dir "$HERE/res" -o "$OUT/flat/app.zip"

# Link: app resources over the libraries', with R classes for each library package too.
"$BT/aapt2" link -o "$OUT/res.apk" -I "$JAR" --manifest "$HERE/AndroidManifest.xml" \
  --java "$OUT/gen" --auto-add-overlay --extra-packages "${PKGS#:}" \
  $(ls "$OUT"/flat/*.zip | grep -v '/app.zip$' | sed 's/^/-R /') -R "$OUT/flat/app.zip"

# Compile and dex.
find "$HERE/src" "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
javac -nowarn --release 8 -encoding UTF-8 -cp "$JAR$CP" -d "$OUT/classes" @"$OUT/sources.txt" 2>&1 | grep -v "^warning\|^Note\|JAVA_TOOL" || true
"$BT/d8" --release --min-api 24 --lib "$JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class') $(echo "${CP#:}" | tr ':' ' ')

# Package, align, sign.
cp "$OUT/res.apk" "$OUT/unsigned.apk"
(cd "$OUT/dex" && zip -qj "$OUT/unsigned.apk" classes*.dex)
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
"$BT/apksigner" sign --ks "$HERE/keys/cohab.jks" --ks-pass env:KS_PASS --out "$OUT/CoHab.apk" "$OUT/aligned.apk"
"$BT/apksigner" verify "$OUT/CoHab.apk"
echo "Built $OUT/CoHab.apk"

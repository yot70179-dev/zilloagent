#!/bin/bash
# Builds shtihon.apk without Android Studio.
# Needs: apt install aapt apksigner zipalign dalvik-exchange default-jdk
# Usage: ANDROID_JAR=android.jar KEYSTORE=key.p12 KEYPASS=... ./build.sh out.apk
# ANDROID_JAR: platform 34, from the SDK or org.robolectric:android-all:14-robolectric-10818077 on Maven Central.
set -euo pipefail
cd "$(dirname "$0")"; OUT=$(realpath -m "${1:-shtihon.apk}"); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T"/{www/www,classes,res}
(cd .. && cp --parents index.html game.js sim.js data.js audio.js manifest.json icon.png icon-wide.png models/shtihon.js lib/*.js lib/*.txt fonts/* portraits/*.jpg "$T/www/www/")
cp -r res "$T/"; mkdir -p "$T/res/mipmap-xxxhdpi"; cp ../icon-wide.png "$T/res/mipmap-xxxhdpi/icon_art.png"
aapt2 compile --dir "$T/res" -o "$T/res.zip"
aapt2 link -o "$T/a.apk" -I "$ANDROID_JAR" --manifest AndroidManifest.xml -A "$T/www" --min-sdk-version 26 --target-sdk-version 34 "$T/res.zip"
javac -nowarn --release 8 -classpath "$ANDROID_JAR" -d "$T/classes" src/app/shtihon/Main.java
dalvik-exchange --dex --min-sdk-version=26 --output="$T/classes.dex" "$T/classes"
(cd "$T" && zip -q a.apk classes.dex)
zipalign -f 4 "$T/a.apk" "$T/b.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --out "$OUT" "$T/b.apk"
apksigner verify --min-sdk-version 26 "$OUT" && ls -la "$OUT"

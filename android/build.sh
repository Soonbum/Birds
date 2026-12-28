#!/usr/bin/env bash
# 안드로이드 SDK만으로 APK를 만든다. 먼저 `npm run build:android`로 웹 화면을 만들어 둔다.
#   ANDROID_HOME=... VERSION_CODE=3 android/build.sh   →  android/out/birds-unsigned.apk
set -euo pipefail
cd "$(dirname "$0")"
newest() { ls -d "$1"/* | grep -E '/(android-)?[0-9.]+$' | sort -V | tail -1; }
BT=$(newest "$ANDROID_HOME/build-tools"); JAR=$(newest "$ANDROID_HOME/platforms")/android.jar
CODE=${VERSION_CODE:-1}; OUT=out
rm -rf $OUT; mkdir -p $OUT/{classes,gen,assets/www}
cp -r ../dist-android/. $OUT/assets/www/
"$BT/aapt2" compile --dir res -o $OUT/res.zip
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -A $OUT/assets --java $OUT/gen \
  --min-sdk-version 24 --target-sdk-version 34 --version-code "$CODE" --version-name "1.$CODE" -o $OUT/base.apk $OUT/res.zip
javac -nowarn -encoding UTF-8 -source 8 -target 8 -classpath "$JAR" -d $OUT/classes $(find java $OUT/gen -name '*.java')
"$BT/d8" --release --min-api 24 --lib "$JAR" --output $OUT $(find $OUT/classes -name '*.class')
(cd $OUT && zip -q base.apk classes.dex)
"$BT/zipalign" -f 4 $OUT/base.apk $OUT/birds-unsigned.apk
cp "$BT/lib/apksigner.jar" $OUT/
ls -l $OUT/birds-unsigned.apk

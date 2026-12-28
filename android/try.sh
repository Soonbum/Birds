#!/usr/bin/env bash
# 에뮬레이터에 임시 서명한 APK를 깔고, 네트워크를 끈 채 열어 화면을 찍는다 (CI 전용)
set -euxo pipefail
cd "$(dirname "$0")"; mkdir -p try
SDK=$ANDROID_HOME; export PATH="$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH"
sudo chmod 666 /dev/kvm || true
IMG="system-images;android-34;google_apis;x86_64"
(yes || true) | sdkmanager --install emulator platform-tools "$IMG" > /dev/null
echo no | avdmanager create avd -n tab -k "$IMG" -d "pixel_tablet" --force
emulator -avd tab -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 -cores 4 > try/emulator.log 2>&1 &
adb wait-for-device; timeout 420 bash -c 'until [ "$(adb shell getprop sys.boot_completed | tr -d "\r")" = 1 ]; do sleep 3; done'; sleep 15
keytool -genkeypair -keystore /tmp/t.jks -storepass android -keypass android -alias t -keyalg RSA -validity 30 -dname CN=t
java -jar out/apksigner.jar sign --ks /tmp/t.jks --ks-pass pass:android --out /tmp/t.apk out/birds-unsigned.apk
adb shell cmd connectivity airplane-mode enable; adb shell settings put system accelerometer_rotation 0
adb install -r /tmp/t.apk
APP=io.github.soonbum.birds; adb logcat -c
adb shell am start -W -n $APP/.MainActivity; sleep 75; adb exec-out screencap -p > try/1-start.png
adb shell wm size | tee try/size.txt; read -r W H < <(adb shell wm size | tail -1 | tr -d '\r' | sed 's/.*: //; s/x/ /')
# 가로 화면 오른쪽 목록의 첫 '부르기'
[ "$W" -gt "$H" ] || { T=$W; W=$H; H=$T; }
adb shell input tap $((W * 945 / 1000)) $((H * 145 / 1000)); sleep 25; adb exec-out screencap -p > try/2-called.png
adb shell am force-stop $APP; sleep 3; adb shell am start -W -n $APP/.MainActivity; sleep 60; adb exec-out screencap -p > try/3-reopened.png
adb logcat -d > try/logcat.txt; grep -iE "chromium|AndroidRuntime|birds" try/logcat.txt | tail -60 > try/app.log || true
adb shell dumpsys package $APP | grep -iE "permission|version" > try/package.txt || true
! grep -q "FATAL EXCEPTION" try/app.log
adb emu kill || true

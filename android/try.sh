#!/usr/bin/env bash
# 에뮬레이터에 APK를 깔고, 네트워크를 끈 채 열어 새를 부르고 다시 열어 본다 (CI 전용)
set -uo pipefail
cd "$(dirname "$0")"; mkdir -p try
SDK=$ANDROID_HOME; export PATH="$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH" ANDROID_AVD_HOME="$HOME/avd"; mkdir -p "$ANDROID_AVD_HOME"
sudo chmod 666 /dev/kvm; df -h / | tail -1
IMG="system-images;android-34;google_apis;x86_64"; APP=io.github.soonbum.birds
yes 2>/dev/null | sdkmanager --install emulator platform-tools "$IMG" > /dev/null
echo no | avdmanager create avd -n tab -k "$IMG" -d "pixel_tablet" --force > /dev/null 2>&1
sed -i '/disk.dataPartition.size/d' "$ANDROID_AVD_HOME/tab.avd/config.ini"; echo "disk.dataPartition.size=3G" >> "$ANDROID_AVD_HOME/tab.avd/config.ini"
emulator -avd tab -no-window -no-audio -no-boot-anim -no-snapshot -no-metrics -gpu swiftshader_indirect -memory 4096 -cores 4 > try/emulator.log 2>&1 &
timeout 480 bash -c 'until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = 1 ]; do sleep 4; done' || { echo "에뮬레이터가 켜지지 않음"; tail -40 try/emulator.log; exit 1; }
sleep 15; adb shell cmd connectivity airplane-mode enable; adb shell settings put system accelerometer_rotation 0; adb shell settings put secure immersive_mode_confirmations confirmed
timeout 180 adb install -r out/birds.apk || exit 1
# 화면의 글자를 읽어 온다. 3D가 느리게 도는 동안에는 여러 번 시도한다
T=''; words() { for _ in 1 2 3 4 5 6; do timeout 40 adb shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1; T=$(adb shell cat /sdcard/u.xml 2>/dev/null | grep -oE '(text|content-desc)="[^"]+"' | sed -E 's/^[^"]*"|"$//g' | tr '\n' '|'); [[ $T == *부르기* ]] && break; sleep 8; done; }
shot() { adb exec-out screencap -p > "try/$1.png"; words; echo "[$1] $T"; }
adb logcat -c; timeout 60 adb shell am start -W -n $APP/.MainActivity; sleep 50; shot 1-start; A=$T
B=$(adb shell cat /sdcard/u.xml | grep -oE 'text="[^"]*부르기"[^>]*class="android.widget.Button"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '\[[0-9,]+\]\[[0-9,]+\]' | head -1 | tr -c '0-9\n' ' '); echo "버튼 $B"; set -- $B
[ $# = 4 ] || { read -r W H < <(adb shell wm size | tail -1 | tr -d '\r' | sed 's/.*: //; s/x/ /'); set -- $((W * 90 / 100)) $((H * 12 / 100)) $((W * 98 / 100)) $((H * 17 / 100)); }; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); sleep 25; shot 2-called; C=$T
adb shell am force-stop $APP; sleep 2; timeout 60 adb shell am start -W -n $APP/.MainActivity; sleep 50; shot 3-reopened; D=$T
adb logcat -d > try/logcat.txt; echo "── 앱 기록"; grep -aE "chromium|AndroidRuntime" try/logcat.txt | tail -25
echo "── 권한"; adb shell dumpsys package $APP | grep -iE "permission\.|versionCode"
echo "── 화면(작게)"; python3 -m pip install -q pillow 2>/dev/null; for f in try/*.png; do python3 -c "
import sys,io,base64; from PIL import Image
i=Image.open('$f').convert('RGB'); i.thumbnail((640,640)); b=io.BytesIO(); i.save(b,'JPEG',quality=60); print('IMG $f',base64.b64encode(b.getvalue()).decode())"; done
adb emu kill > /dev/null 2>&1
ok=1; grep -qa "FATAL EXCEPTION" try/logcat.txt && { echo "앱이 멈춤"; ok=0; }; [[ $A == *부르기* ]] || ok=0; [ "$C" != "$A" ] || echo "부른 뒤 글자가 그대로임"; [ $ok = 1 ]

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
python3 -m pip install -q --break-system-packages pillow > /dev/null 2>&1
shot() { adb exec-out screencap -p > "try/$1.png"; }
open_app() { timeout 60 adb shell am start -W -n $APP/.MainActivity; sleep 50; }
read -r W H < <(adb shell wm size | tail -1 | tr -d '\r' | sed 's/.*: //; s/x/ /')
adb logcat -c; open_app; shot 1-start
# 닭 부르기. 에뮬레이터가 느려 누름이 빠질 수 있어 마릿수가 바뀔 때까지 세 번까지 누른다
for n in 1 2 3; do
  adb shell input tap $((W * 95 / 100)) $((H * 145 / 1000)); sleep 20; shot 2-called
  python3 -c "
import sys; from PIL import Image, ImageChops
a, b = (Image.open(f'try/{n}.png').convert('L') for n in ('1-start', '2-called')); w, h = a.size; q = (int(w * .91), int(h * .03), w, int(h * .07))
sys.exit(0 if ImageChops.difference(a.crop(q), b.crop(q)).point(lambda v: 255 * (v > 60)).getbbox() else 1)" && { echo "$n번째 누름에 불림"; break; }
done
adb shell am force-stop $APP; sleep 2; open_app; shot 3-reopened
PID=$(adb shell pidof $APP); adb logcat -d > try/logcat.txt
echo "── 권한 (비어 있어야 함)"; adb shell dumpsys package $APP | grep -iE "android.permission\."
adb emu kill > /dev/null 2>&1
[ -n "$PID" ] || { echo "앱이 꺼져 있음"; exit 1; }
! grep -qa "FATAL EXCEPTION" try/logcat.txt || { grep -a -A15 "FATAL EXCEPTION" try/logcat.txt; exit 1; }
python3 - <<'PY'
import base64, io, sys
from PIL import Image, ImageChops
I = {n: Image.open(f"try/{n}.png").convert("RGB") for n in ("1-start", "2-called", "3-reopened")}
for n, i in I.items():
    t = i.copy(); t.thumbnail((640, 640)); b = io.BytesIO(); t.save(b, "JPEG", quality=60); print("IMG", n, base64.b64encode(b.getvalue()).decode())
w, h = I["1-start"].size
scene = I["1-start"].crop((0, 0, int(w * .7), h)).resize((160, 160)); colors = len(scene.getcolors(99999))
count = lambda n: I[n].crop((int(w * .91), int(h * .03), w, int(h * .07)))   # 오른쪽 위의 마릿수
diff = lambda a, b: ImageChops.difference(count(a), count(b)).convert("L").point(lambda v: 255 * (v > 60)).getbbox()
called, kept = diff("1-start", "2-called"), diff("2-called", "3-reopened")
print("색 수", colors, "/ 부른 뒤 마릿수 바뀜", bool(called), "/ 다시 열어도 같음", not kept)
sys.exit(0 if colors > 3000 and called and not kept else 1)
PY

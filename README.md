# 새 마당

닭, 오리, 거위, 펭귄, 비둘기, 참새 89종을 3D 마당에 불러내고, 알에서 성체까지 키우는 웹 앱입니다.

바로 실행: https://soonbum.github.io/Birds/ (PC·모바일 브라우저, 설치 없음)

## 쓰는 법

1. 동물마다 있는 종류 버튼으로 세부 종류를 고르고 `부르기`를 누릅니다. 알과 새끼까지 합쳐 20마리까지 살 수 있습니다.
2. 새를 누르면 고른 새의 발밑에 고리가 생기고, 누른 만큼 고리가 채워집니다.
3. 수를 줄이고 싶으면 새를 고른 뒤 `낚아채기`를 누릅니다. 섬에서는 큰 새는 독수리가, 작은 새와 알은 갈매기가 데려갑니다. 숲에서는 독수리가 옵니다.
4. 위쪽의 `섬`, `숲` 버튼으로 맵을 바꿉니다. 키우던 새와 알은 그대로 따라옵니다.
5. 화면을 끌면 둘러보고, 휠이나 두 손가락으로 확대합니다.

| 지금 | 누르는 횟수 | 다음 |
| --- | --- | --- |
| 성체 | 10번 | 알을 낳음 |
| 알 | 5번 | 새끼가 태어남 |
| 새끼 | 10번 | 중간 크기 |
| 중간 크기 | 10번 | 성체 |

마당은 브라우저에 저장되어 다시 열어도 그대로입니다. 횟수와 최대 수는 `src/sim/flock.js`에서 바꿉니다.

## 안드로이드 앱 (인터넷 없이)

[최신 릴리스](https://github.com/Soonbum/Birds/releases/latest)에서 `birds.apk`를 내려받아 태블릿으로 옮겨 설치합니다. 안드로이드 7 이상, WebView 90 이상에서 돌아가고 인터넷 권한을 쓰지 않습니다.

앱 코드를 `main`에 올리면 APK도 저절로 빌드되고, 점검을 통과하면 새 버전으로 릴리스에 올라옵니다. 설명서나 테스트만 바뀌면 만들지 않습니다. 직접 만들려면 [Actions의 안드로이드 APK](https://github.com/Soonbum/Birds/actions/workflows/android.yml)에서 `Run workflow`를 누릅니다.

APK는 빌드할 때마다 임시 키로 서명되어, 새 버전을 깔려면 옛 앱을 지워야 하고 이때 키우던 새도 지워집니다. 덮어 설치하려면 서명 키를 하나 만들어 저장소 Settings → Secrets and variables → Actions에 등록합니다.

```bash
keytool -genkeypair -keystore birds.jks -alias birds -keyalg RSA -validity 10000
base64 -w0 birds.jks   # 이 값을 ANDROID_KEYSTORE_B64 로, 비밀번호를 ANDROID_KEYSTORE_PASSWORD 로 등록
```

키 파일과 비밀번호는 저장소에 올리지 말고 따로 보관합니다.

## 만든 방식

| 부분 | 파일 | 내용 |
| --- | --- | --- |
| 새 자료 | `src/data/breeds.js` | 종류별 이름, 크기, 부위별 색, 깃 무늬, 장식 |
| 규칙 | `src/sim/flock.js` | 클릭 수, 성장, 20마리 제한, 저장 |
| 체형 | `src/three/shape.js`, `sculpt.js` | 무리별·단계별 몸매를 둥근 덩어리로 빚어 표면을 만듦 |
| 새 모델 | `src/three/bird.js`, `paint.js`, `feathers.js` | 표면에 깃털을 심고 색을 입힌 뒤 뼈대로 움직임 |
| 맵 | `src/three/field.js`, `forest.js` | 섬(풀밭, 바다)과 숲(나무, 고사리, 통나무), 연못, 하늘 |
| 행동 | `src/three/stage.js` | 걷기, 쪼기, 헤엄, 알 낳기, 낚아채기, 시점 |
| 소리 | `src/audio.js` | 녹음 파일 없이 만들어 내는 울음소리 |

크기와 깃 색은 종류의 특징을 단순하게 옮긴 근삿값이고, 울음소리는 실제 녹음이 아닙니다. 암수는 나누지 않았습니다.

## 개발

```bash
npm install
npm run dev     # 개발 서버
npm test        # 규칙과 모델 점검
npm run build   # dist/ 생성
```

새 종류를 더하거나 색을 바꾸면 `npx vite --port 5199`를 켠 채 `python3 tools/thumbs.py`로 목록 그림을 다시 뽑습니다.

`main`에 올리면 GitHub Actions가 점검한 뒤 GitHub Pages에 배포합니다. 저장소 Settings → Pages → Source가 `GitHub Actions`여야 합니다.

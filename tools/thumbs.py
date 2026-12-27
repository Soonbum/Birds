"""목록에 쓰는 새 그림을 3D 모델에서 뽑아 public/thumbs/ 에 저장한다.
먼저 `npx vite --port 5199` 를 켜 두고 실행한다. 필요: playwright, pillow"""
import base64, io, pathlib
from PIL import Image
from playwright.sync_api import sync_playwright

COLS, CELL, OUT = 6, 168, pathlib.Path(__file__).parent.parent / "public" / "thumbs"
OUT.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page(); pg.goto("http://localhost:5199/tools/sheet.html"); pg.wait_for_function("window.ready")
    ids = pg.evaluate("ids")
    for kind in dict.fromkeys(i.split("-")[0] for i in ids):
        mine = [i for i in ids if i.startswith(kind + "-")]
        im = Image.new("RGBA", (COLS * CELL, -(-len(mine) // COLS) * CELL))
        for n, i in enumerate(mine):
            u = pg.evaluate("([i, s]) => shot(i, 'adult', s, { yaw: i.startsWith('penguin') ? 0.7 : 1.05, thumb: true }).u", [i, CELL * 2])
            t = Image.open(io.BytesIO(base64.b64decode(u.split(",")[1]))).convert("RGBA").resize((CELL, CELL), Image.LANCZOS)
            im.paste(t, (n % COLS * CELL, n // COLS * CELL))
        im.save(OUT / f"{kind}.webp", quality=84, method=6)
    b.close()

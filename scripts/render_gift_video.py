"""Record the New Year gift-box waiting scene once, without a photo, as newyear/gift-scene.mp4.

The booth TV plays that file (gift-video.html) instead of drawing the scene's many layers itself.
Run again after changing the scene: python scripts/render_gift_video.py
Needs: playwright (with Chrome) and ffmpeg.
"""

import base64
import functools
import http.server
import subprocess
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

PUBLIC = Path(__file__).resolve().parents[1] / "frontend" / "public"
FPS, SECONDS, WIDTH, HEIGHT = 30, 17, 1080, 1920
# Any picture: it only makes the scene move its wish cards aside; the card itself stays hidden.
PHOTO = "data-placeholder.png"
PIXEL = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAFCAYAAABirU3bAAAAEklEQVR4nGNgGAWjYBSMAggAAAQNAAE8Vd0cAAAAAElFTkSuQmCC"
)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args: object) -> None:
        pass


def main() -> None:
    started = time.monotonic()
    placeholder = PUBLIC / PHOTO
    placeholder.write_bytes(PIXEL)
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), functools.partial(Quiet, directory=str(PUBLIC))
    )
    threading.Thread(target=server.serve_forever, daemon=True).start()
    out = PUBLIC / "newyear" / "gift-scene.mp4"
    encoder = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS), "-i", "-",
         "-c:v", "libx264", "-profile:v", "main", "-pix_fmt", "yuv420p", "-crf", "25",
         "-g", str(FPS), "-movflags", "+faststart", str(out)],
        stdin=subprocess.PIPE,
    )  # fmt: skip
    assert encoder.stdin is not None
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(channel="chrome")
            page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT})
            url = f"http://127.0.0.1:{server.server_port}/gift-animation.html"
            page.goto(f"{url}?auto=1&panel=0&video=0&headline=%20&photo={PHOTO}")
            page.wait_for_timeout(3000)  # fonts, pictures and the background video
            page.add_style_tag(content="#print{visibility:hidden}")
            for frame in range(FPS * SECONDS):
                page.evaluate("t => window.renderAt(t)", frame / FPS)
                encoder.stdin.write(page.screenshot(type="jpeg", quality=92))
            box = page.evaluate(
                "() => { const e = document.querySelector('#print');"
                " const r = e.getBoundingClientRect();"
                " return [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height]; }"
            )
            browser.close()
    finally:
        encoder.stdin.close()
        encoder.wait()
        server.shutdown()
        placeholder.unlink()
    print(f"{out} {out.stat().st_size // 1024} KB in {time.monotonic() - started:.0f} s")
    print("photo card centre x, y, width, height:", [round(v) for v in box])


if __name__ == "__main__":
    main()

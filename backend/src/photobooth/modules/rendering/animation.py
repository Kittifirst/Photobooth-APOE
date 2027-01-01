"""A small looping GIF of the accepted shots, in capture order."""

from __future__ import annotations

import io
from collections.abc import Iterable

from PIL import Image, ImageEnhance, ImageFilter, ImageOps


def _on_canvas(photo: Image.Image, canvas: tuple[int, int]) -> Image.Image:
    """The whole photo, centred over a blurred, darker copy of itself that fills the canvas."""
    if photo.size == canvas:
        return photo
    back = ImageOps.fit(photo, canvas, Image.Resampling.BILINEAR)
    back = ImageEnhance.Brightness(back.filter(ImageFilter.GaussianBlur(24))).enhance(0.6)
    back.paste(photo, ((canvas[0] - photo.width) // 2, (canvas[1] - photo.height) // 2))
    return back


def photo_animation(shots: Iterable[bytes]) -> bytes:
    pictures: list[Image.Image] = []
    for jpeg in shots:
        with Image.open(io.BytesIO(jpeg)) as photo:
            # A 4K JPEG decodes at 1/4 or 1/8 for a 640-pixel GIF: much faster, same result.
            photo.draft("RGB", (640, 640))
            photo.thumbnail((640, 640), Image.Resampling.LANCZOS)
            pictures.append(photo.convert("RGB"))
    if not pictures:
        raise ValueError("No photos are available for the animation")
    # Shots of one frame may differ in shape: each is shown whole on a shared canvas, never
    # cropped again, with no blank bars beside it.
    canvas = (max(p.width for p in pictures), max(p.height for p in pictures))
    # All 256 colours: the blurred sides need their own shades beside the photo's.
    frames = [_on_canvas(p, canvas).quantize(colors=256) for p in pictures]
    with io.BytesIO() as buffer:
        frames[0].save(
            buffer,
            format="GIF",
            save_all=True,
            append_images=frames[1:],
            duration=700,
            loop=0,
            disposal=2,
        )
        return buffer.getvalue()

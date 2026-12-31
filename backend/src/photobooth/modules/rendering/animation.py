"""A small looping GIF of the accepted shots, in capture order."""

from __future__ import annotations

import io
from collections.abc import Iterable

from PIL import Image, ImageOps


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
    # Shots of one frame may differ in shape: each is shown whole on a shared white canvas,
    # never cropped again.
    canvas = (max(p.width for p in pictures), max(p.height for p in pictures))
    frames = [
        ImageOps.pad(p, canvas, Image.Resampling.LANCZOS, color=(255, 255, 255)).quantize(
            colors=128
        )
        for p in pictures
    ]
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

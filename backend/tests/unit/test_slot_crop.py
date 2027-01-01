"""What leaves the booth is the capture as the preview showed it: cut to its slot."""

import io

from PIL import Image

from photobooth.modules.rendering.animation import photo_animation
from photobooth.modules.rendering.renderer import crop_to_slot


def _jpeg(width: int, height: int) -> bytes:
    """Red left third, green middle, blue right third."""
    image = Image.new("RGB", (width, height), (0, 255, 0))
    image.paste((255, 0, 0), (0, 0, width // 3, height))
    image.paste((0, 0, 255), (width - width // 3, 0, width, height))
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=95)
    return buffer.getvalue()


def _opened(data: bytes) -> Image.Image:
    return Image.open(io.BytesIO(data)).convert("RGB")


def test_a_tall_slot_keeps_the_middle_at_full_height() -> None:
    tall = _opened(crop_to_slot(_jpeg(1920, 1080), 460, 853))
    assert tall.size == (582, 1080)
    assert tall.getpixel((5, 500))[1] > 200  # the red and blue sides are cut away


def test_a_wide_slot_keeps_the_full_width() -> None:
    assert _opened(crop_to_slot(_jpeg(1920, 1080), 966, 384)).size == (1920, 763)


def test_mirror_follows_the_preview() -> None:
    flipped = _opened(crop_to_slot(_jpeg(900, 600), 3, 2, mirror=True))
    assert flipped.getpixel((5, 300))[2] > 200


def test_a_photo_that_already_fits_is_not_recompressed() -> None:
    data = _jpeg(900, 600)
    assert crop_to_slot(data, 3, 2) == data


def test_the_animation_shows_shots_of_different_shapes_whole() -> None:
    gif = Image.open(io.BytesIO(photo_animation([_jpeg(640, 320), _jpeg(320, 640)])))
    assert gif.size == (640, 640)
    first = gif.convert("RGB")
    assert first.getpixel((5, 320))[0] > 200  # the wide shot keeps its left edge
    assert 100 < first.getpixel((320, 5))[1] < 200  # above it: a darker, blurred copy, not white

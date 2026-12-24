"""Pillow-based ImageInspector: decode untrusted uploads defensively."""

from __future__ import annotations

import io
import warnings

from PIL import Image, ImageOps, ImageSequence

from photobooth.modules.assets.domain import (
    ALLOWED_FORMATS,
    AssetValidationError,
    ImageFacts,
    UploadLimits,
)

ALLOWED_MODES = frozenset({"RGB", "RGBA", "L", "LA", "P"})
# Only these decoders ever see untrusted bytes (no EPS/PSD/ICO/... plugin is tried).
DECODERS = tuple(ALLOWED_FORMATS)


class PillowImageInspector:
    def inspect(self, data: bytes, limits: UploadLimits) -> ImageFacts:
        if not data:
            raise AssetValidationError("The file is empty.")
        if len(data) > limits.max_bytes:
            raise AssetValidationError(
                f"The file is too large ({len(data)} bytes); the limit is {limits.max_bytes} bytes."
            )
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                with Image.open(io.BytesIO(data), formats=DECODERS) as probe:
                    image_format = probe.format or ""
                    width, height = probe.size
                    if image_format not in limits.formats:
                        raise AssetValidationError(
                            f"Only {_names(limits.formats)} images are accepted "
                            f"(got {image_format or 'unknown'})."
                        )
                    self._check_size(width, height, limits)
                    frames = int(getattr(probe, "n_frames", 1) or 1)
                    animated = bool(getattr(probe, "is_animated", False)) and frames > 1
                    if animated:
                        self._check_frames(width, height, frames, limits)
                    probe.verify()
                with Image.open(io.BytesIO(data), formats=DECODERS) as image:
                    if animated:  # every frame must decode, not only the first
                        for frame in ImageSequence.Iterator(image):
                            frame.load()
                        image.seek(0)
                    image.load()
                    mode = image.mode
                    has_alpha = mode in ("RGBA", "LA") or (
                        mode == "P" and "transparency" in image.info
                    )
        except AssetValidationError:
            raise
        except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
            raise AssetValidationError(
                "The picture has too many pixels to open; save it smaller (for example at most "
                "8000 px a side) and try again."
            ) from exc
        except (OSError, ValueError, SyntaxError) as exc:
            raise AssetValidationError(
                f"The file is not a valid {_names(limits.formats)} image."
            ) from exc
        if animated and limits.max_frames <= 1:
            raise AssetValidationError("Animated images are not accepted.")
        if mode not in ALLOWED_MODES:
            raise AssetValidationError(
                f"Image color mode {mode} is not supported; save it as RGB or RGBA."
            )
        return ImageFacts(
            format=image_format, width=width, height=height, has_alpha=has_alpha, animated=animated
        )

    @staticmethod
    def _check_frames(width: int, height: int, frames: int, limits: UploadLimits) -> None:
        if limits.max_frames <= 1:
            raise AssetValidationError("Animated images are not accepted.")
        if frames > limits.max_frames:
            raise AssetValidationError(
                f"The animation has too many frames ({frames}); at most {limits.max_frames}."
            )
        if width * height * frames > limits.max_total_pixels:
            raise AssetValidationError(
                "The animation is too big to play smoothly; make it smaller or shorter "
                "(fewer frames) and try again."
            )

    @staticmethod
    def _check_size(width: int, height: int, limits: UploadLimits) -> None:
        if width < limits.min_width or height < limits.min_height:
            raise AssetValidationError(
                f"The image is too small ({width} x {height} px); minimum is "
                f"{limits.min_width} x {limits.min_height} px."
            )
        if width > limits.max_width or height > limits.max_height:
            raise AssetValidationError(
                f"The image is too large ({width} x {height} px); maximum is "
                f"{limits.max_width} x {limits.max_height} px."
            )


def _names(formats: tuple[str, ...]) -> str:
    return " or ".join(", ".join(formats).rsplit(", ", 1))


def _gif_copy(data: bytes) -> tuple[bytes, str]:
    """The same GIF (every frame, its timing and colours untouched), without its comments and
    application blocks (XMP and the like); only the loop count is kept.

    The file was fully decoded when it was uploaded, so its blocks are well formed; a broken one
    raises ValueError (treated as "not available").
    """
    out = bytearray()

    def take(at: int, n: int) -> int:
        if at + n > len(data):
            raise ValueError("truncated GIF")
        out.extend(data[at : at + n])
        return at + n

    def sub_blocks(at: int, keep: bool) -> int:
        while True:
            if at >= len(data):
                raise ValueError("truncated GIF")
            size = data[at]
            if keep:
                take(at, 1 + size)
            at += 1 + size
            if size == 0:
                return at

    if data[:6] not in (b"GIF87a", b"GIF89a") or len(data) < 13:
        raise ValueError("not a GIF")
    at = take(0, 13)
    flags = data[10]
    if flags & 0x80:
        at = take(at, 3 * (2 << (flags & 7)))
    while True:
        if at >= len(data):
            raise ValueError("truncated GIF")
        block = data[at]
        if block == 0x3B:  # trailer
            out.append(0x3B)
            return bytes(out), "image/gif"
        if block == 0x2C:  # an image: descriptor, colour table, LZW data
            local = data[at + 9] if at + 9 < len(data) else 0
            at = take(at, 10)
            if local & 0x80:
                at = take(at, 3 * (2 << (local & 7)))
            at = take(at, 1)  # LZW minimum code size
            at = sub_blocks(at, keep=True)
        elif block == 0x21 and at + 1 < len(data):
            label = data[at + 1]
            if label == 0xFE:  # comment: dropped
                at = sub_blocks(at + 2, keep=False)
            elif label == 0xFF:  # application: only the loop count (NETSCAPE2.0) stays
                name = data[at + 3 : at + 14] if at + 14 <= len(data) else b""
                keep = name == b"NETSCAPE2.0"
                if keep:
                    take(at, 2)
                at = sub_blocks(at + 2, keep=keep)
            else:  # frame timing / plain text: kept
                at = take(at, 2)
                at = sub_blocks(at, keep=True)
        else:
            raise ValueError("unexpected GIF block")


def presentation_copy(data: bytes) -> tuple[bytes, str]:
    """A copy of a stored (already validated) PNG/JPEG/GIF for participant screens.

    Only the pixels are kept, turned upright from the EXIF orientation: EXIF (GPS, camera, author),
    XMP, comments and PNG text chunks are dropped. Transparency and the colour profile are kept.
    Returns the new bytes and their MIME type.
    """
    with Image.open(io.BytesIO(data), formats=DECODERS) as source:
        if source.format == "GIF" and int(getattr(source, "n_frames", 1) or 1) > 1:
            return _gif_copy(data)
        source_format = source.format
        icc = source.info.get("icc_profile")
        transparency = source.info.get("transparency")
        upright = ImageOps.exif_transpose(source)
        upright.load()
    clean = Image.new(upright.mode, upright.size)
    if upright.mode == "P":
        palette = upright.getpalette()
        if palette is not None:
            clean.putpalette(palette)
    clean.paste(upright)
    options: dict[str, object] = {}
    if isinstance(icc, bytes):
        options["icc_profile"] = icc
    out = io.BytesIO()
    if source_format == "JPEG":
        clean.save(out, "JPEG", quality=92, **options)
        return out.getvalue(), "image/jpeg"
    if transparency is not None and clean.mode in ("P", "L", "RGB"):
        options["transparency"] = transparency
    clean.save(out, "PNG", **options)
    return out.getvalue(), "image/png"

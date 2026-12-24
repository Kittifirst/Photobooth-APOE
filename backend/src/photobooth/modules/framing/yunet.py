"""The face finder: OpenCV's YuNet model (opencv_zoo, MIT licence), shipped next to this file."""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from photobooth.modules.framing.domain import FaceBox, StillRefusedError

MODEL = Path(__file__).with_name("yunet.onnx")
DETECT_WIDTH = 640  # faces are looked for on a copy this wide: quick, and plenty for a booth
MIN_SCORE = 0.7


class YuNetFaces:
    def __init__(self, model: Path = MODEL) -> None:
        self._model = model
        self._detector: Any = None
        self._lock = threading.Lock()  # one detector, used by one request at a time

    def _ready(self) -> Any:
        if self._detector is None:
            # Read into memory: OpenCV can not open a path with non-English letters in it.
            data = np.frombuffer(self._model.read_bytes(), np.uint8)
            self._detector = cv2.FaceDetectorYN.create(
                "onnx", data, np.array([], np.uint8), (320, 320), MIN_SCORE, 0.3, 50
            )
        return self._detector

    def find(self, data: bytes) -> list[FaceBox]:
        image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        if image is None:
            raise StillRefusedError("the still is not a picture")
        height, width = image.shape[:2]
        scale = min(1.0, DETECT_WIDTH / width)
        if scale < 1.0:
            image = cv2.resize(image, (round(width * scale), round(height * scale)))
        small_h, small_w = image.shape[:2]
        with self._lock:
            detector = self._ready()
            detector.setInputSize((small_w, small_h))
            _, rows = detector.detect(image)
        faces: list[FaceBox] = []
        for row in rows if rows is not None else []:
            x, y, w, h = (float(value) for value in row[:4])
            left, top = max(0.0, x), max(0.0, y)
            right, bottom = min(float(small_w), x + w), min(float(small_h), y + h)
            if right <= left or bottom <= top:
                continue
            faces.append(
                FaceBox(
                    x=left / small_w,
                    y=top / small_h,
                    w=(right - left) / small_w,
                    h=(bottom - top) / small_h,
                    score=float(row[14]),
                )
            )
        return faces

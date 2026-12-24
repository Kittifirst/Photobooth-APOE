"""Face routes for the booth.

- POST /api/booth/faces    the faces in one still from the live camera (paired booth). The booth
                           uses them to suggest a zoom before the photos; the still is not kept.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from photobooth.core.uploads import multipart_openapi, read_upload
from photobooth.core.web import provide, require_device
from photobooth.modules.framing.domain import MAX_STILL_BYTES, FaceBox, StillRefusedError
from photobooth.modules.framing.service import FramingService

Framing = Annotated[FramingService, Depends(provide(FramingService))]

router = APIRouter(prefix="/api/booth", tags=["booth"], dependencies=[Depends(require_device)])


class FaceResponse(BaseModel):
    x: float = Field(description="Left edge, as a share of the picture's width (0 to 1).")
    y: float = Field(description="Top edge, as a share of the picture's height (0 to 1).")
    w: float = Field(description="Width, as a share of the picture's width.")
    h: float = Field(description="Height, as a share of the picture's height.")
    score: float = Field(description="How sure the finder is that this is a face (0 to 1).")

    @classmethod
    def of(cls, face: FaceBox) -> FaceResponse:
        return cls(x=face.x, y=face.y, w=face.w, h=face.h, score=face.score)


class FacesResponse(BaseModel):
    faces: list[FaceResponse] = Field(description="Every face found, biggest first.")


@router.post("/faces", response_model=FacesResponse, openapi_extra=multipart_openapi({}))
async def find_faces(request: Request, service: Framing) -> FacesResponse:
    """Where the faces are in one still from the live camera. Nothing is stored."""
    _, data = await read_upload(request, MAX_STILL_BYTES + 64 * 1024, ())
    try:
        faces = await run_in_threadpool(service.faces, data)
    except StillRefusedError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc
    return FacesResponse(faces=[FaceResponse.of(face) for face in faces])

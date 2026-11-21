from __future__ import annotations

import logging
from hashlib import sha256
from contextlib import asynccontextmanager
from dataclasses import asdict
from datetime import date
from uuid import UUID

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, ConfigDict, Field

from acne_care.adapters.sqlite_repository import SQLiteAnalysisRepository
from acne_care.api.settings import PROJECT_ROOT, Settings
from acne_care.application.analysis import AnalysisService, InvalidImage, ModelInfo
from acne_care.application.capture_context import CAPTURE_NOTE_LIMIT, CAPTURE_OPTIONS, CaptureDetails
from acne_care.application.comparison import COMPARISON_LIMIT, compare_analyses
from acne_care.ports.acne_detector import AcneDetector


class NoteUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    capture_note: str = Field(max_length=CAPTURE_NOTE_LIMIT)


def _public_record(record):
    result = {key: value for key, value in record.items() if key not in {"original_path", "annotated_path"}}
    result["original_image_url"] = f"/api/analyses/{record['id']}/image?view=original"
    result["annotated_image_url"] = f"/api/analyses/{record['id']}/image?view=annotated"
    return result


def create_app(settings: Settings | None = None, *, detector: AcneDetector | None = None,
               model_info: ModelInfo | None = None, preview_address: str | None = None) -> FastAPI:
    settings = settings or Settings.from_environment()
    if (detector is None) != (model_info is None):
        raise ValueError("injected detector and model metadata must be provided together")
    repository = SQLiteAnalysisRepository(settings.database_path)

    @asynccontextmanager
    async def lifespan(app):
        active_detector, active_info = detector, model_info
        if active_detector is None:
            from acne_care.adapters.yolo_detector import YOLOAcneDetector
            active_detector = YOLOAcneDetector(settings.weights_path, model_id=settings.model_id,
                                               expected_sha256=settings.expected_sha256,
                                               confidence_threshold=settings.confidence_threshold,
                                               image_size=settings.image_size, device=settings.device, nms_iou=settings.nms_iou)
            active_info = active_detector.info
        repository.initialize()
        settings.storage_dir.mkdir(parents=True, exist_ok=True)
        app.state.analysis_service = AnalysisService(active_detector, active_info, repository,
                                                      settings.storage_dir, max_pixels=settings.max_pixels)
        app.state.model_info = active_info
        yield

    app = FastAPI(title="acne-care", lifespan=lifespan)
    @app.middleware("http")
    async def local_request_checks(request, call_next):
        if request.method in {"POST", "PATCH", "DELETE"}:
            origin = request.headers.get("origin")
            same_origin = origin == f"{request.url.scheme}://{request.url.netloc}"
            if not same_origin and (preview_address or origin):
                return JSONResponse(status_code=403, content={"detail": "이 화면에서 직접 변경을 요청해 주세요."})
            length = request.headers.get("content-length")
            if length and length.isdigit() and int(length) > settings.max_upload_bytes + 65536:
                return JSONResponse(status_code=413, content={"detail": "사진은 10MB 이하로 선택해 주세요."})
        response = await call_next(request)
        # HTML and its modules must come from the same current local app version.
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    allowed_hosts = [preview_address] if preview_address else ["127.0.0.1", "localhost", "testserver"]
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)

    @app.get("/api/health")
    def health():
        return {
            "ready": True, "model": asdict(app.state.model_info), "max_upload_bytes": settings.max_upload_bytes,
            "capture_options": CAPTURE_OPTIONS, "capture_note_limit": CAPTURE_NOTE_LIMIT,
            "mobile_preview": preview_address is not None,
            "comparison_limit": COMPARISON_LIMIT,
        }

    @app.post("/api/analyses", status_code=201)
    def analyze(
        file: UploadFile = File(...), captured_on: date = Form(...),
        capture_lighting: str | None = Form(None), capture_angle: str | None = Form(None),
        capture_distance: str | None = Form(None), capture_filter: str | None = Form(None),
        capture_note: str | None = Form(None),
    ):
        try:
            data = file.file.read(settings.max_upload_bytes + 1)
        finally:
            file.file.close()
        if len(data) > settings.max_upload_bytes:
            raise HTTPException(413, "사진은 10MB 이하로 선택해 주세요.")
        if captured_on > date.today():
            raise HTTPException(422, "촬영일은 오늘 또는 이전 날짜를 선택해 주세요.")
        try:
            capture = CaptureDetails(
                capture_lighting=capture_lighting, capture_angle=capture_angle,
                capture_distance=capture_distance, capture_filter=capture_filter, capture_note=capture_note,
            )
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        try:
            record = app.state.analysis_service.analyze(data, captured_on, capture=capture)
        except InvalidImage as error:
            raise HTTPException(422, str(error)) from error
        except Exception as error:
            logging.getLogger(__name__).exception("Image analysis failed; no result returned")
            raise HTTPException(500, "분석을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.") from error
        return _public_record(record)

    @app.get("/api/analyses")
    def list_analyses(limit: int = Query(12, ge=1, le=100), offset: int = Query(0, ge=0)):
        listing = repository.list(limit, offset)
        return {**listing, "items": [_public_record(item) for item in listing["items"]]}

    def get_record(analysis_id):
        try:
            canonical = str(UUID(analysis_id))
        except ValueError:
            raise HTTPException(404, "분석 기록을 찾을 수 없습니다.")
        record = repository.get(canonical)
        if record is None:
            raise HTTPException(404, "분석 기록을 찾을 수 없습니다.")
        return record

    @app.get("/api/analyses/{analysis_id}")
    def analysis_detail(analysis_id: str):
        return _public_record(get_record(analysis_id))

    @app.patch("/api/analyses/{analysis_id}")
    def update_note(analysis_id: str, update: NoteUpdate):
        record = get_record(analysis_id)
        try:
            updated = app.state.analysis_service.update_note(record["id"], update.capture_note)
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        except Exception as error:
            logging.getLogger(__name__).exception("Record note update failed")
            raise HTTPException(500, "메모를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.") from error
        if updated is None:
            raise HTTPException(404, "분석 기록을 찾을 수 없습니다.")
        return _public_record(updated)

    @app.delete("/api/analyses/{analysis_id}")
    def delete_record(analysis_id: str):
        record = get_record(analysis_id)
        try:
            deleted = app.state.analysis_service.delete(record["id"])
        except Exception as error:
            logging.getLogger(__name__).exception("Record deletion failed")
            raise HTTPException(500, "기록을 삭제하지 못했습니다. 사진 파일 접근 권한을 확인한 뒤 다시 시도해 주세요.") from error
        if not deleted:
            raise HTTPException(404, "분석 기록을 찾을 수 없습니다.")
        return {"deleted": True, "id": record["id"]}

    @app.get("/api/comparisons")
    def compare_records(previous_id: str, current_id: str):
        previous, current = get_record(previous_id), get_record(current_id)
        try:
            comparison = compare_analyses(previous, current)
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        return {"previous": _public_record(previous), "current": _public_record(current),
                "comparison": comparison}

    @app.get("/api/comparisons/series")
    def compare_series(record_id: list[str] = Query(min_length=2, max_length=COMPARISON_LIMIT)):
        records = [get_record(identifier) for identifier in record_id]
        if len({record["id"] for record in records}) != len(records):
            raise HTTPException(422, "서로 다른 기록을 선택해 주세요.")
        records.sort(key=lambda record: (record["captured_on"], record["created_at"], record["id"]))
        return {
            "records": [_public_record(record) for record in records],
            "steps": [compare_analyses(previous, current) for previous, current in zip(records, records[1:])],
        }

    @app.get("/api/analyses/{analysis_id}/image")
    def analysis_image(analysis_id: str, view: str = Query("annotated", pattern="^(original|annotated)$")):
        record = get_record(analysis_id)
        image_path = settings.storage_dir / record[f"{view}_path"]
        if not image_path.is_file():
            raise HTTPException(404, "저장된 이미지 파일을 찾을 수 없습니다.")
        return FileResponse(image_path, media_type="image/jpeg", headers={"Cache-Control": "no-store"})

    web_root = PROJECT_ROOT / "web"

    @app.get("/", response_class=HTMLResponse, include_in_schema=False)
    def frontend_index():
        # Relative module imports retain this version prefix, including nested imports.
        assets = sorted(path for path in web_root.iterdir() if path.suffix in {".html", ".css", ".js"})
        digest = sha256()
        for path in assets:
            digest.update(path.name.encode())
            digest.update(path.read_bytes())
        prefix = f"/assets/{digest.hexdigest()[:16]}"
        return (web_root / "index.html").read_text(encoding="utf-8").replace(
            'href="/style.css"', f'href="{prefix}/style.css"'
        ).replace('src="/app.js"', f'src="{prefix}/app.js"')

    app.mount("/assets/{asset_version}", StaticFiles(directory=web_root), name="versioned-web")
    app.mount("/", StaticFiles(directory=web_root, html=True), name="web")
    return app

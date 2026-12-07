import logging
import re
import uuid
from typing import Annotated, Any
from urllib.parse import quote

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, get_settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
PUBLIC_DESIGN_COLUMNS = (
    "id,name,original_filename,extension,format_group,machine_brand,machine_model,"
    "category,tags,notes,file_size_bytes,mime_type,created_at"
)

app = FastAPI(title="Embroidery Design Library API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[get_settings().frontend_origin],
    allow_methods=["GET"],
    allow_headers=["Content-Type"],
)


def public_headers(settings: Settings) -> dict[str, str]:
    return {
        "apikey": settings.supabase_anon_key,
        "Authorization": f"Bearer {settings.supabase_anon_key}",
        "Content-Type": "application/json",
    }


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/designs")
async def list_designs(
    q: str = "",
    extension: str = "",
    brand: str = "",
    category: str = "",
    sort: str = "newest",
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=100),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(status_code=503, detail="Supabase is not configured on the API.")
    order = {"newest": "created_at.desc", "name": "name.asc", "size": "file_size_bytes.desc"}.get(sort)
    if order is None:
        raise HTTPException(status_code=400, detail="Unsupported sort option.")
    params: dict[str, str] = {
        "select": PUBLIC_DESIGN_COLUMNS,
        "order": order,
        "offset": str((page - 1) * page_size),
        "limit": str(page_size),
    }
    if q.strip():
        term = re.sub(r'[(),{}"]', " ", q.strip()).replace("%", "").replace("_", "")[:100].strip()
        if term:
            params["or"] = (
                f"(name.ilike.*{term}*,original_filename.ilike.*{term}*,"
                f"notes.ilike.*{term}*,tags.cs.{{{term}}})"
            )
    if extension:
        params["extension"] = f"eq.{extension.lower().lstrip('.')}"
    if brand:
        params["machine_brand"] = f"ilike.*{brand}*"
    if category:
        params["category"] = f"ilike.*{category}*"
    headers = public_headers(settings)
    headers["Prefer"] = "count=exact"
    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.get(f"{settings.api_base}/designs", params=params, headers=headers)
    if response.status_code >= 400:
        logger.warning("Supabase design search failed: %s", response.text)
        raise HTTPException(status_code=502, detail="Could not search the design library.")
    content_range = response.headers.get("content-range", "*/0").split("/")[-1]
    return {"items": response.json(), "total": int(content_range) if content_range.isdigit() else 0}


@app.get("/api/designs/{design_id}")
async def get_design(
    design_id: uuid.UUID,
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(status_code=503, detail="Supabase is not configured on the API.")
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(
            f"{settings.api_base}/designs",
            params={"id": f"eq.{design_id}", "select": PUBLIC_DESIGN_COLUMNS},
            headers=public_headers(settings),
        )
    if response.status_code >= 400:
        raise HTTPException(status_code=502, detail="Could not load design details.")
    if not response.json():
        raise HTTPException(status_code=404, detail="Design not found.")
    return response.json()[0]


@app.get("/api/recent")
async def recent_designs(
    ids: str = "",
    settings: Settings = Depends(get_settings),
) -> list[dict[str, Any]]:
    if not ids.strip():
        return []
    try:
        design_ids = [str(uuid.UUID(item)) for item in ids.split(",")[:50]]
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Recent design IDs must be valid UUIDs.") from exc
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(status_code=503, detail="Supabase is not configured on the API.")
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(
            f"{settings.api_base}/designs",
            params={"select": PUBLIC_DESIGN_COLUMNS, "id": f"in.({','.join(design_ids)})"},
            headers=public_headers(settings),
        )
    if response.status_code >= 400:
        raise HTTPException(status_code=502, detail="Could not load recent designs.")
    by_id = {row["id"]: row for row in response.json()}
    return [by_id[design_id] for design_id in design_ids if design_id in by_id]


@app.get("/api/designs/{design_id}/download")
async def download_design(
    design_id: uuid.UUID,
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(status_code=503, detail="Supabase is not configured on the API.")
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(
            f"{settings.api_base}/designs",
            params={"id": f"eq.{design_id}", "select": "storage_bucket,storage_path"},
            headers=public_headers(settings),
        )
        if response.status_code >= 400:
            raise HTTPException(status_code=502, detail="Could not authorize the download.")
        if not response.json():
            raise HTTPException(status_code=404, detail="Design not found.")
        design = response.json()[0]
        signed = await client.post(
            f"{settings.storage_base}/object/sign/{design['storage_bucket']}/{quote(design['storage_path'], safe='/')}",
            json={"expiresIn": 300},
            headers=public_headers(settings),
        )
    if signed.status_code >= 400:
        logger.warning("Supabase signed URL creation failed: %s", signed.text)
        raise HTTPException(status_code=502, detail="Could not create a secure download link.")
    result = signed.json()
    path = result.get("signedURL") or result.get("signedUrl")
    if not path:
        raise HTTPException(status_code=502, detail="Supabase returned no signed download link.")
    if path.startswith("http"):
        return {"url": path}
    return {"url": f"{settings.storage_base}{path}"}

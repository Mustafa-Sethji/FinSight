"""Read-only Starlette API. Serve only compiled React files from frontend/dist."""

import json

from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

from .agent import GUIDE, blocked, investigate
from .model import Review
from .settings import ROOT, config


def create_app(review=None):
    review = review or Review()
    model = config("FINSIGHT_MODEL", default="qwen3:8b").strip()

    def overview(request):
        return JSONResponse(
            dict(queue=review.queue(), report=review.report, guide=GUIDE, model=model)
        )

    def detail(request):
        try:
            return JSONResponse(review.detail(request.path_params["payment_id"]))
        except KeyError:
            raise HTTPException(404, "Unknown payment") from None

    async def ask(request):
        if (
            request.headers.get("content-type", "").split(";")[0].strip()
            != "application/json"
        ):
            raise HTTPException(415, "Send a JSON question")
        body = bytearray()
        async for chunk in request.stream():
            if len(body) + len(chunk) > 12288:
                raise HTTPException(413, "Request too large")
            body.extend(chunk)
        try:
            payload = json.loads(body)
        except (ValueError, RecursionError):
            raise HTTPException(400, "Invalid JSON") from None
        question = payload.get("question") if isinstance(payload, dict) else None
        if len(body) > 4096 and not (
            isinstance(payload, dict) and payload.get("history")
        ):
            raise HTTPException(413, "Request too large")
        if not isinstance(question, str) or not 1 <= len(question.strip()) <= 300:
            raise HTTPException(400, "Enter a question of 1 to 300 characters")
        history = payload.get("history", [])
        payment_id = request.path_params["payment_id"]
        if not isinstance(history, list) or len(history) > 2:
            raise HTTPException(400, "At most two previous turns are supported")
        for turn in history:
            if (
                not isinstance(turn, dict)
                or set(turn) != {"question", "answer"}
                or not isinstance(turn["question"], str)
                or not isinstance(turn["answer"], str)
                or not 1 <= len(turn["question"]) <= 300
                or not 1 <= len(turn["answer"]) <= 900
            ):
                raise HTTPException(400, "Invalid chat history")
        history = [
            turn for turn in history if not blocked(turn["question"], payment_id)
        ]
        try:
            result = await run_in_threadpool(
                investigate,
                review,
                payment_id,
                question.strip(),
                model,
                history=history,
            )
        except KeyError:
            raise HTTPException(404, "Unknown payment") from None
        return JSONResponse(result)

    routes = [
        Route("/api/overview", overview),
        Route("/api/payments/{payment_id}", detail),
        Route("/api/payments/{payment_id}/ask", ask, methods=["POST"]),
    ]
    dist = ROOT / "frontend" / "dist"
    if (dist / "index.html").is_file():
        routes.append(Mount("/", app=StaticFiles(directory=dist, html=True)))
    else:

        def setup(request):
            return JSONResponse(
                {
                    "message": "API ready. Run npm --prefix frontend run build and restart, or start the Vite dev server."
                }
            )

        routes.append(Route("/", setup))

    return Starlette(routes=routes)

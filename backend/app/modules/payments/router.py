"""Payment router (BE-07).

Two distinct callback contracts:

- ``POST /ipn`` — server-to-server IPN. The receiver durably commits the
  event and only then returns HTTP 200. A storage failure returns 5xx so the
  provider retries delivery. No gateway verification happens in-request.
- Browser ``success``/``fail``/``cancel`` returns — the event is recorded the
  same way, then the user is redirected (303) to the frontend processing
  page, which polls ``GET /payments/{id}``. The browser result is never
  treated as the final payment status; the async worker verifies and
  finalizes from the gateway search API.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Path, Request, status
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import User, get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.modules.payments.schema import PaymentInitiateRequest, PaymentRead, PaymentInitiateResponse
from app.modules.payments.service import PaymentError, PaymentService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/payments", tags=["Payments"])


def get_payment_service(db: AsyncSession = Depends(get_db)):
    return PaymentService(db)


async def _extract_payload(request: Request) -> dict:
    """Read a callback body as JSON or form data (AmarPay browser returns POST form)."""
    content_type = request.headers.get("content-type", "")
    try:
        if "form" in content_type:
            form = await request.form()
            return {str(k): v for k, v in form.items()}
        body = await request.json()
        return body if isinstance(body, dict) else {"value": body}
    except Exception:  # noqa: BLE001 - empty/non-JSON body becomes {}
        return {}


def _frontend_base_url() -> str:
    configured = (getattr(settings, "FRONTEND_BASE_URL", "") or "").strip()
    if configured:
        return configured.rstrip("/")
    origins = settings.cors_origins
    return origins[0].rstrip("/") if origins else "http://localhost:3000"


def _payment_error_response(exc: PaymentError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail={"detail": exc.message, "code": exc.code})


@router.post("/initiate", response_model=PaymentInitiateResponse, status_code=status.HTTP_201_CREATED)
async def initiate_payment(
    data: PaymentInitiateRequest,
    user: User = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    try:
        result = await service.initiate_payment(
            order_id=data.order_id,
            user_id=str(user.id),
            user_email=getattr(user, "email", "test@test.com"),
            user_name=getattr(user, "full_name", "Customer"),
        )
        return PaymentInitiateResponse(**result)
    except PaymentError as e:
        raise _payment_error_response(e) from e


@router.get("/{payment_id}", response_model=PaymentRead)
async def get_payment(
    payment_id: str = Path(...),
    user: User = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    try:
        data = await service.get_payment(payment_id, user)
        return PaymentRead(**{k: v for k, v in data.items() if k in PaymentRead.model_fields})
    except PaymentError as e:
        raise _payment_error_response(e) from e


@router.post("/{payment_id}/verify")
async def verify_payment(
    payment_id: str = Path(...),
    user: User = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    # Verification is keyed by the immutable merchant transaction ID.
    try:
        payment = await service.get_payment(payment_id, user)
        merchant_tran_id = (
            payment.get("merchant_tran_id") or payment.get("provider_reference") or payment_id
        )
        result = await service.verify_payment(str(merchant_tran_id))
        return result
    except PaymentError as e:
        raise _payment_error_response(e) from e


async def _receive_ipn(request: Request, service: PaymentService) -> JSONResponse:
    payload = await _extract_payload(request)
    try:
        result = await service.receive_callback(payload)
    except PaymentError as e:
        # Storage failures surface as 503 (see service) so the provider retries.
        raise _payment_error_response(e) from e
    return JSONResponse(status_code=status.HTTP_200_OK, content=result)


@router.post("/ipn")
async def ipn(request: Request, service: PaymentService = Depends(get_payment_service)):
    """Durable IPN acknowledgement: 200 only after the event commit."""
    return await _receive_ipn(request, service)


async def _browser_return(request: Request, service: PaymentService) -> RedirectResponse:
    payload = await _extract_payload(request)
    try:
        result = await service.receive_callback(payload)
    except PaymentError as e:
        raise _payment_error_response(e) from e

    # The browser result is advisory only — send the user to the processing
    # page, which polls GET /payments/{id} until the worker finalizes.
    frontend = _frontend_base_url()
    payment_id = result.get("payment_id") or payload.get("opt_b")
    if payment_id:
        target = f"{frontend}/payment/processing/{payment_id}"
    else:
        target = f"{frontend}/?payment_event=received"
    logger.info("Browser payment return recorded; redirecting to %s", target)
    return RedirectResponse(url=target, status_code=status.HTTP_303_SEE_OTHER)


@router.post("/callback/success")
async def callback_success(request: Request, service: PaymentService = Depends(get_payment_service)):
    return await _browser_return(request, service)


@router.post("/callback/fail")
async def callback_fail(request: Request, service: PaymentService = Depends(get_payment_service)):
    return await _browser_return(request, service)


@router.post("/callback/cancel")
async def callback_cancel(request: Request, service: PaymentService = Depends(get_payment_service)):
    return await _browser_return(request, service)

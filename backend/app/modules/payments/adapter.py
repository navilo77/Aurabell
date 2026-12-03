"""AmarPay payment gateway adapter.

Implements the provider-independent :class:`PaymentProvider` contract. All
AmarPay-specific field names and status codes live here and are translated to
the provider-agnostic dataclasses in :mod:`app.modules.payments.base`.

No credentials are hardcoded; configuration is supplied via ``settings``.
"""

from __future__ import annotations

from typing import Any
from urllib.parse import urlencode

import httpx

from app.modules.payments.base import (
    STATUS_FAILED,
    STATUS_PAID,
    STATUS_PENDING,
    NormalizedCallback,
    PaymentInitRequest,
    PaymentInitResult,
    PaymentProvider,
    PaymentVerifyResult,
)

# Backward-compatible re-exports (older code/tests import these from adapter).
__all__ = [
    "AmarPayGateway",
    "PaymentInitResult",
    "PaymentVerifyResult",
]


class AmarPayGateway(PaymentProvider):
    """AmarPay gateway adapter. All AmarPay-specific logic lives here."""

    name = "amarpay"

    def __init__(
        self,
        store_id: str,
        signature_key: str,
        base_url: str,
        environment: str = "sandbox",
    ) -> None:
        self.store_id = store_id
        self.signature_key = signature_key
        self.base_url = base_url.rstrip("/")
        self.environment = environment

    def _init_url(self) -> str:
        return f"{self.base_url}/jsonpost.php"

    def _verify_url(self) -> str:
        return f"{self.base_url}/api/v1/trxcheck/request.php"

    async def initiate_payment(self, request: PaymentInitRequest) -> PaymentInitResult:
        meta = request.metadata or {}
        payload: dict[str, Any] = {
            "store_id": self.store_id,
            "signature_key": self.signature_key,
            "cus_name": request.customer_name,
            "cus_email": request.customer_email,
            "cus_phone": request.customer_phone,
            "cus_add1": request.address,
            "cus_add2": request.address,
            "cus_city": request.city,
            "cus_country": request.country,
            "amount": request.amount,
            "tran_id": request.provider_reference,
            "currency": request.currency,
            "success_url": request.success_url,
            "fail_url": request.fail_url,
            "cancel_url": request.cancel_url,
            "desc": request.description,
            "type": "json",
        }
        # Provider-specific passthrough carried in metadata.
        if meta.get("order_id") is not None:
            payload["opt_a"] = str(meta["order_id"])
        if meta.get("payment_id") is not None:
            payload["opt_b"] = str(meta["payment_id"])

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(self._init_url(), json=payload)
                data = resp.json()
        except Exception as exc:  # noqa: BLE001 - normalize any transport error
            return PaymentInitResult(success=False, error=str(exc))

        if data.get("result") == "true" and data.get("payment_url"):
            return PaymentInitResult(
                success=True,
                payment_url=data["payment_url"],
                provider_reference=data.get("pg_txnid"),
                raw_response=data,
            )
        return PaymentInitResult(
            success=False, raw_response=data, error=data.get("error") or "initiation failed"
        )

    async def verify_transaction(self, provider_reference: str) -> PaymentVerifyResult:
        params = {
            "request_id": provider_reference,
            "store_id": self.store_id,
            "signature_key": self.signature_key,
            "type": "json",
        }
        url = f"{self._verify_url()}?{urlencode(params)}"
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.get(url)
                data = resp.json()
        except Exception as exc:  # noqa: BLE001
            return PaymentVerifyResult(success=False, error=str(exc))

        provider_status = data.get("pay_status")
        return PaymentVerifyResult(
            success=True,
            status=self.normalize_status(provider_status, data.get("status_code")),
            amount=data.get("amount"),
            currency=data.get("currency"),
            provider_reference=data.get("pg_txnid"),
            raw_response=data,
            provider_status=provider_status,
        )

    def parse_callback(self, payload: dict) -> NormalizedCallback:
        return NormalizedCallback(
            provider=self.name,
            status=self.normalize_status(payload.get("pay_status"), payload.get("status_code")),
            amount=payload.get("amount"),
            currency=payload.get("currency"),
            provider_reference=payload.get("pg_txnid") or payload.get("mer_txnid"),
            order_id=payload.get("opt_a"),
            event_id=payload.get("pg_txnid") or payload.get("mer_txnid"),
            raw=payload,
        )

    def normalize_status(self, provider_status: str | None, status_code: str | None = None) -> str:
        if status_code == "2" or provider_status == "Successful":
            return STATUS_PAID
        if provider_status in ("Failed", "Cancelled"):
            return STATUS_FAILED
        return STATUS_PENDING
"""Configuration-driven payment provider factory / selector.

Maps ``settings.PAYMENT_PROVIDER`` to a concrete :class:`PaymentProvider`.
Adding a new provider requires only a new builder here + an adapter class; the
:class:`~app.modules.payments.service.PaymentService` never changes.

- ``amarpay``    -> real adapter (requires credentials)
- ``bkash``      -> placeholder (registered, raises ProviderNotImplementedError)
- ``sslcommerz`` -> placeholder (registered, raises ProviderNotImplementedError)

Unknown names raise :class:`UnsupportedProviderError`; a known provider without
credentials raises :class:`ProviderNotConfiguredError`.
"""

from __future__ import annotations

from app.core.config import settings
from app.modules.payments.adapter import AmarPayGateway
from app.modules.payments.base import (
    NormalizedCallback,
    PaymentInitRequest,
    PaymentInitResult,
    PaymentProvider,
    PaymentVerifyResult,
    ProviderNotConfiguredError,
    ProviderNotImplementedError,
    UnsupportedProviderError,
)


class _PlaceholderProvider(PaymentProvider):
    """Registered but unimplemented provider. Fails clearly and safely."""

    def __init__(self, name: str) -> None:
        self.name = name

    async def initiate_payment(self, request: PaymentInitRequest) -> PaymentInitResult:
        raise ProviderNotImplementedError(f"{self.name} payment provider is not implemented yet")

    async def verify_transaction(self, provider_reference: str) -> PaymentVerifyResult:
        raise ProviderNotImplementedError(f"{self.name} payment provider is not implemented yet")

    def parse_callback(self, payload: dict) -> NormalizedCallback:
        raise ProviderNotImplementedError(f"{self.name} payment provider is not implemented yet")


def _build_amarpay() -> PaymentProvider:
    store_id = getattr(settings, "AMARPAY_STORE_ID", None)
    signature_key = getattr(settings, "AMARPAY_SIGNATURE_KEY", None)
    if not store_id or not signature_key:
        raise ProviderNotConfiguredError(
            "AmarPay selected but AMARPAY_STORE_ID / AMARPAY_SIGNATURE_KEY are not configured"
        )
    return AmarPayGateway(
        store_id=store_id,
        signature_key=signature_key,
        base_url=getattr(settings, "AMARPAY_BASE_URL", "https://sandbox.aamarpay.com"),
        environment=getattr(settings, "AMARPAY_ENVIRONMENT", "sandbox"),
    )


def _build_bkash() -> PaymentProvider:
    return _PlaceholderProvider("bkash")


def _build_sslcommerz() -> PaymentProvider:
    return _PlaceholderProvider("sslcommerz")


_BUILDERS = {
    "amarpay": _build_amarpay,
    "bkash": _build_bkash,
    "sslcommerz": _build_sslcommerz,
}


def available_providers() -> list[str]:
    """Return the registered provider names."""
    return sorted(_BUILDERS)


def create_provider(name: str | None = None) -> PaymentProvider:
    """Instantiate the configured (or named) provider.

    Raises:
        UnsupportedProviderError: unknown provider name.
        ProviderNotConfiguredError: known provider missing credentials.
    """
    selected = (name or getattr(settings, "PAYMENT_PROVIDER", "amarpay")).strip().lower()
    builder = _BUILDERS.get(selected)
    if builder is None:
        raise UnsupportedProviderError(
            f"Unsupported payment provider '{selected}'. "
            f"Available: {', '.join(available_providers())}"
        )
    return builder()
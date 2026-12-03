"""Provider-independent payment gateway contract.

All payment providers (AmarPay, bKash, SSLCommerz, future) implement
:class:`PaymentProvider`. The core :class:`~app.modules.payments.service.PaymentService`
depends only on this interface, never on a concrete provider.

Provider-specific status names and payload shapes stay inside each adapter; the
adapter normalizes them into the application's own payment states
(``pending`` / ``authorized`` / ``paid`` / ``failed`` / ``partially_refunded`` /
``refunded``) and into the provider-agnostic dataclasses defined here.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

# Application payment states (mirror the payments.status CHECK constraint).
STATUS_PENDING = "pending"
STATUS_AUTHORIZED = "authorized"
STATUS_PAID = "paid"
STATUS_FAILED = "failed"
STATUS_PARTIALLY_REFUNDED = "partially_refunded"
STATUS_REFUNDED = "refunded"

VALID_STATUSES = frozenset(
    {
        STATUS_PENDING,
        STATUS_AUTHORIZED,
        STATUS_PAID,
        STATUS_FAILED,
        STATUS_PARTIALLY_REFUNDED,
        STATUS_REFUNDED,
    }
)


class PaymentProviderError(Exception):
    """Base error for provider abstraction failures."""


class UnsupportedProviderError(PaymentProviderError):
    """Raised when the configured provider name is not registered."""


class ProviderNotConfiguredError(PaymentProviderError):
    """Raised when a provider is selected but required credentials are missing."""


class ProviderNotImplementedError(PaymentProviderError):
    """Raised by placeholder adapters that are not implemented yet."""


@dataclass
class PaymentInitRequest:
    """Provider-agnostic payment initiation parameters.

    Built by the service from the order + customer; adapters translate it into
    their own API fields. No provider-specific field names leak into the core.
    """

    provider_reference: str
    amount: str
    currency: str
    customer_name: str
    customer_email: str
    customer_phone: str
    address: str
    city: str
    country: str
    success_url: str
    fail_url: str
    cancel_url: str
    description: str
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class PaymentInitResult:
    """Normalized result of initiating a payment."""

    success: bool
    payment_url: str | None = None
    provider_reference: str | None = None
    raw_response: dict | None = None
    error: str | None = None

    @property
    def transaction_id(self) -> str | None:
        """Backward-compatible alias for ``provider_reference``."""
        return self.provider_reference


@dataclass
class PaymentVerifyResult:
    """Normalized result of verifying a transaction with the provider."""

    success: bool
    status: str | None = None
    amount: str | None = None
    currency: str | None = None
    provider_reference: str | None = None
    raw_response: dict | None = None
    error: str | None = None
    provider_status: str | None = None


@dataclass
class NormalizedCallback:
    """Provider-independent representation of a callback/webhook/IPN."""

    provider: str
    status: str | None = None
    amount: str | None = None
    currency: str | None = None
    provider_reference: str | None = None
    order_id: str | None = None
    event_id: str | None = None
    raw: dict[str, Any] = field(default_factory=dict)


class PaymentProvider(ABC):
    """Contract every payment gateway adapter must implement."""

    #: short provider identifier, e.g. ``"amarpay"`` (matches payments.provider)
    name: str = ""

    @abstractmethod
    async def initiate_payment(self, request: PaymentInitRequest) -> PaymentInitResult:
        """Create a payment session with the provider and return a redirect URL."""

    @abstractmethod
    async def verify_transaction(self, provider_reference: str) -> PaymentVerifyResult:
        """Verify a transaction server-side and return a normalized result."""

    @abstractmethod
    def parse_callback(self, payload: dict) -> NormalizedCallback:
        """Translate a provider-specific callback payload into the common form."""

    def normalize_status(self, provider_status: str | None, status_code: str | None = None) -> str:
        """Map a provider status to an application status.

        Default implementation returns ``pending`` for anything unrecognized;
        concrete adapters override this with their own mapping.
        """
        return STATUS_PENDING
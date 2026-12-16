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

    Identity: ``merchant_tran_id`` is the Aurabell-generated immutable ID sent
    to the provider as its merchant transaction reference. ``provider_reference``
    is a backward-compatible alias kept in sync with ``merchant_tran_id``.
    """

    provider_reference: str = ""
    amount: str = ""
    currency: str = ""
    customer_name: str = ""
    customer_email: str = ""
    customer_phone: str = ""
    address: str = ""
    city: str = ""
    country: str = ""
    success_url: str = ""
    fail_url: str = ""
    cancel_url: str = ""
    description: str = ""
    metadata: dict[str, Any] = field(default_factory=dict)
    merchant_tran_id: str = ""

    def __post_init__(self) -> None:
        if not self.merchant_tran_id and self.provider_reference:
            self.merchant_tran_id = self.provider_reference
        if not self.provider_reference and self.merchant_tran_id:
            self.provider_reference = self.merchant_tran_id


@dataclass
class PaymentInitResult:
    """Normalized result of initiating a payment.

    ``provider_txn_id`` is the gateway's own transaction ID (AmarPay
    ``pg_txnid``) when the initiation response carries one; it is stored
    separately and never overwrites the merchant transaction ID.
    ``provider_reference`` is a backward-compatible alias of
    ``provider_txn_id``.
    """

    success: bool
    payment_url: str | None = None
    provider_reference: str | None = None
    raw_response: dict | None = None
    error: str | None = None
    provider_txn_id: str | None = None
    merchant_tran_id: str | None = None

    def __post_init__(self) -> None:
        if not self.provider_txn_id and self.provider_reference:
            self.provider_txn_id = self.provider_reference
        if not self.provider_reference and self.provider_txn_id:
            self.provider_reference = self.provider_txn_id

    @property
    def transaction_id(self) -> str | None:
        """Backward-compatible alias for ``provider_reference``."""
        return self.provider_reference


@dataclass
class PaymentVerifyResult:
    """Normalized result of verifying a transaction with the provider.

    ``merchant_tran_id`` echoes the merchant transaction ID when the provider
    returns one; ``provider_txn_id`` is the gateway transaction ID.
    ``provider_reference`` is a backward-compatible alias of
    ``provider_txn_id``. ``status_contradiction`` is True when the provider's
    status code and status text disagree (e.g. code says paid, text says
    failed) — in that case ``status`` is None and the result must not be
    trusted to finalize a payment.
    """

    success: bool
    status: str | None = None
    amount: str | None = None
    currency: str | None = None
    provider_reference: str | None = None
    raw_response: dict | None = None
    error: str | None = None
    provider_status: str | None = None
    merchant_tran_id: str | None = None
    provider_txn_id: str | None = None
    status_code: str | None = None
    status_contradiction: bool = False

    def __post_init__(self) -> None:
        if not self.provider_txn_id and self.provider_reference:
            self.provider_txn_id = self.provider_reference
        if not self.provider_reference and self.provider_txn_id:
            self.provider_reference = self.provider_txn_id


@dataclass
class NormalizedCallback:
    """Provider-independent representation of a callback/webhook/IPN.

    ``merchant_tran_id`` and ``provider_txn_id`` are kept strictly separate.
    ``provider_reference`` is a backward-compatible alias (gateway ID when
    present, otherwise the merchant ID). ``payment_id`` carries our own
    payment UUID when the provider echoes it back (e.g. AmarPay ``opt_b``).
    """

    provider: str
    status: str | None = None
    amount: str | None = None
    currency: str | None = None
    provider_reference: str | None = None
    order_id: str | None = None
    event_id: str | None = None
    raw: dict[str, Any] = field(default_factory=dict)
    merchant_tran_id: str | None = None
    provider_txn_id: str | None = None
    payment_id: str | None = None

    def __post_init__(self) -> None:
        if not self.provider_txn_id and self.provider_reference and self.merchant_tran_id:
            self.provider_txn_id = self.provider_reference
        if self.provider_reference and not self.provider_txn_id and not self.merchant_tran_id:
            self.provider_txn_id = self.provider_reference
        if not self.provider_reference:
            self.provider_reference = self.provider_txn_id or self.merchant_tran_id


class PaymentProvider(ABC):
    """Contract every payment gateway adapter must implement."""

    #: short provider identifier, e.g. ``"amarpay"`` (matches payments.provider)
    name: str = ""

    @abstractmethod
    async def initiate_payment(self, request: PaymentInitRequest) -> PaymentInitResult:
        """Create a payment session with the provider and return a redirect URL."""

    @abstractmethod
    async def verify_transaction(self, provider_reference: str) -> PaymentVerifyResult:
        """Verify a transaction server-side and return a normalized result.

        ``provider_reference`` is the merchant transaction ID (the reference
        we sent at initiation; AmarPay expects it as ``request_id``).
        """

    @abstractmethod
    def parse_callback(self, payload: dict) -> NormalizedCallback:
        """Translate a provider-specific callback payload into the common form."""

    def normalize_status(self, provider_status: str | None, status_code: str | None = None) -> str:
        """Map a provider status to an application status.

        Default implementation returns ``pending`` for anything unrecognized;
        concrete adapters override this with their own mapping.
        """
        return STATUS_PENDING
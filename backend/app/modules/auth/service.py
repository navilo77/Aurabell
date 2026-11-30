"""Auth service - Supabase GoTrue integration.

Handles user authentication flows using Supabase Auth:
- Email/password login
- User registration
- OTP (magic link) request/verify
- Token refresh
"""

from __future__ import annotations

import asyncio
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from supabase import create_client

from app.core.config import settings
from app.core.exceptions import AuthError, InvalidTokenError, RateLimitExceeded
from app.modules.auth.schema import (
    OTPRequest,
    OTPVerify,
    RefreshTokenRequest,
    Token,
    UserLogin,
    UserRegister,
)


class AuthService:
    """Supabase Auth service wrapper.

    All Supabase client calls are wrapped in asyncio.to_thread to avoid
    blocking the event loop, since the Supabase Python client is synchronous.
    """

    def __init__(self) -> None:
        self._client = create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)
        self._admin_client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)

    # ─── Email/Password Auth ────────────────────────────────────────────────

    async def login(self, credentials: UserLogin) -> Token:
        """Authenticate user with email and password."""
        try:
            resp = await asyncio.to_thread(
                self._client.auth.sign_in_with_password,
                {
                    "email": credentials.email,
                    "password": credentials.password,
                },
            )
        except Exception as e:
            raise AuthError(message=f"Login failed: {e}", code="LOGIN_FAILED") from e

        if not resp.session:
            raise InvalidTokenError(message="Invalid credentials")

        return Token(
            access_token=resp.session.access_token,
            refresh_token=resp.session.refresh_token,
            expires_in=resp.session.expires_in,
        )

    async def register(self, data: UserRegister, db: AsyncSession) -> Token:
        """Register new user with email and password.

        Creates the Supabase Auth user, then creates the corresponding
        ``public.profiles`` row. Raises if profile creation fails so the
        registration is never silently successful without a profile.

        Args:
            data: Registration request (email, password, full_name, phone).
            db: Async database session for profile creation (required).

        Returns:
            Token with access + refresh tokens when a session exists;
            empty Token when email confirmation is required.

        Raises:
            AuthError: Supabase signup failed, profile creation failed,
                or profile already exists.
        """
        try:
            resp = await asyncio.to_thread(
                self._client.auth.sign_up,
                {
                    "email": data.email,
                    "password": data.password,
                    "options": {
                        "data": {
                            "full_name": data.full_name,
                            "phone": data.phone,
                        }
                    },
                },
            )
        except Exception as e:
            raise AuthError(message=f"Registration failed: {e}", code="REGISTRATION_FAILED") from e

        auth_user_id = resp.user.id if resp.user else None

        # Create application profile row (required for /users/me to work)
        if auth_user_id:
            try:
                await db.execute(
                    text(
                        "INSERT INTO public.profiles (id, email, full_name, phone, status) "
                        "VALUES (:id, :email, :full_name, :phone, 'active')"
                    ),
                    {
                        "id": auth_user_id,
                        "email": data.email,
                        "full_name": data.full_name,
                        "phone": data.phone,
                    },
                )
                await db.commit()
            except IntegrityError as e:
                await db.rollback()
                raise AuthError(
                    message="Profile already exists for this user",
                    code="PROFILE_ALREADY_EXISTS",
                    status_code=409,
                ) from e
            except Exception as e:
                await db.rollback()
                raise AuthError(
                    message=f"Profile creation failed: {e}",
                    code="PROFILE_CREATION_FAILED",
                    status_code=500,
                ) from e

        if not resp.session:
            # Email confirmation required - no session yet
            return Token(
                access_token="",
                refresh_token="",
                expires_in=0,
            )

        return Token(
            access_token=resp.session.access_token,
            refresh_token=resp.session.refresh_token,
            expires_in=resp.session.expires_in,
        )

    # ─── OTP (Magic Link) Auth ──────────────────────────────────────────────

    async def request_otp(self, data: OTPRequest) -> None:
        """Send OTP/magic link to user's email."""
        try:
            await asyncio.to_thread(
                self._client.auth.sign_in_with_otp,
                {
                    "email": data.email,
                    "options": {"should_create_user": True},
                },
            )
        except Exception as e:
            raise AuthError(message=f"OTP request failed: {e}", code="OTP_REQUEST_FAILED") from e

    async def verify_otp(self, data: OTPVerify, db: AsyncSession) -> Token:
        """Verify OTP code and return tokens.

        Creates the ``public.profiles`` row idempotently (ON CONFLICT DO NOTHING)
        when no profile exists for the auth user, so OTP login works like
        register/login and ``/users/me`` resolves on first login.
        """
        try:
            resp = await asyncio.to_thread(
                self._client.auth.verify_otp,
                {
                    "email": data.email,
                    "token": data.code,
                    "type": "email",
                },
            )
        except Exception as e:
            raise AuthError(message=f"OTP verification failed: {e}", code="OTP_VERIFICATION_FAILED") from e

        if not resp.session:
            raise InvalidTokenError(message="Invalid or expired OTP code")

        # Idempotent profile creation from auth user id + email
        auth_user_id = resp.user.id if resp.user else None
        email = resp.user.email if (resp.user and resp.user.email) else data.email
        if auth_user_id:
            try:
                await db.execute(
                    text(
                        "INSERT INTO public.profiles (id, email, full_name, phone, status) "
                        "VALUES (:id, :email, '', '', 'active') "
                        "ON CONFLICT (id) DO NOTHING"
                    ),
                    {"id": auth_user_id, "email": email},
                )
                await db.commit()
            except IntegrityError:
                await db.rollback()
            except Exception as e:
                await db.rollback()
                raise AuthError(
                    message=f"Profile creation failed: {e}",
                    code="PROFILE_CREATION_FAILED",
                    status_code=500,
                ) from e

        return Token(
            access_token=resp.session.access_token,
            refresh_token=resp.session.refresh_token,
            expires_in=resp.session.expires_in,
        )

    # ─── Token Management ───────────────────────────────────────────────────

    async def refresh_token(self, data: RefreshTokenRequest) -> Token:
        """Refresh access token using refresh token."""
        try:
            resp = await asyncio.to_thread(
                self._client.auth.refresh_session,
                data.refresh_token,
            )
        except Exception as e:
            raise AuthError(message=f"Token refresh failed: {e}", code="TOKEN_REFRESH_FAILED") from e

        if not resp.session:
            raise InvalidTokenError(message="Invalid or expired refresh token")

        return Token(
            access_token=resp.session.access_token,
            refresh_token=resp.session.refresh_token,
            expires_in=resp.session.expires_in,
        )

    async def logout(self, access_token: str | None = None) -> None:
        """Sign out user (revokes session server-side via Supabase admin API).

        Revokes the session identified by ``access_token`` through
        ``auth.admin.sign_out(jwt)``. When no token is available the call is
        skipped; the router still clears both cookies.
        """
        if not access_token:
            return
        try:
            await asyncio.to_thread(
                self._admin_client.auth.admin.sign_out, access_token
            )
        except Exception:
            # Best effort - token may already be expired or revoked
            pass

    # ─── Admin Operations (service role) ────────────────────────────────────

    async def admin_get_user(self, user_id: str):
        """Get user by ID (admin only)."""
        return await asyncio.to_thread(self._admin_client.auth.admin.get_user_by_id, user_id)

    async def admin_delete_user(self, user_id: str) -> None:
        """Delete user (admin only)."""
        await asyncio.to_thread(self._admin_client.auth.admin.delete_user, user_id)

    async def admin_update_user(self, user_id: str, data: dict):
        """Update user metadata (admin only)."""
        return await asyncio.to_thread(self._admin_client.auth.admin.update_user_by_id, user_id, data)


# ─── Singleton Instance ─────────────────────────────────────────────────────

_auth_service: AuthService | None = None


def get_auth_service() -> AuthService:
    """Get or create AuthService singleton."""
    global _auth_service
    if _auth_service is None:
        _auth_service = AuthService()
    return _auth_service
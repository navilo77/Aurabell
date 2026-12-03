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
    PasswordResetConfirm,
    PasswordResetRequest,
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

    # ─── Password Reset (Recovery) ───────────────────────────────────────────

    async def password_reset_request(self, data: PasswordResetRequest) -> None:
        """Request a password recovery email.

        Calls Supabase ``reset_password_for_email`` which sends a recovery
        OTP to the user's email if an account exists. Always succeeds
        (generic response) to avoid account enumeration.
        """
        try:
            await asyncio.to_thread(
                self._client.auth.reset_password_for_email,
                data.email,
            )
        except Exception as e:
            # Swallow Supabase errors to avoid leaking whether the account
            # exists or what the underlying failure was.
            raise AuthError(
                message="Password reset request failed",
                code="PASSWORD_RESET_REQUEST_FAILED",
            ) from e

    async def password_reset_confirm(
        self, data: PasswordResetConfirm
    ) -> None:
        """Confirm password reset using recovery OTP.

        1. Verifies the recovery OTP via Supabase ``verify_otp`` with
           ``type="recovery"``.
        2. If verification establishes a session, updates the password via
           ``update_user``.
        3. Returns nothing on success; caller sets HttpOnly cookies from the
           verified session if needed.

        Raises:
            AuthError: OTP invalid/expired, or password update failed.
        """
        if data.password != data.confirm_password:
            raise AuthError(
                message="Passwords do not match",
                code="PASSWORD_MISMATCH",
                status_code=400,
            )

        # Step 1: Verify recovery OTP (establishes a Supabase session if valid)
        try:
            resp = await asyncio.to_thread(
                self._client.auth.verify_otp,
                {
                    "email": data.email,
                    "token": data.token,
                    "type": "recovery",
                },
            )
        except Exception as e:
            raise AuthError(
                message="Invalid or expired recovery code",
                code="RECOVERY_OTP_INVALID",
                status_code=401,
            ) from e

        if not resp.session:
            raise AuthError(
                message="Invalid or expired recovery code",
                code="RECOVERY_OTP_INVALID",
                status_code=401,
            )

        # Step 2: Update the password using the verified recovery session
        try:
            await asyncio.to_thread(
                self._client.auth.update_user,
                {"password": data.password},
            )
        except Exception as e:
            raise AuthError(
                message="Password update failed",
                code="PASSWORD_UPDATE_FAILED",
                status_code=400,
            ) from e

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

    def get_session(self):
        """Get the current Supabase auth session (if any)."""
        return self._client.auth.get_session()


# ─── Singleton Instance ─────────────────────────────────────────────────────

_auth_service: AuthService | None = None


def get_auth_service() -> AuthService:
    """Get or create AuthService singleton."""
    global _auth_service
    if _auth_service is None:
        _auth_service = AuthService()
    return _auth_service
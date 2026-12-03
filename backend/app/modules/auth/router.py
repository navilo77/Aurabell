"""Auth router - authentication endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import AuthError
from app.modules.auth.schema import (
    AuthErrorResponse,
    OTPRequest,
    OTPVerify,
    PasswordResetConfirm,
    PasswordResetRequest,
    PasswordResetResponse,
    RefreshTokenRequest,
    Token,
    UserLogin,
    UserRegister,
)
from app.modules.auth.service import get_auth_service
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/login",
    response_model=Token,
    responses={
        401: {"model": AuthErrorResponse, "description": "Invalid credentials"},
        429: {"model": AuthErrorResponse, "description": "Rate limited"},
    },
    summary="User login with email and password",
)
async def login(credentials: UserLogin, response: Response) -> Token:
    """Authenticate user and return access + refresh tokens."""
    try:
        token = await get_auth_service().login(credentials)
    except AuthError as e:
        raise HTTPException(status_code=e.status_code, detail={"detail": e.message, "code": e.code}) from e
    response.set_cookie("aura_access_token", token.access_token, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, domain=settings.SESSION_COOKIE_DOMAIN, path="/", max_age=token.expires_in)
    response.set_cookie("aura_refresh_token", token.refresh_token, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, domain=settings.SESSION_COOKIE_DOMAIN, path="/", max_age=settings.SESSION_COOKIE_MAX_AGE)
    return token


@router.post(
    "/register",
    response_model=Token,
    status_code=status.HTTP_201_CREATED,
    responses={
        400: {"model": AuthErrorResponse, "description": "Registration failed"},
        429: {"model": AuthErrorResponse, "description": "Rate limited"},
    },
    summary="Register new user",
)
async def register(
    data: UserRegister,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> Token:
    """Register a new user account. May require email confirmation."""
    try:
        token = await get_auth_service().register(data, db)
    except AuthError as e:
        raise HTTPException(status_code=e.status_code, detail={"detail": e.message, "code": e.code}) from e
    if token.access_token:
        response.set_cookie("aura_access_token", token.access_token, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, domain=settings.SESSION_COOKIE_DOMAIN, path="/", max_age=token.expires_in)
        response.set_cookie("aura_refresh_token", token.refresh_token, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, domain=settings.SESSION_COOKIE_DOMAIN, path="/", max_age=settings.SESSION_COOKIE_MAX_AGE)
    return token


@router.post(
    "/otp/request",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={
        400: {"model": AuthErrorResponse, "description": "OTP request failed"},
        429: {"model": AuthErrorResponse, "description": "Rate limited"},
    },
    summary="Request OTP/magic link via email",
)
async def request_otp(data: OTPRequest) -> Response:
    """Send OTP (magic link) to user's email for passwordless login."""
    try:
        await get_auth_service().request_otp(data)
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    except AuthError as e:
        raise HTTPException(status_code=e.status_code, detail={"detail": e.message, "code": e.code}) from e


@router.post(
    "/otp/verify",
    response_model=Token,
    responses={
        401: {"model": AuthErrorResponse, "description": "Invalid or expired OTP"},
        429: {"model": AuthErrorResponse, "description": "Rate limited"},
    },
    summary="Verify OTP code and get tokens",
)
async def verify_otp(
    data: OTPVerify,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> Token:
    """Verify OTP code received via email and return tokens."""
    try:
        token = await get_auth_service().verify_otp(data, db)
    except AuthError as e:
        raise HTTPException(status_code=e.status_code, detail={"detail": e.message, "code": e.code}) from e
    response.set_cookie("aura_access_token", token.access_token, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, domain=settings.SESSION_COOKIE_DOMAIN, path="/", max_age=token.expires_in)
    response.set_cookie("aura_refresh_token", token.refresh_token, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, domain=settings.SESSION_COOKIE_DOMAIN, path="/", max_age=settings.SESSION_COOKIE_MAX_AGE)
    return token


@router.post(
    "/refresh",
    response_model=Token,
    responses={
        401: {"model": AuthErrorResponse, "description": "Invalid or expired refresh token"},
    },
    summary="Refresh access token",
)
async def refresh_token(
    request: Request,
    data: RefreshTokenRequest,
    response: Response,
) -> Token:
    """Get new access token using refresh token.

    Preferred source: HttpOnly ``aura_refresh_token`` cookie.
    Request body is a temporary migration fallback.
    """
    # Preferred source: HttpOnly cookie; body as migration fallback
    refresh_token = request.cookies.get("aura_refresh_token")
    if not isinstance(refresh_token, str):
        refresh_token = data.refresh_token
    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"detail": "Missing refresh token", "code": "MISSING_REFRESH_TOKEN"},
        )
    try:
        token = await get_auth_service().refresh_token(
            RefreshTokenRequest(refresh_token=refresh_token)
        )
    except AuthError as e:
        raise HTTPException(status_code=e.status_code, detail={"detail": e.message, "code": e.code}) from e
    response.set_cookie("aura_access_token", token.access_token, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, domain=settings.SESSION_COOKIE_DOMAIN, path="/", max_age=token.expires_in)
    response.set_cookie("aura_refresh_token", token.refresh_token, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, domain=settings.SESSION_COOKIE_DOMAIN, path="/", max_age=settings.SESSION_COOKIE_MAX_AGE)
    return token


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Sign out current user",
)
async def logout(
    request: Request,
    response: Response,
) -> Response:
    """Sign out the current user (revokes session server-side).

    Safe to call even when no valid session exists. Always clears both
    authentication cookies. Best-effort server-side session invalidation
    is attempted when an access token cookie is present.
    """
    token = request.cookies.get("aura_access_token")
    if isinstance(token, str) and token:
        try:
            await get_auth_service().logout(token)
        except Exception:
            pass
    response.delete_cookie("aura_access_token", path="/", domain=settings.SESSION_COOKIE_DOMAIN, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, httponly=True)
    response.delete_cookie("aura_refresh_token", path="/", domain=settings.SESSION_COOKIE_DOMAIN, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, httponly=True)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.post(
    "/password-reset/request",
    response_model=PasswordResetResponse,
    status_code=status.HTTP_200_OK,
    responses={
        429: {"model": AuthErrorResponse, "description": "Rate limited"},
    },
    summary="Request password recovery email",
)
async def password_reset_request(data: PasswordResetRequest) -> PasswordResetResponse:
    """Request a password recovery email.

    Always returns a generic success response regardless of whether the
    email exists, to prevent account enumeration. Supabase sends the
    recovery OTP to the email if an account exists.
    """
    try:
        await get_auth_service().password_reset_request(data)
    except AuthError as e:
        raise HTTPException(status_code=e.status_code, detail={"detail": e.message, "code": e.code}) from e
    return PasswordResetResponse(
        detail="If an account exists for this email, a recovery code has been sent.",
        code="PASSWORD_RESET_REQUESTED",
    )


@router.post(
    "/password-reset/confirm",
    response_model=PasswordResetResponse,
    status_code=status.HTTP_200_OK,
    responses={
        400: {"model": AuthErrorResponse, "description": "Invalid request or password mismatch"},
        401: {"model": AuthErrorResponse, "description": "Invalid or expired recovery code"},
        429: {"model": AuthErrorResponse, "description": "Rate limited"},
    },
    summary="Confirm password reset with recovery OTP",
)
async def password_reset_confirm(
    data: PasswordResetConfirm,
    response: Response,
) -> PasswordResetResponse:
    """Confirm password reset using recovery OTP and set session cookies.

    Verifies the recovery OTP via Supabase, then updates the password.
    Establishes an application session via HttpOnly cookies from the
    verified Supabase recovery session. Never returns tokens in JSON.
    """
    try:
        await get_auth_service().password_reset_confirm(data)
    except AuthError as e:
        raise HTTPException(status_code=e.status_code, detail={"detail": e.message, "code": e.code}) from e

    # Establish application session from the verified recovery session.
    # The service's verify_otp call established a Supabase session; we
    # re-fetch it to set HttpOnly cookies for the app.
    session = get_auth_service().get_session()
    if session and session.access_token:
        response.set_cookie("aura_access_token", session.access_token, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, domain=settings.SESSION_COOKIE_DOMAIN, path="/", max_age=session.expires_in or settings.SESSION_COOKIE_MAX_AGE)
    if session and session.refresh_token:
        response.set_cookie("aura_refresh_token", session.refresh_token, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite=settings.SESSION_COOKIE_SAMESITE, domain=settings.SESSION_COOKIE_DOMAIN, path="/", max_age=settings.SESSION_COOKIE_MAX_AGE)

    return PasswordResetResponse(
        detail="Password reset successful. You are now signed in.",
        code="PASSWORD_RESET_SUCCESS",
    )
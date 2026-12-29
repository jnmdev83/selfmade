import { env } from '../../config/env.js';
import * as authService from './auth.service.js';

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSecure ? 'none' : 'lax',
    path: '/api/v1/auth',
  };
}

function setRefreshCookie(res, token, expiresAt) {
  res.cookie(authService.REFRESH_COOKIE_NAME, token, {
    ...getRefreshCookieOptions(),
    expires: expiresAt,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(authService.REFRESH_COOKIE_NAME, getRefreshCookieOptions());
}

export async function syncSupabase(req, res) {
  const result = await authService.syncSupabaseUser(req.supabaseUser, req.body, req.ip);
  res.status(result.alreadyExists ? 200 : 201).json(result);
}

export async function register(req, res) {
  const result = await authService.registerUser(req.body, req.ip, {
    userAgent: req.get('user-agent'),
  });
  if (result.refreshToken && result.refreshExpiresAt) {
    setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
  }
  res.status(201).json({
    accessToken: result.accessToken,
    user: result.user,
    verificationRequired: false,
  });
}

export async function verifyEmail(req, res) {
  const result = await authService.verifyEmail(req.body.token);
  res.status(200).json(result);
}

export async function login(req, res) {
  const result = await authService.loginUser(req.body, {
    userAgent: req.get('user-agent'),
    ipAddress: req.ip,
  });
  setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
  res.status(200).json({
    accessToken: result.accessToken,
    user: result.user,
  });
}

export async function refresh(req, res) {
  const cookieToken = req.cookies?.[authService.REFRESH_COOKIE_NAME];
  try {
    const result = await authService.refreshSession(cookieToken, {
      userAgent: req.get('user-agent'),
      ipAddress: req.ip,
    });
    setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    res.status(200).json({
      accessToken: result.accessToken,
      user: result.user,
    });
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}

export async function logout(req, res) {
  const cookieToken = req.cookies?.[authService.REFRESH_COOKIE_NAME];
  await authService.logoutSession(cookieToken);
  clearRefreshCookie(res);
  res.status(200).json({ loggedOut: true });
}

export async function forgotPassword(req, res) {
  const result = await authService.requestPasswordReset(req.body.email);
  res.status(200).json(result);
}

export async function resetPassword(req, res) {
  const result = await authService.resetPassword(req.body.token, req.body.newPassword);
  res.status(200).json(result);
}

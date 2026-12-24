import { AppError } from '../../utils/errors.js';
import * as usersService from './users.service.js';

export async function getMe(req, res) {
  const account = req.authAccount || (await usersService.getMyAccount(req.user.id));
  res.status(200).json({
    user: account,
    ...(req.impersonation?.active
      ? {
          impersonation: {
            active: true,
            actor: {
              id: req.realUser.id,
              email: req.realUser.email,
              roles: req.realUser.roles,
            },
          },
        }
      : {}),
  });
}

export async function patchMe(req, res) {
  const profile = await usersService.updateMyProfile(req.user.id, req.body);
  res.status(200).json({ profile });
}

export async function exportMe(req, res) {
  const snapshot = await usersService.exportMyPersonalData(req.user.id);
  res.status(200).json(snapshot);
}

export async function deleteMe(req, res) {
  if (req.impersonation?.active) {
    throw new AppError(
      403,
      'IMPERSONATION_ACTION_BLOCKED',
      'Exit impersonation before deleting an account.'
    );
  }
  const result = await usersService.deleteMyAccount(req.user.id, req.ip);
  res.clearCookie('sm_refresh', { path: '/api/v1/auth' });
  res.status(200).json(result);
}

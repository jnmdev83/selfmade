import * as usersService from './users.service.js';

export async function getMe(req, res) {
  const account = req.authAccount || (await usersService.getMyAccount(req.user.id));
  res.status(200).json({ user: account });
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
  const result = await usersService.deleteMyAccount(req.user.id, req.ip);
  res.clearCookie('sm_refresh', { path: '/api/v1/auth' });
  res.status(200).json(result);
}

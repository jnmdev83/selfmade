import * as studioService from './studio.service.js';

export async function getOverview(req, res) {
  const overview = await studioService.getStudioOverview(req.user);
  res.status(200).json(overview);
}

export async function getStudents(req, res) {
  const result = await studioService.listStudioStudents(req.user, req.query);
  res.status(200).json(result);
}

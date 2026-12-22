import * as revenueService from './revenue.service.js';

export async function getEducatorOverview(req, res) {
  const data = await revenueService.getEducatorRevenueDashboard(req.user.id);
  res.status(200).json(data);
}

export async function getAdminSummary(_req, res) {
  const data = await revenueService.getAdminRevenueSummary();
  res.status(200).json(data);
}

export async function putAdminRates(req, res) {
  const data = await revenueService.updatePlatformRates(req.user.id, req.body);
  res.status(200).json(data);
}

export async function postAdminPayout(req, res) {
  const data = await revenueService.createEducatorPayout(req.user.id, req.body);
  res.status(201).json(data);
}

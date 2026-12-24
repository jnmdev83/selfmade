import * as adminService from './admin.service.js';
import {
  getAdminProgrammesPageConfig,
  saveProgrammesPageConfig,
} from '../public/page-config.service.js';
import {
  getAdminHomePageConfig,
  saveHomePageConfig,
  getAdminSiteConfig,
  saveSiteConfig,
} from '../public/home-site-config.service.js';
import {
  getAdminSeoConfig,
  saveSeoConfig,
} from '../public/seo-config.service.js';
import {
  getAdminListingPageConfig,
  saveListingPageConfig,
} from '../public/listing-pages-config.service.js';
import {
  getAdminDetailPageConfig,
  saveDetailPageConfig,
} from '../public/detail-pages-config.service.js';

export async function getUsers(req, res) {
  const result = await adminService.listUsers(req.query);
  res.status(200).json(result);
}

export async function patchUserStatus(req, res) {
  const user = await adminService.updateUserStatus(
    req.params.id,
    req.user.id,
    req.body.status,
    req.body.reason
  );
  res.status(200).json({ user });
}

export async function patchUserRoles(req, res) {
  const result = await adminService.updateUserRoles(
    req.params.id,
    req.user.id,
    req.body.roles
  );
  res.status(200).json(result);
}

export async function postCategory(req, res) {
  const category = await adminService.createCategory(req.user.id, req.body);
  res.status(201).json({ category });
}

export async function patchCategory(req, res) {
  const category = await adminService.updateCategory(req.params.id, req.user.id, req.body);
  res.status(200).json({ category });
}

export async function patchCourseFeatured(req, res) {
  const course = await adminService.toggleCourseFeatured(
    req.params.id,
    req.user.id,
    req.body.isFeatured
  );
  res.status(200).json({ course });
}

export async function getProgrammesPageConfig(_req, res) {
  const payload = await getAdminProgrammesPageConfig();
  res.status(200).json(payload);
}

export async function putProgrammesPageConfig(req, res) {
  const result = await saveProgrammesPageConfig(req.user.id, req.body);
  res.status(200).json(result);
}

export async function getListingPageConfigAdmin(req, res) {
  const payload = await getAdminListingPageConfig(req.params.pageName);
  res.status(200).json(payload);
}

export async function putListingPageConfigAdmin(req, res) {
  const result = await saveListingPageConfig(req.params.pageName, req.user.id, req.body);
  res.status(200).json(result);
}

export async function getDetailPageConfigAdmin(req, res) {
  const payload = await getAdminDetailPageConfig(req.params.pageName);
  res.status(200).json(payload);
}

export async function putDetailPageConfigAdmin(req, res) {
  const result = await saveDetailPageConfig(req.params.pageName, req.user.id, req.body);
  res.status(200).json(result);
}

export async function getHomePageConfigAdmin(_req, res) {
  const payload = await getAdminHomePageConfig();
  res.status(200).json(payload);
}

export async function putHomePageConfigAdmin(req, res) {
  const result = await saveHomePageConfig(req.user.id, req.body);
  res.status(200).json(result);
}

export async function getSiteConfigAdmin(_req, res) {
  const payload = await getAdminSiteConfig();
  res.status(200).json(payload);
}

export async function putSiteConfigAdmin(req, res) {
  const result = await saveSiteConfig(req.user.id, req.body);
  res.status(200).json(result);
}

export async function getSeoConfigAdmin(_req, res) {
  const payload = await getAdminSeoConfig();
  res.status(200).json(payload);
}

export async function putSeoConfigAdmin(req, res) {
  const result = await saveSeoConfig(req.user.id, req.body);
  res.status(200).json(result);
}

export async function getImpersonationCandidates(req, res) {
  const result = await adminService.listImpersonationCandidates(req.query);
  res.status(200).json(result);
}

export async function postStartImpersonation(req, res) {
  const result = await adminService.startImpersonation(req.user.id, req.body.userId, req.ip);
  res.status(200).json(result);
}

export async function postStopImpersonation(req, res) {
  const result = await adminService.stopImpersonation(
    req.user.id,
    req.body?.targetUserId || null,
    req.ip
  );
  res.status(200).json(result);
}

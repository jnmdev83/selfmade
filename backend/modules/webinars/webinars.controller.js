import * as webinarsService from './webinars.service.js';

export async function getUpcoming(req, res) {
  const result = await webinarsService.listUpcomingWebinars(req.query.limit);
  res.status(200).json(result);
}

export async function getOne(req, res) {
  const headerToken = req.get('x-webinar-host-token');
  const hostToken =
    typeof headerToken === 'string' && headerToken.trim()
      ? headerToken.trim()
      : typeof req.query.hostToken === 'string'
      ? req.query.hostToken
      : null;
  const result = await webinarsService.getWebinarDetail(
    req.params.idOrSlug,
    req.user,
    hostToken
  );
  res.status(200).json(result);
}

export async function postJoinToken(req, res) {
  const result = await webinarsService.issueJoinToken(
    req.params.idOrSlug,
    req.user,
    req.body
  );
  res.status(200).json(result);
}

export async function postCheckout(req, res) {
  const result = await webinarsService.createWebinarCheckout(req.user, req.params.idOrSlug);
  res.status(201).json(result);
}

export async function postVerifyPayment(req, res) {
  const result = await webinarsService.verifyWebinarPayment(
    req.user,
    req.params.idOrSlug,
    req.body
  );
  res.status(200).json(result);
}

export async function postDevConfirmPayment(req, res) {
  const result = await webinarsService.confirmSandboxWebinarPayment(
    req.user,
    req.params.idOrSlug,
    req.body.razorpayOrderId
  );
  res.status(200).json(result);
}

export async function getManaged(req, res) {
  const result = await webinarsService.listManagedWebinars(req.user);
  res.status(200).json(result);
}

export async function postCreate(req, res) {
  const result = await webinarsService.createWebinar(req.user, req.body);
  res.status(201).json(result);
}

export async function patchUpdate(req, res) {
  const result = await webinarsService.updateWebinar(req.user, req.params.id, req.body);
  res.status(200).json(result);
}

export async function postHostLaunchToken(req, res) {
  const result = await webinarsService.createHostLaunchToken(req.user, req.params.id);
  res.status(200).json(result);
}

export async function postEnd(req, res) {
  const result = await webinarsService.endWebinar(req.user, req.params.id, req.body);
  res.status(200).json(result);
}

export async function remove(req, res) {
  const result = await webinarsService.deleteWebinar(req.user, req.params.id);
  res.status(200).json(result);
}

export async function patchHostProfile(req, res) {
  const result = await webinarsService.updateHostProfileInfo(
    req.user,
    req.params.hostId,
    req.body
  );
  res.status(200).json(result);
}

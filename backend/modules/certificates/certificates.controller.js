import * as certService from './certificates.service.js';

export async function listMine(req, res) {
  const certificates = await certService.getMyCertificates(req.user.id);
  res.status(200).json({ certificates });
}

export async function getEligibility(req, res) {
  const result = await certService.checkCourseCertificateEligibility(req.user.id, req.params.courseId);
  res.status(200).json(result);
}

export async function postClaim(req, res) {
  const result = await certService.claimCourseCertificate(
    req.user.id,
    req.body.courseId,
    req.body.type || 'BASIC'
  );
  res.status(result.alreadyIssued ? 200 : 201).json(result);
}

export async function getPublicVerify(req, res) {
  const result = await certService.verifyPublicCertificate(req.params.code);
  res.status(200).json(result);
}

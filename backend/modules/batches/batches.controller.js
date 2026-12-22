import * as batchesService from './batches.service.js';

export async function listBatches(req, res) {
  const batches = await batchesService.listStudioBatches(req.user, req.query);
  res.status(200).json({ batches });
}

export async function postBatch(req, res) {
  const batch = await batchesService.createBatch(req.user, req.body);
  res.status(201).json({ batch });
}

export async function patchBatch(req, res) {
  const batch = await batchesService.updateBatch(req.params.id, req.user, req.body);
  res.status(200).json({ batch });
}

export async function postBatchEnrolment(req, res) {
  const enrolment = await batchesService.assignStudentToBatch(
    req.params.id,
    req.user,
    req.body.enrolmentId
  );
  res.status(200).json({ enrolment });
}

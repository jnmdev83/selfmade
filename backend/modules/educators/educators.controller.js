import * as educatorsService from './educators.service.js';

export async function listPublic(req, res) {
  const educators = await educatorsService.getPublicEducators(req.query);
  res.status(200).json({ educators });
}

export async function getPublicOne(req, res) {
  const educator = await educatorsService.getPublicEducatorDetail(req.params.id);
  res.status(200).json({ educator });
}

export async function apply(req, res) {
  const educatorProfile = await educatorsService.applyAsEducator(req.user.id, req.body);
  res.status(201).json({ educatorProfile });
}

export async function getMine(req, res) {
  const educatorProfile = await educatorsService.getMyEducatorProfile(req.user.id);
  res.status(200).json({ educatorProfile });
}

export async function patchMine(req, res) {
  const educatorProfile = await educatorsService.updateMyEducatorProfile(req.user.id, req.body);
  res.status(200).json({ educatorProfile });
}

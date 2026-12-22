import * as journalService from './journal.service.js';

export async function getMine(req, res) {
  const result = await journalService.getMyJournal(req.user.id, req.query);
  res.status(200).json(result);
}

export async function postEntry(req, res) {
  const entry = await journalService.createJournalEntry(req.user.id, req.body);
  res.status(201).json({ entry });
}

export async function patchEntry(req, res) {
  const entry = await journalService.updateJournalEntry(req.params.id, req.user.id, req.body);
  res.status(200).json({ entry });
}

export async function deleteEntry(req, res) {
  const result = await journalService.deleteJournalEntry(req.params.id, req.user.id);
  res.status(200).json(result);
}

export async function getShared(req, res) {
  const entries = await journalService.listSharedStudentJournals(req.user, req.query);
  res.status(200).json({ entries });
}

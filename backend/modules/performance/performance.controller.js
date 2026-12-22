import * as perfService from './performance.service.js';

export async function getMyPerformance(req, res) {
  const report = await perfService.getStudentPerformanceReport(req.user.id);
  res.status(200).json(report);
}

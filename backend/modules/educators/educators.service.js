import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { createPresignedDownload } from '../../services/storage.service.js';
import * as educatorsRepo from './educators.repository.js';

/**
 * Formats a public verified educator profile (excludes private documentS3Keys).
 * @param {object} ep
 */
async function formatPublicEducator(ep) {
  let photoUrl = null;
  if (ep.photoS3Key) {
    try {
      const signed = await createPresignedDownload(ep.photoS3Key);
      photoUrl = signed.downloadUrl;
    } catch {
      photoUrl = null;
    }
  }

  return {
    id: ep.id,
    userId: ep.user.id,
    fullName: ep.user.profile?.fullName || ep.user.profile?.displayName || 'Educator',
    city: ep.user.profile?.city || null,
    headline: ep.headline,
    biography: ep.biography,
    tradingExperienceYears: ep.tradingExperienceYears,
    teachingExperience: ep.teachingExperience,
    specialisations: ep.specialisations,
    methodSummary: ep.methodSummary,
    education: ep.education || [],
    certifications: ep.certifications,
    sebiRegistered: ep.sebiRegistered,
    sebiRegistrationNo: ep.sebiRegistered ? ep.sebiRegistrationNo : null,
    languages: ep.languages,
    websiteUrl: ep.websiteUrl,
    photoUrl,
    verificationStatus: ep.verificationStatus,
    verifiedBadge: ep.verificationStatus === 'VERIFIED',
    verifiedAt: ep.verifiedAt,
    ratingAvg: Number(ep.ratingAvg),
    ratingCount: ep.ratingCount,
    courses: ep.user.coursesAuthored || [],
  };
}

/**
 * Lists verified public educators with optional specialisation, language, and search filters.
 * @param {{ specialisation?: string, language?: string, q?: string }} filters
 * @returns {Promise<Array<object>>}
 */
export async function getPublicEducators(filters) {
  const rows = await educatorsRepo.listVerifiedEducators({
    specialisation: filters.specialisation,
    language: filters.language,
    search: filters.q,
  });

  return Promise.all(rows.map(formatPublicEducator));
}

/**
 * Returns one verified educator's public profile and published programmes.
 * @param {string} id
 * @returns {Promise<object>}
 */
export async function getPublicEducatorDetail(id) {
  const ep = await educatorsRepo.findVerifiedEducatorById(id);
  if (!ep) {
    throw new AppError(404, 'EDUCATOR_NOT_FOUND', 'Verified educator profile not found.');
  }
  return formatPublicEducator(ep);
}

/**
 * Submits a new educator application for the authenticated user.
 * @param {string} userId
 * @param {object} input
 * @returns {Promise<object>}
 */
export async function applyAsEducator(userId, input) {
  const existing = await educatorsRepo.findEducatorProfileByUserId(userId);
  if (existing) {
    throw new AppError(
      409,
      'APPLICATION_EXISTS',
      'You already have an educator profile or pending application.'
    );
  }

  if (input.sebiRegistered && !input.sebiRegistrationNo) {
    throw new AppError(
      400,
      'SEBI_NO_REQUIRED',
      'Provide your SEBI registration number when marking SEBI registered.'
    );
  }

  const profile = await educatorsRepo.createEducatorApplication({
    userId,
    data: {
      headline: input.headline,
      biography: input.biography,
      tradingExperienceYears: input.tradingExperienceYears,
      teachingExperience: input.teachingExperience || null,
      specialisations: input.specialisations,
      methodSummary: input.methodSummary,
      education: input.education || [],
      certifications: input.certifications || [],
      sebiRegistered: Boolean(input.sebiRegistered),
      sebiRegistrationNo: input.sebiRegistered ? input.sebiRegistrationNo : null,
      languages: input.languages,
      websiteUrl: input.websiteUrl || null,
      photoS3Key: input.photoS3Key || null,
      documentS3Keys: input.documentS3Keys || [],
    },
  });

  await recordAuditLog({
    actorId: userId,
    action: 'EDUCATOR_APPLICATION_SUBMITTED',
    entityType: 'EDUCATOR_PROFILE',
    entityId: profile.id,
  });

  return profile;
}

/**
 * Returns the authenticated user's own educator profile and verification history.
 * @param {string} userId
 * @returns {Promise<object|null>}
 */
export async function getMyEducatorProfile(userId) {
  const profile = await educatorsRepo.findEducatorProfileByUserId(userId);
  return profile;
}

/**
 * Updates the authenticated applicant/educator's own profile and optionally resubmits
 * when status is CHANGES_REQUESTED.
 * @param {string} userId
 * @param {object} input
 * @returns {Promise<object>}
 */
export async function updateMyEducatorProfile(userId, input) {
  const existing = await educatorsRepo.findEducatorProfileByUserId(userId);
  if (!existing) {
    throw new AppError(404, 'EDUCATOR_PROFILE_NOT_FOUND', 'No educator application found.');
  }
  if (existing.verificationStatus === 'SUSPENDED' || existing.verificationStatus === 'REJECTED') {
    throw new AppError(
      403,
      'APPLICATION_LOCKED',
      'Rejected or suspended educator profiles cannot be edited directly.'
    );
  }

  const { resubmit, ...fields } = input;
  if (fields.sebiRegistered && !fields.sebiRegistrationNo && !existing.sebiRegistrationNo) {
    throw new AppError(
      400,
      'SEBI_NO_REQUIRED',
      'Provide your SEBI registration number when marking SEBI registered.'
    );
  }

  const updated = await educatorsRepo.updateEducatorProfileAndResubmit({
    profileId: existing.id,
    currentStatus: existing.verificationStatus,
    data: fields,
    resubmit: Boolean(resubmit),
  });

  await recordAuditLog({
    actorId: userId,
    action: 'EDUCATOR_PROFILE_UPDATED',
    entityType: 'EDUCATOR_PROFILE',
    entityId: existing.id,
    metaJson: { resubmit: Boolean(resubmit), status: updated.verificationStatus },
  });

  return updated;
}

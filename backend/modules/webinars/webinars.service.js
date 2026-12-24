import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { AccessToken, TrackSource } from 'livekit-server-sdk';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { verifyHmac } from '../../utils/crypto.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { createPresignedDownload } from '../../services/storage.service.js';
import * as webinarsRepo from './webinars.repository.js';

function isLivekitConfigured() {
  return Boolean(env.livekitUrl && env.livekitApiKey && env.livekitApiSecret);
}

function isRazorpayConfigured() {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

function getSignatureSecret() {
  return env.razorpayKeySecret || env.jwtAccessSecret;
}

const HOST_LAUNCH_PURPOSE = 'webinar_host_launch';
const HOST_END_PURPOSE = 'webinar_host_end';

/**
 * Verifies a short-lived signed host launch or host end JWT strictly against
 * HS256, matching webinar ID, and live active DB host/admin permissions.
 */
async function resolveVerifiedHostToken(token, webinar, expectedPurpose = HOST_LAUNCH_PURPOSE) {
  if (!token || typeof token !== 'string') return null;
  let payload;
  try {
    payload = jwt.verify(token, env.jwtAccessSecret, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
  if (!payload || payload.purpose !== expectedPurpose || payload.webinarId !== webinar.id) {
    return null;
  }
  if (!payload.sub || typeof payload.sub !== 'string') return null;

  const actor = await webinarsRepo.findActiveUserAuthById(payload.sub);
  if (!actor) return null;

  const roles = actor.userRoles.map((ur) => ur.role.code);
  const authorized = actor.id === webinar.hostId || roles.includes('ADMIN');
  if (!authorized) return null;

  return {
    id: actor.id,
    email: actor.email,
    roles,
    name:
      actor.profile?.fullName ||
      actor.profile?.displayName ||
      payload.name ||
      actor.email.split('@')[0],
  };
}

/**
 * Issues a 10-minute signed host launch token so clicking `Host` in Studio CMS
 * opens the webinar room directly as Host even across separate web/CMS origins.
 */
export async function createHostLaunchToken(user, id) {
  const webinar = await webinarsRepo.findWebinarByIdOrSlug(id);
  if (!webinar) {
    throw new AppError(404, 'WEBINAR_NOT_FOUND', 'Webinar not found.');
  }
  const isAdmin = user.roles.includes('ADMIN');
  if (!isAdmin && webinar.hostId !== user.id) {
    throw new AppError(403, 'FORBIDDEN', 'Only the host or an admin can launch this room as host.');
  }

  const actor = await webinarsRepo.findActiveUserAuthById(user.id);
  const displayName =
    actor?.profile?.fullName ||
    actor?.profile?.displayName ||
    user.email.split('@')[0];

  const hostToken = jwt.sign(
    {
      purpose: HOST_LAUNCH_PURPOSE,
      webinarId: webinar.id,
      slug: webinar.slug,
      name: displayName,
    },
    env.jwtAccessSecret,
    { subject: user.id, expiresIn: '10m', algorithm: 'HS256' }
  );

  await recordAuditLog({
    actorId: user.id,
    action: 'WEBINAR_HOST_LAUNCH_ISSUED',
    entityType: 'WEBINAR',
    entityId: webinar.id,
  });

  return {
    hostToken,
    expiresInSec: 600,
    slug: webinar.slug,
    hostName: displayName,
  };
}

function slugifyTitle(title) {
  const base = String(title || 'webinar')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'live-webinar'}-${suffix}`;
}

function computeLiveState(row, now = new Date()) {
  if (row.status === 'CANCELLED') return 'CANCELLED';
  if (row.status === 'ENDED' || new Date(row.endsAt).getTime() <= now.getTime()) {
    return 'ENDED';
  }
  if (row.status === 'LIVE' || new Date(row.startsAt).getTime() <= now.getTime()) {
    return 'LIVE';
  }
  return 'UPCOMING';
}

function formatHostDto(hostUser, fallbackHostId, photoUrl = null) {
  const ep = hostUser?.educatorProfile || null;
  const prof = hostUser?.profile || null;
  const hostName =
    prof?.fullName || prof?.displayName || hostUser?.email || 'Practice Desk Mentor';
  const photoKey = ep?.photoS3Key || prof?.avatarS3Key || null;

  return {
    id: hostUser?.id || fallbackHostId,
    name: hostName,
    city: prof?.city || null,
    headline: ep?.headline || 'Verified Educator',
    biography: ep?.biography || prof?.bio || null,
    tradingExperienceYears: ep?.tradingExperienceYears ?? null,
    specialisations: Array.isArray(ep?.specialisations) ? ep.specialisations : [],
    certifications: Array.isArray(ep?.certifications) ? ep.certifications : [],
    sebiRegistered: Boolean(ep?.sebiRegistered),
    sebiRegistrationNo: ep?.sebiRegistered ? ep.sebiRegistrationNo || null : null,
    languages: Array.isArray(ep?.languages) ? ep.languages : [],
    websiteUrl: ep?.websiteUrl || null,
    photoS3Key: photoKey,
    photoUrl,
    verified: ep?.verificationStatus === 'VERIFIED',
    verificationStatus: ep?.verificationStatus || null,
    educatorProfileId: ep?.id || null,
    ratingAvg: ep ? Number(ep.ratingAvg || 0) : 0,
    ratingCount: ep?.ratingCount || 0,
    coursesCount: hostUser?._count?.coursesAuthored || 0,
    webinarsCount: hostUser?._count?.webinarsHosted || 0,
  };
}

async function resolveHostPhotoUrl(hostUser) {
  const key = hostUser?.educatorProfile?.photoS3Key || hostUser?.profile?.avatarS3Key || null;
  if (!key) return null;
  try {
    const signed = await createPresignedDownload(key);
    return signed?.downloadUrl || null;
  } catch {
    return null;
  }
}

function formatWebinarDto(
  row,
  {
    user = null,
    registration = null,
    now = new Date(),
    hostPhotoUrl = null,
    hostLaunch = null,
  } = {}
) {
  const liveState = computeLiveState(row, now);
  const isHost = Boolean(
    hostLaunch ||
      (user && (user.id === row.hostId || user.roles?.includes('ADMIN')))
  );
  const isPaid = Number(row.priceInr || 0) > 0;
  const isRegistered = Boolean(
    isHost ||
      (registration &&
        (registration.status === 'PAID' || registration.status === 'FREE_REGISTERED'))
  );

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    topicTag: row.topicTag,
    coverImageUrl: row.coverImageUrl || null,
    startsAt: row.startsAt,
    durationMin: row.durationMin,
    endsAt: row.endsAt,
    priceInr: row.priceInr,
    isFree: !isPaid,
    capacity: row.capacity,
    status: row.status,
    liveState,
    attendeeCount: row._count?.registrations || 0,
    host: formatHostDto(row.host, row.hostId, hostPhotoUrl),
    isHost,
    ...(hostLaunch ? { hostLaunchActive: true, hostLaunchName: hostLaunch.name } : {}),
    isRegistered,
    registrationStatus: registration?.status || null,
    livekitConfigured: isLivekitConfigured(),
    createdAt: row.createdAt,
  };
}

/**
 * Lists up to `limit` active/upcoming webinars whose end time has not passed yet.
 * Automatically excludes ended webinars so new upcoming webinars rotate in.
 */
export async function listUpcomingWebinars(limit = 10) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 20);
  const now = new Date();
  const rows = await webinarsRepo.listUpcomingActiveWebinars(now, safeLimit);
  return {
    webinars: rows.map((row) => formatWebinarDto(row, { now })),
    serverTime: now.toISOString(),
  };
}

/**
 * Returns public details for a single webinar by UUID or slug.
 */
export async function getWebinarDetail(idOrSlug, user = null, hostToken = null) {
  const row = await webinarsRepo.findWebinarByIdOrSlug(idOrSlug);
  if (!row) {
    throw new AppError(404, 'WEBINAR_NOT_FOUND', 'Webinar not found.');
  }
  const [registration, hostPhotoUrl, hostLaunch] = await Promise.all([
    user ? webinarsRepo.findRegistrationForUser(row.id, user.id) : Promise.resolve(null),
    resolveHostPhotoUrl(row.host),
    hostToken ? resolveVerifiedHostToken(hostToken, row, HOST_LAUNCH_PURPOSE) : Promise.resolve(null),
  ]);
  return {
    webinar: formatWebinarDto(row, { user, registration, hostPhotoUrl, hostLaunch }),
    serverTime: new Date().toISOString(),
  };
}

/**
 * Lists webinars for Studio CMS management (Admin sees all, Educator sees own hosted).
 */
export async function listManagedWebinars(user) {
  const isAdmin = user.roles.includes('ADMIN');
  const rows = await webinarsRepo.listManagedWebinars({ isAdmin, hostId: user.id });
  const now = new Date();
  const hostPhotoMap = new Map();
  await Promise.all(
    Array.from(new Set(rows.map((r) => r.hostId))).map(async (hostId) => {
      const sample = rows.find((r) => r.hostId === hostId);
      const url = await resolveHostPhotoUrl(sample?.host);
      hostPhotoMap.set(hostId, url);
    })
  );
  return {
    webinars: rows.map((row) =>
      formatWebinarDto(row, { user, now, hostPhotoUrl: hostPhotoMap.get(row.hostId) || null })
    ),
    livekitConfigured: isLivekitConfigured(),
  };
}

/**
 * Updates a webinar host's public profile card fields from Studio CMS.
 * Admins may update any host; Educators may update only their own profile.
 */
export async function updateHostProfileInfo(actor, hostId, input) {
  const isAdmin = actor.roles.includes('ADMIN');
  if (!isAdmin && actor.id !== hostId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only edit your own host profile.');
  }
  const existing = await webinarsRepo.findHostUserWithProfile(hostId);
  if (!existing) {
    throw new AppError(404, 'HOST_NOT_FOUND', 'Host account not found.');
  }

  const profileData = {};
  if (input.fullName !== undefined) profileData.fullName = input.fullName;
  if (input.city !== undefined) profileData.city = input.city || null;
  if (input.photoS3Key !== undefined) profileData.avatarS3Key = input.photoS3Key || null;

  const educatorData = {};
  if (input.headline !== undefined) educatorData.headline = input.headline;
  if (input.biography !== undefined) educatorData.biography = input.biography;
  if (input.tradingExperienceYears !== undefined) {
    educatorData.tradingExperienceYears = Number(input.tradingExperienceYears);
  }
  if (input.specialisations !== undefined) educatorData.specialisations = input.specialisations;
  if (input.languages !== undefined) educatorData.languages = input.languages;
  if (input.certifications !== undefined) educatorData.certifications = input.certifications;
  if (input.sebiRegistered !== undefined) {
    educatorData.sebiRegistered = Boolean(input.sebiRegistered);
    educatorData.sebiRegistrationNo = input.sebiRegistered
      ? input.sebiRegistrationNo || null
      : null;
  } else if (input.sebiRegistrationNo !== undefined) {
    educatorData.sebiRegistrationNo = input.sebiRegistrationNo || null;
  }
  if (input.websiteUrl !== undefined) educatorData.websiteUrl = input.websiteUrl || null;
  if (input.photoS3Key !== undefined) educatorData.photoS3Key = input.photoS3Key || null;

  const updatedHost = await webinarsRepo.upsertHostProfileInfo(hostId, {
    profileData,
    educatorData,
  });
  const photoUrl = await resolveHostPhotoUrl(updatedHost);

  await recordAuditLog({
    actorId: actor.id,
    action: 'WEBINAR_HOST_PROFILE_UPDATED',
    entityType: 'USER',
    entityId: hostId,
    metaJson: { updatedFields: Object.keys({ ...profileData, ...educatorData }) },
  });

  return { host: formatHostDto(updatedHost, hostId, photoUrl) };
}

/**
 * Schedules a new public webinar (free open or paid via Razorpay).
 */
export async function createWebinar(user, input) {
  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime())) {
    throw new AppError(400, 'INVALID_START_TIME', 'Enter a valid start date and time.');
  }
  const durationMin = Number(input.durationMin);
  const endsAt = new Date(startsAt.getTime() + durationMin * 60 * 1000);
  const slug = slugifyTitle(input.title);
  const livekitRoomName = `pd-webinar-${slug}`;

  const created = await webinarsRepo.createWebinarRecord({
    hostId: user.id,
    slug,
    title: input.title,
    description: input.description,
    topicTag: (input.topicTag || 'EQUITY').toUpperCase(),
    coverImageUrl: input.coverImageUrl || null,
    startsAt,
    durationMin,
    endsAt,
    priceInr: Number(input.priceInr || 0),
    capacity: input.capacity ? Number(input.capacity) : null,
    livekitRoomName,
    status: input.status || 'SCHEDULED',
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'WEBINAR_CREATED',
    entityType: 'WEBINAR',
    entityId: created.id,
    metaJson: { title: created.title, priceInr: created.priceInr },
  });

  return { webinar: formatWebinarDto(created, { user }) };
}

/**
 * Updates an existing webinar owned by the educator (or any webinar for Admin).
 */
export async function updateWebinar(user, id, input) {
  const existing = await webinarsRepo.findWebinarByIdOrSlug(id);
  if (!existing) {
    throw new AppError(404, 'WEBINAR_NOT_FOUND', 'Webinar not found.');
  }
  const isAdmin = user.roles.includes('ADMIN');
  if (!isAdmin && existing.hostId !== user.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only manage your own webinars.');
  }

  const nextStart = input.startsAt ? new Date(input.startsAt) : new Date(existing.startsAt);
  const nextDuration = input.durationMin !== undefined ? Number(input.durationMin) : existing.durationMin;
  const nextEndsAt =
    input.status === 'ENDED'
      ? new Date()
      : new Date(nextStart.getTime() + nextDuration * 60 * 1000);

  const updated = await webinarsRepo.updateWebinarRecord(existing.id, {
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.topicTag !== undefined ? { topicTag: input.topicTag.toUpperCase() } : {}),
    ...(input.coverImageUrl !== undefined ? { coverImageUrl: input.coverImageUrl || null } : {}),
    ...(input.startsAt !== undefined ? { startsAt: nextStart } : {}),
    ...(input.durationMin !== undefined ? { durationMin: nextDuration } : {}),
    endsAt: nextEndsAt,
    ...(input.priceInr !== undefined ? { priceInr: Number(input.priceInr) } : {}),
    ...(input.capacity !== undefined ? { capacity: input.capacity ? Number(input.capacity) : null } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
  });

  return { webinar: formatWebinarDto(updated, { user }) };
}

/**
 * Immediately ends a live webinar so it disappears from the homepage carousel.
 * Accepts either an authenticated host/admin session OR a verified `hostEndToken` / `hostToken`.
 */
export async function endWebinar(user, id, body = {}) {
  if (user && (user.roles?.includes('ADMIN') || user.roles?.includes('EDUCATOR'))) {
    return updateWebinar(user, id, { status: 'ENDED' });
  }
  const existing = await webinarsRepo.findWebinarByIdOrSlug(id);
  if (!existing) {
    throw new AppError(404, 'WEBINAR_NOT_FOUND', 'Webinar not found.');
  }
  const verifiedActor =
    (await resolveVerifiedHostToken(body?.hostEndToken, existing, HOST_END_PURPOSE)) ||
    (await resolveVerifiedHostToken(body?.hostToken, existing, HOST_LAUNCH_PURPOSE));
  if (!verifiedActor) {
    throw new AppError(401, 'UNAUTHORIZED', 'Host authorization is required to end this webinar.');
  }
  return updateWebinar(verifiedActor, existing.id, { status: 'ENDED' });
}

/**
 * Soft-deletes a webinar from public and CMS listings.
 */
export async function deleteWebinar(user, id) {
  const existing = await webinarsRepo.findWebinarByIdOrSlug(id);
  if (!existing) {
    throw new AppError(404, 'WEBINAR_NOT_FOUND', 'Webinar not found.');
  }
  const isAdmin = user.roles.includes('ADMIN');
  if (!isAdmin && existing.hostId !== user.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only delete your own webinars.');
  }
  await webinarsRepo.softDeleteWebinar(existing.id);
  return { deleted: true };
}

/**
 * Initializes a Razorpay order (or dev sandbox order) for a paid webinar registration.
 */
export async function createWebinarCheckout(user, idOrSlug) {
  const webinar = await webinarsRepo.findWebinarByIdOrSlug(idOrSlug);
  if (!webinar) {
    throw new AppError(404, 'WEBINAR_NOT_FOUND', 'Webinar not found.');
  }
  if (computeLiveState(webinar) === 'ENDED' || webinar.status === 'CANCELLED') {
    throw new AppError(400, 'WEBINAR_ENDED', 'This webinar has already ended.');
  }
  if (webinar.priceInr <= 0) {
    throw new AppError(400, 'FREE_WEBINAR', 'This webinar is free — join directly without checkout.');
  }
  if (webinar.hostId === user.id || user.roles?.includes('ADMIN')) {
    throw new AppError(409, 'ALREADY_HOST', 'You already have host access to this webinar.');
  }

  const existing = await webinarsRepo.findRegistrationForUser(webinar.id, user.id);
  if (existing?.status === 'PAID') {
    throw new AppError(409, 'ALREADY_REGISTERED', 'You have already paid for this webinar.');
  }

  if (
    webinar.capacity &&
    (webinar._count?.registrations || 0) >= webinar.capacity
  ) {
    throw new AppError(409, 'WEBINAR_FULL', 'This webinar has reached seat capacity.');
  }

  const amountPaise = webinar.priceInr * 100;
  const receipt = `PDW-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(2)
    .toString('hex')
    .toUpperCase()}`;

  let razorpayOrderId;
  let mode = 'sandbox';

  if (isRazorpayConfigured()) {
    const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes: { webinarId: webinar.id, userId: user.id, type: 'webinar' },
      }),
    });
    const rzpJson = await rzpRes.json().catch(() => null);
    if (!rzpRes.ok || !rzpJson?.id) {
      throw new AppError(502, 'RAZORPAY_ORDER_FAILED', 'Could not initialize Razorpay checkout.');
    }
    razorpayOrderId = rzpJson.id;
    mode = 'live';
  } else {
    razorpayOrderId = `order_wdev_${crypto.randomBytes(7).toString('hex')}`;
  }

  const displayName = user.email.split('@')[0];
  const reg = await webinarsRepo.upsertUserRegistration({
    webinarId: webinar.id,
    userId: user.id,
    data: {
      displayName,
      email: user.email,
      razorpayOrderId,
      amountPaise,
      status: 'PENDING_PAYMENT',
    },
  });

  return {
    registrationId: reg.id,
    order: {
      razorpayOrderId,
      amountPaise,
      currency: 'INR',
      receipt,
      webinarTitle: webinar.title,
    },
    checkout: {
      mode,
      keyId: env.razorpayKeyId || null,
    },
  };
}

/**
 * Verifies Razorpay HMAC signature (live or sandbox) and unlocks paid webinar access.
 */
export async function verifyWebinarPayment(user, idOrSlug, input) {
  const webinar = await webinarsRepo.findWebinarByIdOrSlug(idOrSlug);
  if (!webinar) {
    throw new AppError(404, 'WEBINAR_NOT_FOUND', 'Webinar not found.');
  }

  const reg = await webinarsRepo.findRegistrationByOrderId(input.razorpayOrderId);
  if (!reg || reg.webinarId !== webinar.id || reg.userId !== user.id) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Matching webinar order not found.');
  }

  const payload = `${input.razorpayOrderId}|${input.razorpayPaymentId}`;
  const valid = verifyHmac(payload, input.razorpaySignature, getSignatureSecret());
  if (!valid) {
    throw new AppError(400, 'INVALID_PAYMENT_SIGNATURE', 'Payment verification failed.');
  }

  await webinarsRepo.updateRegistrationById(reg.id, {
    razorpayPaymentId: input.razorpayPaymentId,
    status: 'PAID',
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'WEBINAR_PAYMENT_CAPTURED',
    entityType: 'WEBINAR',
    entityId: webinar.id,
    metaJson: { amountPaise: reg.amountPaise, razorpayOrderId: input.razorpayOrderId },
  });

  return { verified: true, status: 'PAID' };
}

/**
 * Completes a sandbox webinar order strictly when live Razorpay keys are NOT configured
 * (and never allowed in production with live keys enabled).
 */
export async function confirmSandboxWebinarPayment(user, idOrSlug, razorpayOrderId) {
  if (env.isProduction && isRazorpayConfigured()) {
    throw new AppError(403, 'SANDBOX_DISABLED', 'Sandbox confirmation is disabled in live mode.');
  }
  const webinar = await webinarsRepo.findWebinarByIdOrSlug(idOrSlug);
  if (!webinar) {
    throw new AppError(404, 'WEBINAR_NOT_FOUND', 'Webinar not found.');
  }
  const reg = await webinarsRepo.findRegistrationByOrderId(razorpayOrderId);
  if (!reg || reg.webinarId !== webinar.id || reg.userId !== user.id) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Matching webinar order not found.');
  }
  if (!String(reg.razorpayOrderId || '').startsWith('order_wdev_')) {
    throw new AppError(400, 'NOT_SANDBOX_ORDER', 'Only sandbox orders can use test confirmation.');
  }
  await webinarsRepo.updateRegistrationById(reg.id, {
    razorpayPaymentId: `pay_wdev_${crypto.randomBytes(6).toString('hex')}`,
    status: 'PAID',
  });
  return { verified: true, status: 'PAID', mode: 'sandbox' };
}

/**
 * Issues a short-lived signed LiveKit room token strictly after enforcing
 * free-vs-paid access rules and webinar expiry.
 */
export async function issueJoinToken(idOrSlug, user = null, input = {}) {
  const webinar = await webinarsRepo.findWebinarByIdOrSlug(idOrSlug);
  if (!webinar) {
    throw new AppError(404, 'WEBINAR_NOT_FOUND', 'Webinar not found.');
  }

  const liveState = computeLiveState(webinar);
  if (liveState === 'ENDED' || liveState === 'CANCELLED') {
    throw new AppError(400, 'WEBINAR_ENDED', 'This live webinar has already ended.');
  }

  const hostLaunch = input.hostToken
    ? await resolveVerifiedHostToken(input.hostToken, webinar, HOST_LAUNCH_PURPOSE)
    : null;

  const isHost = Boolean(
    hostLaunch ||
      (user && (user.id === webinar.hostId || user.roles?.includes('ADMIN')))
  );
  const isPaidWebinar = Number(webinar.priceInr || 0) > 0;

  let participantName = String(input.displayName || '').trim().slice(0, 60);
  if (hostLaunch && !participantName) {
    participantName = hostLaunch.name;
  } else if (user && !participantName) {
    participantName = user.email.split('@')[0];
  }

  if (isPaidWebinar && !isHost) {
    if (!user) {
      throw new AppError(401, 'AUTH_REQUIRED', 'Sign in to join this paid webinar.');
    }
    const reg = await webinarsRepo.findRegistrationForUser(webinar.id, user.id);
    if (!reg || reg.status !== 'PAID') {
      throw new AppError(
        403,
        'PAYMENT_REQUIRED',
        'Complete registration to unlock access to this live webinar.'
      );
    }
    if (!participantName) {
      participantName = reg.displayName || user.email.split('@')[0];
    }
  } else if (!participantName) {
    throw new AppError(400, 'DISPLAY_NAME_REQUIRED', 'Enter your name to join the live room.');
  }

  // Record free attendance quietly (never blocks joining if duplicate/logged-out)
  if (!isHost && !isPaidWebinar) {
    if (user) {
      await webinarsRepo
        .upsertUserRegistration({
          webinarId: webinar.id,
          userId: user.id,
          data: {
            displayName: participantName,
            email: user.email,
            amountPaise: 0,
            status: 'FREE_REGISTERED',
          },
        })
        .catch(() => {});
    } else {
      await webinarsRepo
        .createGuestRegistration({
          webinarId: webinar.id,
          userId: null,
          displayName: participantName,
          email: null,
          amountPaise: 0,
          status: 'FREE_REGISTERED',
        })
        .catch(() => {});
    }
  }

  const hostEndToken = isHost
    ? jwt.sign(
        {
          purpose: HOST_END_PURPOSE,
          webinarId: webinar.id,
          slug: webinar.slug,
        },
        env.jwtAccessSecret,
        {
          subject: hostLaunch?.id || user?.id || webinar.hostId,
          expiresIn: '6h',
          algorithm: 'HS256',
        }
      )
    : null;

  if (!isLivekitConfigured()) {
    return {
      configured: false,
      role: isHost ? 'host' : 'viewer',
      participantName,
      roomName: webinar.livekitRoomName,
      serverUrl: null,
      token: null,
      hostEndToken,
      webinar: formatWebinarDto(webinar, { user, hostLaunch }),
    };
  }

  const hostActorId = hostLaunch?.id || user?.id || '';
  const identity = hostLaunch
    ? `host-${hostActorId}`
    : user
    ? `${isHost ? 'host' : 'user'}-${user.id}`
    : `guest-${crypto.randomUUID().slice(0, 12)}`;

  const remainingSec = Math.max(
    600,
    Math.min(
      6 * 3600,
      Math.ceil((new Date(webinar.endsAt).getTime() - Date.now()) / 1000) + 900
    )
  );

  const at = new AccessToken(env.livekitApiKey, env.livekitApiSecret, {
    identity,
    name: participantName,
    ttl: remainingSec,
    metadata: JSON.stringify({ role: isHost ? 'host' : 'viewer' }),
  });

  at.addGrant({
    roomJoin: true,
    room: webinar.livekitRoomName,
    canPublish: true,
    ...(isHost
      ? {}
      : {
          canPublishSources: [TrackSource.MICROPHONE, TrackSource.CAMERA],
        }),
    canSubscribe: true,
    canPublishData: true,
    roomAdmin: isHost,
  });

  const token = await at.toJwt();

  return {
    configured: true,
    role: isHost ? 'host' : 'viewer',
    participantName,
    roomName: webinar.livekitRoomName,
    serverUrl: env.livekitUrl,
    token,
    hostEndToken,
    webinar: formatWebinarDto(webinar, { user, hostLaunch }),
  };
}

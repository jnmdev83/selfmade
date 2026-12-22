'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import * as Checkbox from '@radix-ui/react-checkbox';
import { Check, Plus, X } from '@phosphor-icons/react';
import { TableSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache, peekMemoryCache } from '../../lib/api-client';
import { prefetchCourseBuilderData } from '../../lib/route-prefetch';
import cms from '../../styles/cms.module.css';

function splitLines(raw) {
  return String(raw || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Authored Courses list + Create New Course dialog (/courses) in Studio CMS.
 */
export default function StudioCoursesPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  const [courses, setCourses] = useState(() => peekMemoryCache('/courses/mine')?.courses || []);
  const [categories, setCategories] = useState(
    () => peekMemoryCache('/categories')?.categories || []
  );
  const [fetching, setFetching] = useState(
    () => !(peekMemoryCache('/courses/mine') && peekMemoryCache('/categories'))
  );
  const [hasLoaded, setHasLoaded] = useState(
    () => Boolean(peekMemoryCache('/courses/mine') && peekMemoryCache('/categories'))
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [objectivesText, setObjectivesText] = useState(
    'Read NSE market structure clearly\nApply strict 1% risk sizing on historical setups'
  );
  const [outcomesText, setOutcomesText] = useState(
    'Document disciplined trade plans\nComplete 5x20 rubric chart assessments'
  );
  const [prerequisitesText, setPrerequisitesText] = useState(
    'No prior trading experience required; open to 18+ learners.'
  );
  const [refundPolicyText, setRefundPolicyText] = useState(
    '7-day transparent refund eligibility if under 25% of paid lessons are watched.'
  );
  const [categoryId, setCategoryId] = useState('');
  const [level, setLevel] = useState('BEGINNER');
  const [style, setStyle] = useState('DELIVERY');
  const [format, setFormat] = useState('RECORDED');
  const [language, setLanguage] = useState('English');
  const [priceInr, setPriceInr] = useState('2499');
  const [estimatedHours, setEstimatedHours] = useState('6');
  const [isOfficial, setIsOfficial] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const roles = user?.roles || [];
  const isAuthor = roles.includes('EDUCATOR') || roles.includes('ADMIN');
  const isAdmin = roles.includes('ADMIN');

  const coursesPg = usePagination(courses, { initialPageSize: 6 });

  const loadData = useCallback(async () => {
    const cachedCourses = peekApiCache('/courses/mine');
    const cachedCats = peekApiCache('/categories');
    if (cachedCourses && cachedCats) {
      setCourses(cachedCourses.courses || []);
      const cats = cachedCats.categories || [];
      setCategories(cats);
      if (cats[0]) {
        setCategoryId((prev) => prev || cats[0].id);
      }
      setFetching(false);
      setHasLoaded(true);
    } else {
      setFetching(true);
    }
    setErrorMsg('');
    try {
      const [cRes, catRes] = await Promise.all([
        apiRequest('/courses/mine'),
        apiRequest('/categories', { skipAuthRefresh: true }),
      ]);
      setCourses(cRes.courses || []);
      const cats = catRes.categories || [];
      setCategories(cats);
      if (cats[0]) {
        setCategoryId((prev) => prev || cats[0].id);
      }
      setHasLoaded(true);
    } catch (err) {
      setErrorMsg(err.message || 'Could not load your courses.');
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    if (user && isAuthor) {
      loadData();
    } else if (!loading) {
      setFetching(false);
    }
  }, [user, isAuthor, loading, loadData]);

  async function handleCreateCourse(e) {
    e.preventDefault();
    setCreating(true);
    setCreateError('');
    try {
      const res = await apiRequest('/courses', {
        method: 'POST',
        body: {
          title: title.trim(),
          subtitle: subtitle.trim() || null,
          description: description.trim(),
          objectives: splitLines(objectivesText),
          outcomes: splitLines(outcomesText),
          prerequisitesText: prerequisitesText.trim() || null,
          refundPolicyText: refundPolicyText.trim(),
          categoryId,
          level,
          style,
          format,
          language: language.trim() || 'English',
          priceInr: Number(priceInr),
          estimatedHours: Number(estimatedHours),
          ...(isAdmin ? { isOfficial } : {}),
        },
      });
      setCreateOpen(false);
      router.push(`/courses/${res.course.id}`);
    } catch (err) {
      setCreateError(err.message || 'Could not create draft course.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className={cms.container}>
        {loading || (fetching && !hasLoaded) ? (
          <TableSkeleton showHeader showSummary columns={6} rows={6} />
        ) : !user ? (
          <div className={cms.cardBox}>
            <h1 className={cms.pageTitle}>Sign in required</h1>
            <p className={cms.muted}>Sign in to view or create courses.</p>
            <Link href="/" className={`${cms.btn} ${cms.btnPrimary}`}>
              Go to Studio Sign in
            </Link>
          </div>
        ) : !isAuthor ? (
          <div className={cms.cardBox}>
            <h1 className={cms.pageTitle}>Educator verification required</h1>
            <p className={cms.muted}>
              Course authoring is reserved for verified <code>EDUCATOR</code> accounts and Admins.
              Submit or check your mentor application first.
            </p>
            <Link href="/mentor-profile" className={`${cms.btn} ${cms.btnPrimary}`}>
              Open Mentor Profile &amp; KYC
            </Link>
          </div>
        ) : (
          <div className={cms.stack}>
            <div className={cms.pageHead}>
              <div>
                <h1 className={cms.pageTitle}>Courses &amp; Lesson Content</h1>
                <p className={cms.muted} style={{ marginBottom: 0 }}>
                  Author modules, markdown notes, YouTube free previews, Backblaze B2 paid videos,
                  and PDF resources, then submit for Quality review.
                </p>
              </div>

              <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
                <Dialog.Trigger asChild>
                  <button type="button" className={`${cms.btn} ${cms.btnPrimary}`}>
                    <Plus size={17} weight="bold" aria-hidden="true" />
                    <span>New Draft Course</span>
                  </button>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className={cms.dialogOverlay} />
                  <Dialog.Content className={cms.dialogContent}>
                    <div className={cms.rowBetween} style={{ marginBottom: '14px' }}>
                      <Dialog.Title asChild>
                        <h2 style={{ fontSize: '1.3rem' }}>Create Draft Programme</h2>
                      </Dialog.Title>
                      <Dialog.Close asChild>
                        <button
                          type="button"
                          aria-label="Close"
                          style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
                        >
                          <X size={18} />
                        </button>
                      </Dialog.Close>
                    </div>

                    {createError && (
                      <div className={cms.errorBox} role="alert">
                        {createError}
                      </div>
                    )}

                    <form onSubmit={handleCreateCourse}>
                      <div className={cms.gridTwo}>
                        <div className={`${cms.field} ${cms.fullSpan}`}>
                          <label htmlFor="nc-title">Course title (5–140 chars)</label>
                          <input
                            id="nc-title"
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            required
                          />
                        </div>

                        <div className={`${cms.field} ${cms.fullSpan}`}>
                          <label htmlFor="nc-subtitle">Subtitle (optional)</label>
                          <input
                            id="nc-subtitle"
                            type="text"
                            value={subtitle}
                            onChange={(e) => setSubtitle(e.target.value)}
                          />
                        </div>

                        <div className={cms.field}>
                          <label htmlFor="nc-cat">Category</label>
                          <select
                            id="nc-cat"
                            value={categoryId}
                            onChange={(e) => setCategoryId(e.target.value)}
                            required
                          >
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className={cms.field}>
                          <label htmlFor="nc-price">Price in INR (0 = Free)</label>
                          <input
                            id="nc-price"
                            type="number"
                            min={0}
                            max={500000}
                            value={priceInr}
                            onChange={(e) => setPriceInr(e.target.value)}
                            required
                          />
                        </div>

                        <div className={cms.field}>
                          <label htmlFor="nc-level">Level</label>
                          <select
                            id="nc-level"
                            value={level}
                            onChange={(e) => setLevel(e.target.value)}
                          >
                            <option value="BEGINNER">BEGINNER</option>
                            <option value="INTERMEDIATE">INTERMEDIATE</option>
                            <option value="ADVANCED">ADVANCED</option>
                          </select>
                        </div>

                        <div className={cms.field}>
                          <label htmlFor="nc-style">Trading style</label>
                          <select
                            id="nc-style"
                            value={style}
                            onChange={(e) => setStyle(e.target.value)}
                          >
                            <option value="DELIVERY">DELIVERY</option>
                            <option value="SWING">SWING</option>
                            <option value="INTRADAY">INTRADAY</option>
                          </select>
                        </div>

                        <div className={cms.field}>
                          <label htmlFor="nc-format">Format</label>
                          <select
                            id="nc-format"
                            value={format}
                            onChange={(e) => setFormat(e.target.value)}
                          >
                            <option value="RECORDED">RECORDED</option>
                            <option value="LIVE">LIVE</option>
                            <option value="HYBRID">HYBRID</option>
                          </select>
                        </div>

                        <div className={cms.field}>
                          <label htmlFor="nc-hours">Estimated hours</label>
                          <input
                            id="nc-hours"
                            type="number"
                            min={0.5}
                            step="0.5"
                            value={estimatedHours}
                            onChange={(e) => setEstimatedHours(e.target.value)}
                            required
                          />
                        </div>

                        <div className={`${cms.field} ${cms.fullSpan}`}>
                          <label htmlFor="nc-desc">Full description (min 30 chars)</label>
                          <textarea
                            id="nc-desc"
                            rows={3}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            required
                          />
                        </div>

                        <div className={cms.field}>
                          <label htmlFor="nc-obj">Objectives (one per line)</label>
                          <textarea
                            id="nc-obj"
                            rows={3}
                            value={objectivesText}
                            onChange={(e) => setObjectivesText(e.target.value)}
                            required
                          />
                        </div>

                        <div className={cms.field}>
                          <label htmlFor="nc-out">Outcomes (one per line)</label>
                          <textarea
                            id="nc-out"
                            rows={3}
                            value={outcomesText}
                            onChange={(e) => setOutcomesText(e.target.value)}
                            required
                          />
                        </div>

                        <div className={cms.field}>
                          <label htmlFor="nc-prereq">Prerequisites text</label>
                          <input
                            id="nc-prereq"
                            type="text"
                            value={prerequisitesText}
                            onChange={(e) => setPrerequisitesText(e.target.value)}
                          />
                        </div>

                        <div className={cms.field}>
                          <label htmlFor="nc-lang">Language</label>
                          <input
                            id="nc-lang"
                            type="text"
                            value={language}
                            onChange={(e) => setLanguage(e.target.value)}
                          />
                        </div>

                        <div className={`${cms.field} ${cms.fullSpan}`}>
                          <label htmlFor="nc-refund">Refund policy text (min 10 chars)</label>
                          <input
                            id="nc-refund"
                            type="text"
                            value={refundPolicyText}
                            onChange={(e) => setRefundPolicyText(e.target.value)}
                            required
                          />
                        </div>

                        {isAdmin && (
                          <div className={`${cms.field} ${cms.fullSpan}`}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <Checkbox.Root
                                checked={isOfficial}
                                onCheckedChange={(v) => setIsOfficial(Boolean(v))}
                                style={{
                                  width: '20px',
                                  height: '20px',
                                  border: '1px solid var(--color-outline)',
                                  borderRadius: '4px',
                                  background: isOfficial ? 'var(--color-primary)' : '#fff',
                                  color: '#fff',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Checkbox.Indicator>
                                  <Check size={14} weight="bold" />
                                </Checkbox.Indicator>
                              </Checkbox.Root>
                              <span>Mark as Official Practice Desk Programme (Admin only)</span>
                            </label>
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                        <Dialog.Close asChild>
                          <button type="button" className={`${cms.btn} ${cms.btnSecondary}`}>
                            Cancel
                          </button>
                        </Dialog.Close>
                        <button
                          type="submit"
                          className={`${cms.btn} ${cms.btnPrimary}`}
                          disabled={creating}
                        >
                          {creating ? 'Creating…' : 'Create & Open Builder'}
                        </button>
                      </div>
                    </form>
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
            </div>

            {errorMsg && (
              <div className={cms.errorBox} role="alert">
                {errorMsg}
              </div>
            )}

            {courses.length === 0 ? (
              <div className={cms.cardBox}>
                <p className={cms.muted} style={{ marginBottom: '12px' }}>
                  No authored courses yet. Click <strong>New Draft Course</strong> to start building.
                </p>
              </div>
            ) : (
              <div className={cms.panel}>
                <div className={cms.tableWrap}>
                  <table className={cms.table}>
                    <thead>
                      <tr>
                        <th>Programme</th>
                        <th>Mentor</th>
                        <th>Category &amp; Track</th>
                        <th>Syllabus</th>
                        <th>Price</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {coursesPg.pageItems.map((course) => (
                        <tr key={course.id}>
                          <td>
                            <strong style={{ display: 'block' }}>{course.title}</strong>
                            <span className={cms.muted} style={{ fontSize: '0.8rem' }}>
                              {course.slug}
                              {course.isOfficial ? ' · Official' : ''}
                            </span>
                            {course.qualityNotes && (
                              <div
                                className={cms.warnBox}
                                style={{ marginTop: '6px', marginBottom: 0, padding: '6px 10px', fontSize: '0.8rem' }}
                              >
                                Quality note: {course.qualityNotes}
                              </div>
                            )}
                          </td>
                          <td>
                            <strong style={{ display: 'block', fontSize: '0.9rem' }}>
                              {course.educatorName || 'Practice Desk Faculty'}
                            </strong>
                            {course.educatorEmail && (
                              <span className={cms.muted} style={{ fontSize: '0.78rem' }}>
                                {course.educatorEmail}
                              </span>
                            )}
                          </td>
                          <td>
                            <div>{course.category?.name || 'General'}</div>
                            <span className={cms.muted} style={{ fontSize: '0.8rem' }}>
                              {course.level} · {course.style} · {course.format}
                            </span>
                          </td>
                          <td className="tabular">
                            {course.moduleCount} modules · {course.lessonCount} lessons
                          </td>
                          <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                            {course.priceInr === 0 ? 'Free' : `₹${Number(course.priceInr).toLocaleString('en-IN')}`}
                          </td>
                          <td>
                            <span
                              className={`${cms.badge} ${
                                course.status === 'PUBLISHED'
                                  ? cms.badgeSuccess
                                  : course.status === 'CHANGES_REQUESTED'
                                  ? cms.badgeWarn
                                  : course.status === 'SUSPENDED'
                                  ? cms.badgeDanger
                                  : cms.badgeOutline
                              }`}
                            >
                              {course.status}
                            </span>
                          </td>
                          <td>
                            <Link
                              href={`/courses/${course.id}`}
                              onMouseEnter={() => prefetchCourseBuilderData(course.id)}
                              onFocus={() => prefetchCourseBuilderData(course.id)}
                              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                            >
                              Open Builder
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={coursesPg.page}
                  totalPages={coursesPg.totalPages}
                  totalItems={coursesPg.totalItems}
                  pageSize={coursesPg.pageSize}
                  pageSizeOptions={[6, 12, 24]}
                  onPageChange={coursesPg.setPage}
                  onPageSizeChange={coursesPg.setPageSize}
                  itemLabel="programmes"
                  idPrefix="courses-pg"
                />
              </div>
            )}
          </div>
        )}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Tabs from '@radix-ui/react-tabs';
import { UserSwitch } from '@phosphor-icons/react';
import { PageHeaderSkeleton, TableSkeleton, TabsSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import ProgrammesPageEditor from '../../components/ProgrammesPageEditor';
import HomePageEditor from '../../components/HomePageEditor';
import SiteConfigEditor from '../../components/SiteConfigEditor';
import SeoConfigEditor from '../../components/SeoConfigEditor';
import ListingPageConfigEditor from '../../components/ListingPageConfigEditor';
import PracticeDrillsManager from '../../components/PracticeDrillsManager';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache, peekMemoryCache } from '../../lib/api-client';
import cms from '../../styles/cms.module.css';

const ALL_ROLES = ['STUDENT', 'EDUCATOR', 'QUALITY_MANAGER', 'ADMIN'];

/**
 * Admin Governance Console (/admin) for user roles/suspensions,
 * category management, and featured programme curation.
 */
export default function AdminConsolePage() {
  const router = useRouter();
  const { user, loading, impersonation, startImpersonating } = useAuth();
  const roles = user?.roles || [];
  const isAdmin = roles.includes('ADMIN');
  const [impersonatingId, setImpersonatingId] = useState('');

  // Users state
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [users, setUsers] = useState(() => peekMemoryCache('/admin/users?limit=30')?.users || []);
  const [editingUserId, setEditingUserId] = useState('');
  const [roleSelection, setRoleSelection] = useState([]);

  // Categories & featured courses state
  const [categories, setCategories] = useState(
    () => peekMemoryCache('/categories')?.categories || []
  );
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catImageUrl, setCatImageUrl] = useState('');
  const [catAccentColor, setCatAccentColor] = useState('');
  const [editingCatId, setEditingCatId] = useState('');
  const [editCatDraft, setEditCatDraft] = useState({
    name: '',
    description: '',
    imageUrl: '',
    accentColor: '',
    sortOrder: '0',
  });
  const [savingCat, setSavingCat] = useState(false);
  const [courses, setCourses] = useState(
    () => peekMemoryCache('/courses?limit=30&sort=featured')?.courses || []
  );
  const [adminOrders, setAdminOrders] = useState(
    () => peekMemoryCache('/payments/admin/orders?limit=25')?.orders || []
  );
  const [refundReason, setRefundReason] = useState('');
  const [refundingPaymentId, setRefundingPaymentId] = useState('');

  // Marketplace Revenue, Payouts & Moderation Reports state
  const [revSummary, setRevSummary] = useState(() => peekMemoryCache('/revenue/admin/summary'));
  const [platformFeePct, setPlatformFeePct] = useState(
    () => String(peekMemoryCache('/revenue/admin/summary')?.rates?.platformFeePct ?? 20)
  );
  const [gstPct, setGstPct] = useState(
    () => String(peekMemoryCache('/revenue/admin/summary')?.rates?.gstPct ?? 18)
  );
  const [tdsPct, setTdsPct] = useState(
    () => String(peekMemoryCache('/revenue/admin/summary')?.rates?.tdsPct ?? 1)
  );
  const [settlingEducatorId, setSettlingEducatorId] = useState('');
  const [reports, setReports] = useState(() => peekMemoryCache('/community/reports')?.reports || []);

  const [fetching, setFetching] = useState(
    () =>
      !(
        peekMemoryCache('/admin/users?limit=30') &&
        peekMemoryCache('/categories') &&
        peekMemoryCache('/courses?limit=30&sort=featured')
      )
  );
  const [hasLoaded, setHasLoaded] = useState(() =>
    Boolean(
      peekMemoryCache('/admin/users?limit=30') &&
        peekMemoryCache('/categories') &&
        peekMemoryCache('/courses?limit=30&sort=featured')
    )
  );
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const usersPg = usePagination(users, { initialPageSize: 8, resetKey: `${userSearch}|${roleFilter}` });
  const catsPg = usePagination(categories, { initialPageSize: 6 });
  const featuredPg = usePagination(courses, { initialPageSize: 8 });
  const ordersPg = usePagination(adminOrders, { initialPageSize: 8 });
  const payoutsPg = usePagination(revSummary?.pendingByEducator || [], { initialPageSize: 6 });
  const reportsPg = usePagination(reports, { initialPageSize: 6 });

  const applyAdminData = useCallback(({ uRes, catRes, cRes, ordRes, revRes, repRes }) => {
    if (uRes) setUsers(uRes.users || []);
    if (catRes) setCategories(catRes.categories || []);
    if (cRes) setCourses(cRes.courses || []);
    if (ordRes) setAdminOrders(ordRes.orders || []);
    if (revRes) {
      setRevSummary(revRes);
      if (revRes.rates) {
        setPlatformFeePct(String(revRes.rates.platformFeePct ?? 20));
        setGstPct(String(revRes.rates.gstPct ?? 18));
        setTdsPct(String(revRes.rates.tdsPct ?? 1));
      }
    }
    if (repRes) setReports(repRes.reports || []);
  }, []);

  const loadAdminData = useCallback(async () => {
    const qs = new URLSearchParams({ limit: '30' });
    if (userSearch.trim()) qs.set('q', userSearch.trim());
    if (roleFilter) qs.set('role', roleFilter);
    const usersPath = `/admin/users?${qs.toString()}`;
    const catsPath = '/categories';
    const coursesPath = '/courses?limit=30&sort=featured';
    const ordersPath = '/payments/admin/orders?limit=25';
    const revPath = '/revenue/admin/summary';
    const repPath = '/community/reports';

    const cachedUsers = peekApiCache(usersPath);
    const cachedCats = peekApiCache(catsPath);
    const cachedCourses = peekApiCache(coursesPath);
    if (cachedUsers && cachedCats && cachedCourses) {
      applyAdminData({
        uRes: cachedUsers,
        catRes: cachedCats,
        cRes: cachedCourses,
        ordRes: peekApiCache(ordersPath),
        revRes: peekApiCache(revPath),
        repRes: peekApiCache(repPath),
      });
      setFetching(false);
      setHasLoaded(true);
    } else {
      setFetching(true);
    }
    setErrorMsg('');
    try {
      const [uRes, catRes, cRes, ordRes, revRes, repRes] = await Promise.all([
        apiRequest(usersPath),
        apiRequest(catsPath, { skipAuthRefresh: true }),
        apiRequest(coursesPath, { skipAuthRefresh: true }),
        apiRequest(ordersPath).catch(() => ({ orders: [] })),
        apiRequest(revPath).catch(() => null),
        apiRequest(repPath).catch(() => ({ reports: [] })),
      ]);
      applyAdminData({ uRes, catRes, cRes, ordRes, revRes, repRes });
      setHasLoaded(true);
    } catch (err) {
      setErrorMsg(err.message || 'Could not load admin console.');
    } finally {
      setFetching(false);
    }
  }, [userSearch, roleFilter, applyAdminData]);

  useEffect(() => {
    if (user && isAdmin) {
      loadAdminData();
    } else if (!loading) {
      setFetching(false);
    }
  }, [user, isAdmin, loading, loadAdminData]);

  async function toggleUserStatus(target) {
    setNotice('');
    setErrorMsg('');
    const nextStatus = target.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await apiRequest(`/admin/users/${target.id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus, reason: 'Updated via Studio Admin console' },
      });
      setNotice(`${target.email} marked ${nextStatus}.`);
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update account status.');
    }
  }

  function startEditRoles(target) {
    setEditingUserId(target.id);
    setRoleSelection(target.roles || ['STUDENT']);
  }

  function toggleRoleCode(code) {
    setRoleSelection((prev) =>
      prev.includes(code) ? prev.filter((r) => r !== code) : [...prev, code]
    );
  }

  async function handleImpersonateRow(target) {
    setNotice('');
    setErrorMsg('');
    setImpersonatingId(target.id);
    try {
      const result = await startImpersonating(target.id, { returnPath: '/admin' });
      const nextRoles = result?.user?.roles || target.roles || [];
      if (!nextRoles.includes('ADMIN')) {
        router.push('/');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not impersonate selected user.');
    } finally {
      setImpersonatingId('');
    }
  }

  async function saveRoles(targetId) {
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest(`/admin/users/${targetId}/roles`, {
        method: 'PATCH',
        body: { roles: roleSelection },
      });
      setEditingUserId('');
      setNotice('User roles updated.');
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update roles.');
    }
  }

  async function handleCreateCategory(e) {
    e.preventDefault();
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest('/admin/categories', {
        method: 'POST',
        body: {
          name: catName.trim(),
          slug: catSlug.trim().toLowerCase(),
          description: catDesc.trim() || null,
          imageUrl: catImageUrl.trim() || null,
          accentColor: catAccentColor.trim() || null,
        },
      });
      setCatName('');
      setCatSlug('');
      setCatDesc('');
      setCatImageUrl('');
      setCatAccentColor('');
      setNotice('Category created.');
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not create category.');
    }
  }

  function startEditCategory(cat) {
    setEditingCatId(cat.id);
    setEditCatDraft({
      name: cat.name || '',
      description: cat.description || '',
      imageUrl: cat.imageUrl || '',
      accentColor: cat.accentColor || '',
      sortOrder: String(cat.sortOrder ?? 0),
    });
  }

  async function saveCategoryEdit(catId) {
    setSavingCat(true);
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest(`/admin/categories/${catId}`, {
        method: 'PATCH',
        body: {
          name: editCatDraft.name.trim(),
          description: editCatDraft.description.trim() || null,
          imageUrl: editCatDraft.imageUrl.trim() || null,
          accentColor: editCatDraft.accentColor.trim() || null,
          sortOrder: Number(editCatDraft.sortOrder) || 0,
        },
      });
      setEditingCatId('');
      setNotice('Learning path category updated.');
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update category.');
    } finally {
      setSavingCat(false);
    }
  }

  async function toggleFeatured(course) {
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest(`/admin/courses/${course.id}/featured`, {
        method: 'PATCH',
        body: { isFeatured: !course.isFeatured },
      });
      setNotice(
        `${course.title} ${!course.isFeatured ? 'featured on homepage' : 'removed from featured'}.`
      );
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not toggle featured status.');
    }
  }

  async function handleAdminRefund(paymentId) {
    const reason = (refundReason || 'Approved 7-day student refund request').trim();
    setRefundingPaymentId(paymentId);
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest('/payments/refunds', {
        method: 'POST',
        body: { paymentId, reason },
      });
      setRefundReason('');
      setNotice('Refund processed and enrolment reversed.');
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not process refund.');
    } finally {
      setRefundingPaymentId('');
    }
  }

  async function handleSaveRates(e) {
    e.preventDefault();
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest('/revenue/admin/settings', {
        method: 'PUT',
        body: {
          platformFeePct: Number(platformFeePct),
          gstPct: Number(gstPct),
          tdsPct: Number(tdsPct),
        },
      });
      setNotice('Configurable revenue share, GST, and TDS rates updated.');
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update rates.');
    }
  }

  async function handleSettlePayout(educatorId) {
    setSettlingEducatorId(educatorId);
    setNotice('');
    setErrorMsg('');
    try {
      const res = await apiRequest('/revenue/admin/payouts', {
        method: 'POST',
        body: { educatorId },
      });
      setNotice(`Payout settled (${res.payout.referenceNumber} · ₹${Number(res.payout.amountInr).toLocaleString('en-IN')}).`);
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not record payout.');
    } finally {
      setSettlingEducatorId('');
    }
  }

  async function handleResolveReport(reportId, status, hideTarget = false) {
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest(`/community/reports/${reportId}`, {
        method: 'PATCH',
        body: {
          status,
          hideTarget,
          resolution: hideTarget
            ? 'Content hidden by moderator review.'
            : `Marked ${status} by Admin.`,
        },
      });
      setNotice(`Report marked ${status}.`);
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not resolve report.');
    }
  }

  return (
    <div className={cms.container}>
        {loading || (fetching && !hasLoaded) ? (
          <div className={cms.stack}>
            <PageHeaderSkeleton withAction={false} />
            <TabsSkeleton count={4} />
            <TableSkeleton columns={5} rows={6} />
          </div>
        ) : !user || !isAdmin ? (
          <div className={cms.cardBox}>
            <h1 className={cms.pageTitle}>Admin access required</h1>
            <p className={cms.muted}>Sign in with an <code>ADMIN</code> account to access user and taxonomy governance.</p>
            <Link href="/" className={`${cms.btn} ${cms.btnPrimary}`}>
              Go to Studio Overview
            </Link>
          </div>
        ) : (
          <div className={cms.stack}>
            <div className={cms.pageHead}>
              <div>
                <h1 className={cms.pageTitle}>Admin Governance Console</h1>
                <p className={cms.muted} style={{ marginBottom: 0 }}>
                  Manage registered users, role assignments, categories, and featured programmes.
                </p>
              </div>
            </div>

            {notice && (
              <div className={cms.noticeBox} role="status">
                {notice}
              </div>
            )}
            {errorMsg && (
              <div className={cms.errorBox} role="alert">
                {errorMsg}
              </div>
            )}

            <Tabs.Root defaultValue="users">
              <Tabs.List className={cms.tabsList}>
                <Tabs.Trigger value="users" className={cms.tabTrigger}>
                  Users &amp; Roles ({users.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="categories" className={cms.tabTrigger}>
                  Categories ({categories.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="featured" className={cms.tabTrigger}>
                  Featured Programmes ({courses.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="orders" className={cms.tabTrigger}>
                  Orders &amp; Refunds ({adminOrders.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="payouts" className={cms.tabTrigger}>
                  Payouts &amp; Tax Rates
                </Tabs.Trigger>
                <Tabs.Trigger value="reports" className={cms.tabTrigger}>
                  Moderation Reports ({reports.filter((r) => r.status === 'OPEN').length} open)
                </Tabs.Trigger>
                <Tabs.Trigger value="home-page" className={cms.tabTrigger}>
                  Home Page
                </Tabs.Trigger>
                <Tabs.Trigger value="site-config" className={cms.tabTrigger}>
                  Header &amp; Footer
                </Tabs.Trigger>
                <Tabs.Trigger value="seo" className={cms.tabTrigger}>
                  SEO &amp; Sitemap
                </Tabs.Trigger>
                <Tabs.Trigger value="programmes-page" className={cms.tabTrigger}>
                  Programmes Page
                </Tabs.Trigger>
                <Tabs.Trigger value="educators-page" className={cms.tabTrigger}>
                  Educators Page
                </Tabs.Trigger>
                <Tabs.Trigger value="mentorship-page" className={cms.tabTrigger}>
                  Mentorship Page
                </Tabs.Trigger>
                <Tabs.Trigger value="practice-page" className={cms.tabTrigger}>
                  Practice Lab Page
                </Tabs.Trigger>
                <Tabs.Trigger value="practice-drills" className={cms.tabTrigger}>
                  Practice Drills
                </Tabs.Trigger>
                <Tabs.Trigger value="programme-detail-page" className={cms.tabTrigger}>
                  Programme Detail
                </Tabs.Trigger>
                <Tabs.Trigger value="educator-detail-page" className={cms.tabTrigger}>
                  Educator Profile
                </Tabs.Trigger>
                <Tabs.Trigger value="certificate-detail-page" className={cms.tabTrigger}>
                  Certificate Page
                </Tabs.Trigger>
              </Tabs.List>

              {/* Users Tab */}
              <Tabs.Content value="users">
                <div className={cms.panel}>
                  <div className={cms.gridTwo} style={{ marginBottom: '14px' }}>
                    <div className={cms.field} style={{ marginBottom: 0 }}>
                      <label htmlFor="adm-q">Search email or name</label>
                      <input
                        id="adm-q"
                        type="search"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="e.g. meera"
                      />
                    </div>
                    <div className={cms.field} style={{ marginBottom: 0 }}>
                      <label htmlFor="adm-role">Filter by role</label>
                      <select
                        id="adm-role"
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                      >
                        <option value="">All roles</option>
                        {ALL_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className={cms.tableWrap}>
                    <table className={cms.table}>
                      <thead>
                        <tr>
                          <th>User</th>
                          <th>Roles</th>
                          <th>Educator</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {usersPg.pageItems.map((u) => (
                          <tr key={u.id}>
                            <td>
                              <strong>{u.fullName || 'Unnamed'}</strong>
                              <div className={cms.muted} style={{ fontSize: '0.8rem' }}>
                                {u.email}
                              </div>
                            </td>
                            <td>
                              {editingUserId === u.id ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                    {ALL_ROLES.map((code) => (
                                      <label
                                        key={code}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem' }}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={roleSelection.includes(code)}
                                          onChange={() => toggleRoleCode(code)}
                                        />
                                        <span>{code}</span>
                                      </label>
                                    ))}
                                  </div>
                                  <div style={{ display: 'flex', gap: '6px' }}>
                                    <button
                                      type="button"
                                      onClick={() => saveRoles(u.id)}
                                      className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                                    >
                                      Save roles
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingUserId('')}
                                      className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                  {u.roles.map((r) => (
                                    <span key={r} className={`${cms.badge} ${cms.badgeOutline}`}>
                                      {r}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td>{u.educatorStatus || '—'}</td>
                            <td>
                              <span
                                className={`${cms.badge} ${
                                  u.status === 'ACTIVE' ? cms.badgeSuccess : cms.badgeDanger
                                }`}
                              >
                                {u.status}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                {u.status === 'ACTIVE' &&
                                  u.id !== user?.id &&
                                  u.id !== impersonation?.actor?.id && (
                                    <button
                                      type="button"
                                      disabled={impersonatingId === u.id}
                                      onClick={() => handleImpersonateRow(u)}
                                      className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                      title={`Preview Studio as ${u.fullName || u.email}`}
                                    >
                                      <UserSwitch size={14} aria-hidden="true" />
                                      <span>
                                        {impersonatingId === u.id ? 'Switching…' : 'Impersonate'}
                                      </span>
                                    </button>
                                  )}
                                <button
                                  type="button"
                                  onClick={() => startEditRoles(u)}
                                  className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                >
                                  Roles
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleUserStatus(u)}
                                  className={`${cms.btn} ${
                                    u.status === 'ACTIVE' ? cms.btnDanger : cms.btnPrimary
                                  } ${cms.btnSm}`}
                                >
                                  {u.status === 'ACTIVE' ? 'Suspend' : 'Reinstate'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={usersPg.page}
                    totalPages={usersPg.totalPages}
                    totalItems={usersPg.totalItems}
                    pageSize={usersPg.pageSize}
                    pageSizeOptions={[8, 16, 30]}
                    onPageChange={usersPg.setPage}
                    onPageSizeChange={usersPg.setPageSize}
                    itemLabel="users"
                    idPrefix="admin-users-pg"
                  />
                </div>
              </Tabs.Content>

              {/* Categories Tab */}
              <Tabs.Content value="categories">
                <div className={cms.gridTwo}>
                  <div className={cms.panel}>
                    <h2 style={{ fontSize: '1.15rem', marginBottom: '4px' }}>Existing Learning Paths &amp; Categories</h2>
                    <p className={cms.muted} style={{ fontSize: '0.82rem', marginBottom: '12px' }}>
                      Each category appears as a Learning Path card on the homepage (PATH 01, PATH 02, …). Assign courses to a path from Courses &amp; Lessons.
                    </p>
                    <div className={cms.stack} style={{ gap: '8px' }}>
                      {catsPg.pageItems.map((cat) => {
                        const isEditing = editingCatId === cat.id;
                        const webOrigin = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';
                        const rawPreview = (isEditing ? editCatDraft.imageUrl : cat.imageUrl) || `/images/tracks/${cat.slug}.jpg`;
                        const previewSrc = rawPreview.startsWith('/') ? `${webOrigin}${rawPreview}` : rawPreview;
                        return (
                          <div
                            key={cat.id}
                            style={{
                              padding: '12px',
                              border: '1px solid var(--color-outline-variant)',
                              borderLeft: `4px solid ${(isEditing ? editCatDraft.accentColor : cat.accentColor) || 'var(--color-primary)'}`,
                              borderRadius: 'var(--radius-xs)',
                            }}
                          >
                            {!isEditing ? (
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                  <img
                                    src={previewSrc}
                                    alt=""
                                    style={{ width: '56px', height: '34px', objectFit: 'cover', borderRadius: '6px', background: '#f5f6fa', border: '1px solid var(--color-outline-variant)', flexShrink: 0 }}
                                  />
                                  <div>
                                    <strong>{cat.name}</strong>{' '}
                                    <span className={cms.mono}>({cat.slug})</span>
                                    <div className={cms.muted} style={{ fontSize: '0.8rem' }}>
                                      {cat.courseCount} published courses · Order {cat.sortOrder ?? 0}
                                      {cat.accentColor ? ` · ${cat.accentColor}` : ''}
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => startEditCategory(cat)}
                                  className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                >
                                  Edit
                                </button>
                              </div>
                            ) : (
                              <div className={cms.stack} style={{ gap: '8px' }}>
                                <div className={cms.gridTwo}>
                                  <div className={cms.field} style={{ marginBottom: 0 }}>
                                    <label htmlFor={`ec-name-${cat.id}`}>Name</label>
                                    <input
                                      id={`ec-name-${cat.id}`}
                                      type="text"
                                      value={editCatDraft.name}
                                      onChange={(e) => setEditCatDraft((p) => ({ ...p, name: e.target.value }))}
                                    />
                                  </div>
                                  <div className={cms.field} style={{ marginBottom: 0 }}>
                                    <label htmlFor={`ec-ord-${cat.id}`}>Sort order</label>
                                    <input
                                      id={`ec-ord-${cat.id}`}
                                      type="number"
                                      min={0}
                                      max={999}
                                      value={editCatDraft.sortOrder}
                                      onChange={(e) => setEditCatDraft((p) => ({ ...p, sortOrder: e.target.value }))}
                                    />
                                  </div>
                                </div>
                                <div className={cms.field} style={{ marginBottom: 0 }}>
                                  <label htmlFor={`ec-desc-${cat.id}`}>Description</label>
                                  <textarea
                                    id={`ec-desc-${cat.id}`}
                                    rows={2}
                                    value={editCatDraft.description}
                                    onChange={(e) => setEditCatDraft((p) => ({ ...p, description: e.target.value }))}
                                  />
                                </div>
                                <div className={cms.gridTwo}>
                                  <div className={cms.field} style={{ marginBottom: 0 }}>
                                    <label htmlFor={`ec-img-${cat.id}`}>Artwork URL (optional)</label>
                                    <input
                                      id={`ec-img-${cat.id}`}
                                      type="text"
                                      placeholder={`/images/tracks/${cat.slug}.jpg`}
                                      value={editCatDraft.imageUrl}
                                      onChange={(e) => setEditCatDraft((p) => ({ ...p, imageUrl: e.target.value }))}
                                    />
                                  </div>
                                  <div className={cms.field} style={{ marginBottom: 0 }}>
                                    <label htmlFor={`ec-clr-${cat.id}`}>Accent hex (optional)</label>
                                    <input
                                      id={`ec-clr-${cat.id}`}
                                      type="text"
                                      placeholder="#14b57f"
                                      value={editCatDraft.accentColor}
                                      onChange={(e) => setEditCatDraft((p) => ({ ...p, accentColor: e.target.value }))}
                                    />
                                  </div>
                                </div>
                                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                                  <button
                                    type="button"
                                    onClick={() => setEditingCatId('')}
                                    className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingCat}
                                    onClick={() => saveCategoryEdit(cat.id)}
                                    className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                                  >
                                    {savingCat ? 'Saving…' : 'Save Path'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <Pagination
                      page={catsPg.page}
                      totalPages={catsPg.totalPages}
                      totalItems={catsPg.totalItems}
                      pageSize={catsPg.pageSize}
                      pageSizeOptions={[6, 12, 24]}
                      onPageChange={catsPg.setPage}
                      onPageSizeChange={catsPg.setPageSize}
                      itemLabel="categories"
                      idPrefix="admin-cats-pg"
                      standalone
                    />
                  </div>

                  <form className={cms.panel} onSubmit={handleCreateCategory}>
                    <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>Add Category</h2>
                    <div className={cms.field}>
                      <label htmlFor="cat-name">Name</label>
                      <input
                        id="cat-name"
                        type="text"
                        value={catName}
                        onChange={(e) => setCatName(e.target.value)}
                        required
                      />
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="cat-slug">Slug (lowercase + hyphens)</label>
                      <input
                        id="cat-slug"
                        type="text"
                        value={catSlug}
                        onChange={(e) => setCatSlug(e.target.value)}
                        placeholder="e.g. options-hedging"
                        required
                      />
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="cat-desc">Description</label>
                      <textarea
                        id="cat-desc"
                        rows={2}
                        value={catDesc}
                        onChange={(e) => setCatDesc(e.target.value)}
                      />
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="cat-img">Artwork URL (optional)</label>
                      <input
                        id="cat-img"
                        type="text"
                        value={catImageUrl}
                        onChange={(e) => setCatImageUrl(e.target.value)}
                        placeholder="https://... or /images/tracks/..."
                      />
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="cat-accent">Accent color hex (optional)</label>
                      <input
                        id="cat-accent"
                        type="text"
                        value={catAccentColor}
                        onChange={(e) => setCatAccentColor(e.target.value)}
                        placeholder="#14b57f"
                      />
                    </div>
                    <button type="submit" className={`${cms.btn} ${cms.btnPrimary}`}>
                      Create Category
                    </button>
                  </form>
                </div>
              </Tabs.Content>

              {/* Featured Tab */}
              <Tabs.Content value="featured">
                <div className={cms.panel}>
                  <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>
                    Feature Published Programmes
                  </h2>
                  <div className={cms.tableWrap}>
                    <table className={cms.table}>
                      <thead>
                        <tr>
                          <th>Title</th>
                          <th>Educator</th>
                          <th>Featured</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {featuredPg.pageItems.map((c) => (
                          <tr key={c.id}>
                            <td>
                              <strong>{c.title}</strong>
                              <div className={cms.muted} style={{ fontSize: '0.8rem' }}>
                                {c.slug}
                              </div>
                            </td>
                            <td>{c.educator?.fullName}</td>
                            <td>
                              <span
                                className={`${cms.badge} ${
                                  c.isFeatured ? cms.badgeSuccess : cms.badgeOutline
                                }`}
                              >
                                {c.isFeatured ? 'FEATURED' : 'STANDARD'}
                              </span>
                            </td>
                            <td>
                              <button
                                type="button"
                                onClick={() => toggleFeatured(c)}
                                className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                              >
                                {c.isFeatured ? 'Unfeature' : 'Feature on Home'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={featuredPg.page}
                    totalPages={featuredPg.totalPages}
                    totalItems={featuredPg.totalItems}
                    pageSize={featuredPg.pageSize}
                    pageSizeOptions={[8, 16, 30]}
                    onPageChange={featuredPg.setPage}
                    onPageSizeChange={featuredPg.setPageSize}
                    itemLabel="programmes"
                    idPrefix="admin-featured-pg"
                  />
                </div>
              </Tabs.Content>

              {/* Orders & Refunds Tab */}
              <Tabs.Content value="orders">
                <div className={cms.panel}>
                  <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
                    <h2 style={{ fontSize: '1.15rem' }}>Platform Orders, Payments &amp; Refunds</h2>
                    <div className={cms.field} style={{ marginBottom: 0, minWidth: '280px' }}>
                      <input
                        type="text"
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        placeholder="Refund reason (min 5 chars, optional default)"
                      />
                    </div>
                  </div>
                  <div className={cms.tableWrap}>
                    <table className={cms.table}>
                      <thead>
                        <tr>
                          <th>Receipt &amp; Student</th>
                          <th>Programme</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ordersPg.pageItems.map((ord) => {
                          const capturedPayment = (ord.payments || []).find(
                            (p) => p.status === 'CAPTURED'
                          );
                          return (
                            <tr key={ord.id}>
                              <td>
                                <strong>{ord.receiptNumber}</strong>
                                <div className={cms.muted} style={{ fontSize: '0.8rem' }}>
                                  {ord.user?.profile?.fullName || ord.user?.email}
                                </div>
                              </td>
                              <td>{ord.course?.title}</td>
                              <td className="tabular">₹{(ord.amountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                              <td>
                                <span
                                  className={`${cms.badge} ${
                                    ord.status === 'PAID'
                                      ? cms.badgeSuccess
                                      : ord.status === 'REFUNDED'
                                      ? cms.badgeWarn
                                      : cms.badgeOutline
                                  }`}
                                >
                                  {ord.status}
                                </span>
                              </td>
                              <td>
                                {capturedPayment && ord.status === 'PAID' ? (
                                  <button
                                    type="button"
                                    disabled={refundingPaymentId === capturedPayment.id}
                                    onClick={() => handleAdminRefund(capturedPayment.id)}
                                    className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                                  >
                                    {refundingPaymentId === capturedPayment.id
                                      ? 'Refunding…'
                                      : 'Issue Full Refund'}
                                  </button>
                                ) : (
                                  <span className={cms.muted} style={{ fontSize: '0.8rem' }}>
                                    {ord.enrolment?.status || '—'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={ordersPg.page}
                    totalPages={ordersPg.totalPages}
                    totalItems={ordersPg.totalItems}
                    pageSize={ordersPg.pageSize}
                    pageSizeOptions={[8, 16, 30]}
                    onPageChange={ordersPg.setPage}
                    onPageSizeChange={ordersPg.setPageSize}
                    itemLabel="orders"
                    idPrefix="admin-orders-pg"
                  />
                </div>
              </Tabs.Content>

              {/* Payouts & Tax Rates Tab */}
              <Tabs.Content value="payouts">
                <div className={cms.stack} style={{ gap: '18px' }}>
                  <form className={cms.panel} onSubmit={handleSaveRates}>
                    <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>
                      Configurable Revenue Split, GST &amp; TDS Rules
                    </h2>
                    <div className={cms.gridThree}>
                      <div className={cms.field}>
                        <label htmlFor="adm-fee">Platform Fee (%)</label>
                        <input
                          id="adm-fee"
                          type="number"
                          min="0"
                          max="50"
                          step="0.5"
                          value={platformFeePct}
                          onChange={(e) => setPlatformFeePct(e.target.value)}
                        />
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="adm-gst">GST Included (%)</label>
                        <input
                          id="adm-gst"
                          type="number"
                          min="0"
                          max="28"
                          step="0.5"
                          value={gstPct}
                          onChange={(e) => setGstPct(e.target.value)}
                        />
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="adm-tds">TDS Withheld (%)</label>
                        <input
                          id="adm-tds"
                          type="number"
                          min="0"
                          max="20"
                          step="0.5"
                          value={tdsPct}
                          onChange={(e) => setTdsPct(e.target.value)}
                        />
                      </div>
                    </div>
                    <button type="submit" className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}>
                      Save Rates
                    </button>
                  </form>

                  <div className={cms.panel}>
                    <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>
                      Unsettled Educator Balances
                    </h2>
                    {!(revSummary?.pendingByEducator?.length > 0) ? (
                      <p className={cms.muted} style={{ marginBottom: 0 }}>
                        No unsettled educator earnings waiting for payout.
                      </p>
                    ) : (
                      <div className={cms.tableWrap}>
                        <table className={cms.table}>
                          <thead>
                            <tr>
                              <th>Educator</th>
                              <th>Unsettled Items</th>
                              <th>Balance Due</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {payoutsPg.pageItems.map((row) => (
                              <tr key={row.educatorId}>
                                <td>
                                  <strong>{row.educatorName}</strong>
                                  <div className={cms.muted} style={{ fontSize: '0.78rem' }}>
                                    {row.educatorEmail}
                                  </div>
                                </td>
                                <td className="tabular">{row.earningCount}</td>
                                <td className="tabular">
                                  <strong>₹{row.unpaidInr.toLocaleString('en-IN')}</strong>
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    disabled={settlingEducatorId === row.educatorId}
                                    onClick={() => handleSettlePayout(row.educatorId)}
                                    className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                                  >
                                    {settlingEducatorId === row.educatorId
                                      ? 'Settling…'
                                      : 'Settle Payout'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <Pagination
                      page={payoutsPg.page}
                      totalPages={payoutsPg.totalPages}
                      totalItems={payoutsPg.totalItems}
                      pageSize={payoutsPg.pageSize}
                      pageSizeOptions={[6, 12, 24]}
                      onPageChange={payoutsPg.setPage}
                      onPageSizeChange={payoutsPg.setPageSize}
                      itemLabel="balances"
                      idPrefix="admin-payouts-pg"
                    />
                  </div>
                </div>
              </Tabs.Content>

              {/* Moderation Reports Tab */}
              <Tabs.Content value="reports">
                <div className={cms.panel}>
                  <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>
                    Community &amp; Compliance Moderation Reports
                  </h2>
                  {reports.length === 0 ? (
                    <p className={cms.muted} style={{ marginBottom: 0 }}>
                      No moderation reports submitted yet.
                    </p>
                  ) : (
                    <div className={cms.tableWrap}>
                      <table className={cms.table}>
                        <thead>
                          <tr>
                            <th>Target &amp; Reporter</th>
                            <th>Reason</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {reportsPg.pageItems.map((rep) => (
                            <tr key={rep.id}>
                              <td>
                                <strong>{rep.targetType}</strong>
                                <div className={cms.muted} style={{ fontSize: '0.78rem' }}>
                                  By {rep.reporterName} · {new Date(rep.createdAt).toLocaleDateString('en-IN')}
                                </div>
                              </td>
                              <td>{rep.reason}</td>
                              <td>
                                <span
                                  className={`${cms.badge} ${
                                    rep.status === 'OPEN' ? cms.badgeWarn : cms.badgeSuccess
                                  }`}
                                >
                                  {rep.status}
                                </span>
                              </td>
                              <td>
                                {rep.status === 'OPEN' ? (
                                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                    <button
                                      type="button"
                                      onClick={() => handleResolveReport(rep.id, 'RESOLVED', true)}
                                      className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                                    >
                                      Hide Target &amp; Resolve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleResolveReport(rep.id, 'DISMISSED', false)}
                                      className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                    >
                                      Dismiss
                                    </button>
                                  </div>
                                ) : (
                                  <span className={cms.muted} style={{ fontSize: '0.78rem' }}>
                                    {rep.resolution || rep.resolvedByName || 'Handled'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <Pagination
                    page={reportsPg.page}
                    totalPages={reportsPg.totalPages}
                    totalItems={reportsPg.totalItems}
                    pageSize={reportsPg.pageSize}
                    pageSizeOptions={[6, 12, 24]}
                    onPageChange={reportsPg.setPage}
                    onPageSizeChange={reportsPg.setPageSize}
                    itemLabel="reports"
                    idPrefix="admin-reports-pg"
                  />
                </div>
              </Tabs.Content>

              {/* Home Page CMS Tab */}
              <Tabs.Content value="home-page">
                <HomePageEditor onNotice={setNotice} onError={setErrorMsg} />
              </Tabs.Content>

              {/* Global Site / Header / Footer CMS Tab */}
              <Tabs.Content value="site-config">
                <SiteConfigEditor onNotice={setNotice} onError={setErrorMsg} />
              </Tabs.Content>

              {/* SEO & Sitemap CMS Tab */}
              <Tabs.Content value="seo">
                <SeoConfigEditor onNotice={setNotice} onError={setErrorMsg} />
              </Tabs.Content>

              {/* Programmes Page CMS Tab */}
              <Tabs.Content value="programmes-page">
                <ProgrammesPageEditor
                  courses={courses}
                  categories={categories}
                  onNotice={setNotice}
                  onError={setErrorMsg}
                />
              </Tabs.Content>

              {/* Educators Directory Page CMS Tab */}
              <Tabs.Content value="educators-page">
                <ListingPageConfigEditor
                  pageKey="educators"
                  heading="Educators Directory Page (/educators)"
                  description="Strict PostgreSQL CMS copy, filter dropdown options, and educator card badges (page:educators)."
                  publicPath="/educators"
                  onNotice={setNotice}
                  onError={setErrorMsg}
                  fieldGroups={[
                    {
                      title: 'Hero Banner',
                      cols: 2,
                      fields: [
                        { key: 'heroKicker', label: 'Kicker' },
                        { key: 'heroTitle', label: 'Heading' },
                        { key: 'heroLead', label: 'Lead text', type: 'textarea', full: true },
                      ],
                    },
                    {
                      title: 'Filters & Options',
                      cols: 2,
                      fields: [
                        { key: 'searchLabel', label: 'Search label' },
                        { key: 'searchPlaceholder', label: 'Search placeholder' },
                        { key: 'specialisationLabel', label: 'Specialisation label' },
                        { key: 'languageLabel', label: 'Language label' },
                        { key: 'resetLabel', label: 'Reset button label' },
                        { key: 'itemLabel', label: 'Pagination item label' },
                        { key: 'specialisationOptions', label: 'Specialisation dropdown options', type: 'options' },
                        { key: 'languageOptions', label: 'Language dropdown options', type: 'options' },
                      ],
                    },
                    {
                      title: 'Cards & Empty States',
                      cols: 3,
                      fields: [
                        { key: 'verifiedBadge', label: 'Verified badge' },
                        { key: 'sebiBadge', label: 'SEBI badge' },
                        { key: 'educatorOnlyBadge', label: 'Educator-only badge' },
                        { key: 'experienceSuffix', label: 'Experience suffix' },
                        { key: 'viewProfileLabel', label: 'View profile CTA' },
                        { key: 'flagshipCourseLabel', label: 'Flagship course CTA' },
                        { key: 'emptyText', label: 'Empty state text', full: true },
                        { key: 'emptyCtaLabel', label: 'Empty state CTA' },
                      ],
                    },
                  ]}
                />
              </Tabs.Content>

              {/* Mentorship Page CMS Tab */}
              <Tabs.Content value="mentorship-page">
                <ListingPageConfigEditor
                  pageKey="mentorship"
                  heading="Mentorship & Consultations Page (/mentorship)"
                  description="Strict PostgreSQL CMS copy, format filters, and booking UI labels (page:mentorship)."
                  publicPath="/mentorship"
                  onNotice={setNotice}
                  onError={setErrorMsg}
                  fieldGroups={[
                    {
                      title: 'Header & Format Filter',
                      cols: 2,
                      fields: [
                        { key: 'title', label: 'Page heading' },
                        { key: 'formatAriaLabel', label: 'Format filter ARIA label' },
                        { key: 'subtitle', label: 'Subtitle', type: 'textarea', full: true },
                        { key: 'formatOptions', label: 'Format dropdown options', type: 'options' },
                      ],
                    },
                    {
                      title: 'Sections & Labels',
                      cols: 3,
                      fields: [
                        { key: 'bookedSectionHeading', label: 'Booked section heading' },
                        { key: 'availableSectionHeading', label: 'Available slots heading' },
                        { key: 'emptySlotsText', label: 'Empty slots message' },
                        { key: 'oneToOneLabel', label: '1:1 badge label' },
                        { key: 'groupLabel', label: 'Group badge label' },
                        { key: 'freeLabel', label: 'Free label' },
                        { key: 'mentorPrefix', label: 'Mentor prefix' },
                        { key: 'goalLabel', label: 'Study goal prefix' },
                        { key: 'learningPlanLabel', label: 'Learning plan prefix' },
                        { key: 'joinSessionLabel', label: 'Join button label' },
                        { key: 'cancelLabel', label: 'Cancel button label' },
                        { key: 'bookedBadge', label: 'Booked badge' },
                        { key: 'signInToBookLabel', label: 'Sign in CTA' },
                        { key: 'goalPlaceholder', label: 'Goal input placeholder' },
                        { key: 'defaultGoalNote', label: 'Default booking goal note' },
                        { key: 'bookButtonLabel', label: 'Book button label' },
                        { key: 'bookingBusyLabel', label: 'Booking busy label' },
                        { key: 'fullLabel', label: 'Full label' },
                        { key: 'bookSuccessNotice', label: 'Book success notice', full: true },
                        { key: 'cancelSuccessNotice', label: 'Cancel success notice' },
                        { key: 'bookingsItemLabel', label: 'Bookings pagination label' },
                        { key: 'slotsItemLabel', label: 'Slots pagination label' },
                      ],
                    },
                  ]}
                />
              </Tabs.Content>

              {/* Practice Lab Page CMS Tab */}
              <Tabs.Content value="practice-page">
                <ListingPageConfigEditor
                  pageKey="practice"
                  heading="Practice Lab Page (/practice)"
                  description="Strict PostgreSQL CMS copy, drill-type filters, and analysis form labels (page:practice)."
                  publicPath="/practice"
                  onNotice={setNotice}
                  onError={setErrorMsg}
                  fieldGroups={[
                    {
                      title: 'Header & Filter',
                      cols: 2,
                      fields: [
                        { key: 'title', label: 'Page heading' },
                        { key: 'filterAriaLabel', label: 'Filter ARIA label' },
                        { key: 'subtitle', label: 'Subtitle', type: 'textarea', full: true },
                        { key: 'typeOptions', label: 'Drill type dropdown options', type: 'options' },
                      ],
                    },
                    {
                      title: 'Form Labels & Placeholders',
                      cols: 3,
                      fields: [
                        { key: 'emptyText', label: 'Empty state text', full: true },
                        { key: 'historicalBadgeSuffix', label: 'Historical badge suffix' },
                        { key: 'signInLabel', label: 'Sign in link label' },
                        { key: 'itemLabel', label: 'Pagination label' },
                        { key: 'signInPrompt', label: 'Sign in prompt', full: true },
                        { key: 'supportLabel', label: 'Support label' },
                        { key: 'supportPlaceholder', label: 'Support placeholder' },
                        { key: 'resistanceLabel', label: 'Resistance label' },
                        { key: 'resistancePlaceholder', label: 'Resistance placeholder' },
                        { key: 'directionLabel', label: 'Direction label' },
                        { key: 'quantityLabel', label: 'Quantity label' },
                        { key: 'entryLabel', label: 'Entry label' },
                        { key: 'entryPlaceholder', label: 'Entry placeholder' },
                        { key: 'stopLabel', label: 'Stop-loss label' },
                        { key: 'stopPlaceholder', label: 'Stop-loss placeholder' },
                        { key: 'targetLabel', label: 'Target label' },
                        { key: 'targetPlaceholder', label: 'Target placeholder' },
                        { key: 'reasoningLabel', label: 'Reasoning label' },
                        { key: 'reasoningPlaceholder', label: 'Reasoning placeholder', full: true },
                        { key: 'submitLabel', label: 'Submit button label' },
                        { key: 'submittingLabel', label: 'Submitting label' },
                        { key: 'pastAttemptsHeading', label: 'Past attempts heading' },
                        { key: 'lastScorePrefix', label: 'Last score prefix' },
                      ],
                    },
                  ]}
                />
              </Tabs.Content>

              {/* Practice Drills CRUD Manager Tab */}
              <Tabs.Content value="practice-drills">
                <PracticeDrillsManager
                  courses={courses}
                  onNotice={setNotice}
                  onError={setErrorMsg}
                />
              </Tabs.Content>

              {/* Programme Detail Page CMS Tab */}
              <Tabs.Content value="programme-detail-page">
                <ListingPageConfigEditor
                  pageKey="programme-detail"
                  heading="Programme Detail Page (/programmes/[slug])"
                  description="Strict PostgreSQL CMS labels, jump tabs, rubric headings, modals, reviews, and compliance defaults (page:programme-detail)."
                  publicPath="/programmes/nse-bse-market-basics-free"
                  onNotice={setNotice}
                  onError={setErrorMsg}
                  fieldGroups={[
                    {
                      title: 'Banner, Badges & Compliance Defaults',
                      cols: 3,
                      fields: [
                        { key: 'programmesBreadcrumbLabel', label: 'Breadcrumb label' },
                        { key: 'officialBadge', label: 'Official badge' },
                        { key: 'enrolledBadge', label: 'Enrolled badge' },
                        { key: 'freeStarterBadge', label: 'Free starter badge' },
                        { key: 'freePriceLabel', label: 'Free price text' },
                        { key: 'newRatingLabel', label: 'Unrated label' },
                        { key: 'educatorPrefix', label: 'Educator prefix' },
                        { key: 'verifiedTag', label: 'Verified tag' },
                        { key: 'unverifiedTag', label: 'Unverified tag' },
                        { key: 'verifiedMentorLabel', label: 'Mobile mentor verified text' },
                        { key: 'previewBadgeLabel', label: 'Preview badge label' },
                        { key: 'defaultChartCompliance', label: 'Default chart compliance', full: true },
                        { key: 'defaultPrerequisitesText', label: 'Default prerequisites', full: true },
                        { key: 'defaultEligibilityText', label: 'Default eligibility', full: true },
                        { key: 'defaultCertificateText', label: 'Default certificate note', full: true },
                      ],
                    },
                    {
                      title: 'Jump Tabs & Section Headings',
                      cols: 3,
                      fields: [
                        { key: 'jumpTabOverview', label: 'Tab: Overview' },
                        { key: 'jumpTabSyllabus', label: 'Tab: Syllabus' },
                        { key: 'jumpTabRubric', label: 'Tab: Rubric' },
                        { key: 'jumpTabMentor', label: 'Tab: Mentor' },
                        { key: 'jumpTabReviews', label: 'Tab: Reviews' },
                        { key: 'highlightsAriaLabel', label: 'Highlights ARIA label' },
                        { key: 'certificateTileTitle', label: 'Certificate tile title' },
                        { key: 'certificateTileSub', label: 'Certificate tile subtitle' },
                        { key: 'chartsTileSub', label: 'Charts tile subtitle' },
                        { key: 'objectivesHeading', label: 'Objectives heading' },
                        { key: 'outcomesHeading', label: 'Outcomes heading' },
                        { key: 'topicsHeading', label: 'Related topics heading' },
                        { key: 'curriculumHeading', label: 'Curriculum heading' },
                        { key: 'prerequisitesHeading', label: 'Prerequisites heading' },
                        { key: 'descriptionHeading', label: 'Description heading' },
                        { key: 'educatorHeading', label: 'Educator profile heading' },
                        { key: 'viewEducatorProfileLabel', label: 'View educator CTA' },
                        { key: 'recommendedPrereqsLabel', label: 'Recommended prereqs label' },
                      ],
                    },
                    {
                      title: 'Accordion, Rubric & Enrolment Desk',
                      cols: 3,
                      fields: [
                        { key: 'expandAllLabel', label: 'Expand all' },
                        { key: 'collapseAllLabel', label: 'Collapse all' },
                        { key: 'freePreviewLabel', label: 'Free preview badge' },
                        { key: 'playLessonLabel', label: 'Play lesson label' },
                        { key: 'lockedLabel', label: 'Locked badge' },
                        { key: 'checkingLabel', label: 'Checking label' },
                        { key: 'rubricHeadingFiveByTwenty', label: 'Rubric heading (5×20)' },
                        { key: 'rubricHeadingCustom', label: 'Rubric heading (custom)' },
                        { key: 'rubricTabFiveByTwenty', label: 'Rubric tab (5×20)' },
                        { key: 'rubricTabCustom', label: 'Rubric tab (custom)' },
                        { key: 'rubricIntroPrefix', label: 'Rubric intro prefix', full: true },
                        { key: 'enrolmentTabLabel', label: 'Enrolment tab label' },
                        { key: 'watchPreviewCta', label: 'Watch preview CTA' },
                        { key: 'inspectSyllabusCta', label: 'Inspect syllabus CTA' },
                        { key: 'alreadyEnrolledNotice', label: 'Already enrolled notice', full: true },
                        { key: 'openPlayerCta', label: 'Open player CTA' },
                        { key: 'openPlayerShortCta', label: 'Mobile open player' },
                        { key: 'enrolFreeCta', label: 'Enrol free CTA' },
                        { key: 'enrolFreeShortCta', label: 'Mobile enrol free' },
                        { key: 'enrollingBusyLabel', label: 'Enrolling busy text' },
                        { key: 'addToBagCta', label: 'Add to bag CTA' },
                        { key: 'viewInBagCta', label: 'View in bag CTA' },
                        { key: 'goToBagShortCta', label: 'Mobile go to bag' },
                        { key: 'proceedEnrolCta', label: 'Proceed to enrol CTA' },
                        { key: 'includedHeading', label: 'Included list heading' },
                      ],
                    },
                    {
                      title: 'Reviews, Modals & Sticky Mobile Bar',
                      cols: 3,
                      fields: [
                        { key: 'reviewFormHeading', label: 'Review form heading', full: true },
                        { key: 'reviewRatingLabel', label: 'Rating label' },
                        { key: 'reviewCommentLabel', label: 'Comment label' },
                        { key: 'reviewCommentPlaceholder', label: 'Comment placeholder' },
                        { key: 'reviewRatingOptions', label: 'Review rating options', type: 'options' },
                        { key: 'publishReviewCta', label: 'Publish review CTA' },
                        { key: 'publishingReviewLabel', label: 'Publishing busy label' },
                        { key: 'reviewPublishedNotice', label: 'Published notice' },
                        { key: 'emptyReviewsText', label: 'Empty reviews text', full: true },
                        { key: 'lockedModalHeading', label: 'Locked modal heading' },
                        { key: 'lockedBuyNowCta', label: 'Locked buy now CTA' },
                        { key: 'lockedGoToBagCta', label: 'Locked go to bag CTA' },
                        { key: 'lockedEnrolFreeCta', label: 'Locked enrol free CTA' },
                        { key: 'cancelLabel', label: 'Cancel label' },
                        { key: 'closePreviewLabel', label: 'Close preview label' },
                        { key: 'stickyEnrolledNote', label: 'Sticky note: enrolled' },
                        { key: 'stickyFreeNote', label: 'Sticky note: free' },
                        { key: 'stickyInBagNote', label: 'Sticky note: in bag' },
                        { key: 'stickyPaidNote', label: 'Sticky note: paid' },
                        { key: 'notFoundText', label: 'Not found message' },
                        { key: 'backToProgrammesLabel', label: 'Back button label' },
                      ],
                    },
                  ]}
                />
              </Tabs.Content>

              {/* Educator Profile Page CMS Tab */}
              <Tabs.Content value="educator-detail-page">
                <ListingPageConfigEditor
                  pageKey="educator-detail"
                  heading="Educator Profile Page (/educators/[id])"
                  description="Strict PostgreSQL CMS labels, verification disclosures, and SEBI compliance text (page:educator-detail)."
                  publicPath="/educators"
                  onNotice={setNotice}
                  onError={setErrorMsg}
                  fieldGroups={[
                    {
                      title: 'Header, Badges & Metrics',
                      cols: 3,
                      fields: [
                        { key: 'homeBreadcrumbLabel', label: 'Home breadcrumb' },
                        { key: 'mentorsBreadcrumbLabel', label: 'Mentors breadcrumb' },
                        { key: 'verifiedFacultyBadge', label: 'Verified badge' },
                        { key: 'sebiRegisteredBadge', label: 'SEBI badge' },
                        { key: 'educatorOnlyBadge', label: 'Educator-only badge' },
                        { key: 'metricRatingLabel', label: 'Rating label' },
                        { key: 'metricExperienceLabel', label: 'Experience label' },
                        { key: 'metricLanguagesLabel', label: 'Languages label' },
                        { key: 'metricCoursesLabel', label: 'Courses label' },
                        { key: 'yearsSuffix', label: 'Years suffix' },
                        { key: 'newRatingLabel', label: 'Unrated label' },
                        { key: 'unavailableHeading', label: 'Unavailable heading' },
                        { key: 'unavailableFallbackText', label: 'Unavailable text', full: true },
                        { key: 'browseMentorsCta', label: 'Browse mentors CTA' },
                        { key: 'returnHomeCta', label: 'Return home CTA' },
                      ],
                    },
                    {
                      title: 'Profile Sections & Authored Courses',
                      cols: 3,
                      fields: [
                        { key: 'bioHeading', label: 'Bio heading' },
                        { key: 'teachingBackgroundLabel', label: 'Teaching background label' },
                        { key: 'methodLabel', label: 'Method quote label' },
                        { key: 'credentialsHeading', label: 'Credentials heading' },
                        { key: 'focusAreasLabel', label: 'Focus areas label' },
                        { key: 'certificationsLabel', label: 'Certifications label' },
                        { key: 'externalWebsiteLabel', label: 'External website label' },
                        { key: 'publishedHeadingPrefix', label: 'Published courses prefix' },
                        { key: 'allProgrammesLabel', label: 'All programmes CTA' },
                        { key: 'noPublishedCoursesText', label: 'No courses text', full: true },
                        { key: 'enrolledBadge', label: 'Enrolled badge' },
                        { key: 'alreadyEnrolledNote', label: 'Already enrolled note' },
                        { key: 'freePriceLabel', label: 'Free price text' },
                        { key: 'inspectSyllabusLabel', label: 'Inspect syllabus CTA' },
                        { key: 'openPlayerLabel', label: 'Open player CTA' },
                        { key: 'addToBagLabel', label: 'Add to bag CTA' },
                        { key: 'inBagLabel', label: 'In bag CTA' },
                      ],
                    },
                    {
                      title: 'Verification & SEBI Disclosure Sidebar',
                      cols: 2,
                      fields: [
                        { key: 'verificationHeading', label: 'Sidebar heading' },
                        { key: 'basedInPrefix', label: 'Based in prefix' },
                        { key: 'countrySuffix', label: 'Country suffix' },
                        { key: 'verifiedOnPrefix', label: 'Verified on prefix' },
                        { key: 'verifiedOnSuffix', label: 'Verified on suffix' },
                        { key: 'sebiDisclosurePrefix', label: 'SEBI disclosure prefix' },
                        { key: 'nonSebiDisclosureText', label: 'Non-SEBI disclosure text', full: true },
                        { key: 'complianceBodyText', label: 'Compliance notice text', type: 'textarea', full: true },
                        { key: 'complianceLinkLabel', label: 'Compliance link text' },
                        { key: 'complianceLinkUrl', label: 'Compliance link URL' },
                        { key: 'exploreAllProgrammesLabel', label: 'Explore programmes CTA' },
                      ],
                    },
                  ]}
                />
              </Tabs.Content>

              {/* Certificate Page CMS Tab */}
              <Tabs.Content value="certificate-detail-page">
                <ListingPageConfigEditor
                  pageKey="certificate-detail"
                  heading="Certificate Verification Page (/certificates/[code])"
                  description="Strict PostgreSQL CMS labels and body copy for verified certificate records (page:certificate-detail)."
                  publicPath="/my-learning"
                  onNotice={setNotice}
                  onError={setErrorMsg}
                  fieldGroups={[
                    {
                      title: 'Certificate Layout & Labels',
                      cols: 3,
                      fields: [
                        { key: 'verifiedRecordBadge', label: 'Verified badge' },
                        { key: 'idPrefix', label: 'ID prefix' },
                        { key: 'typeSuffix', label: 'Type suffix' },
                        { key: 'bodyPrefix', label: 'Body prefix', full: true },
                        { key: 'bodyGuidedBy', label: 'Guided by text' },
                        { key: 'issuedOnLabel', label: 'Issued on label' },
                        { key: 'certificateIdLabel', label: 'Certificate ID label' },
                        { key: 'leadEducatorLabel', label: 'Lead educator label' },
                        { key: 'viewSyllabusCta', label: 'View syllabus CTA' },
                        { key: 'backToDeskCta', label: 'Back to desk CTA' },
                        { key: 'notFoundHeading', label: 'Not found heading' },
                        { key: 'notFoundFallbackText', label: 'Not found text', full: true },
                        { key: 'exploreCtaLabel', label: 'Explore CTA' },
                      ],
                    },
                  ]}
                />
              </Tabs.Content>
            </Tabs.Root>
          </div>
        )}
    </div>
  );
}

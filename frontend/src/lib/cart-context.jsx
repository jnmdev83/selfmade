'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { apiRequest } from './api-client';
import { useAuth } from './auth-context';

const CART_STORAGE_KEY = 'pd_cart_v1';
const SAVED_STORAGE_KEY = 'pd_saved_v1';

const CartContext = createContext({
  items: [],
  saved: [],
  enrolledCourseIds: [],
  enrolledCourseSlugs: [],
  addItem: () => false,
  removeItem: () => {},
  saveForLater: () => {},
  moveToCart: () => false,
  removeSaved: () => {},
  clearCart: () => {},
  isInCart: () => false,
  isEnrolledCourse: () => false,
  getCourseProgress: () => null,
  refreshEnrolments: async () => {},
});

function readStorage(key) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Persists selected programmes in localStorage while blocking or pruning courses
 * the authenticated learner has already enrolled in.
 */
export function CartProvider({ children }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [saved, setSaved] = useState([]);
  const [enrolledCourseIds, setEnrolledCourseIds] = useState([]);
  const [enrolledCourseSlugs, setEnrolledCourseSlugs] = useState([]);
  const [enrolledProgressMap, setEnrolledProgressMap] = useState({});

  useEffect(() => {
    setItems(readStorage(CART_STORAGE_KEY));
    setSaved(readStorage(SAVED_STORAGE_KEY));
  }, []);

  const persistItems = useCallback((next) => {
    setItems(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(next));
    }
  }, []);

  const persistSaved = useCallback((next) => {
    setSaved(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(next));
    }
  }, []);

  const refreshEnrolments = useCallback(
    async ({ fresh = false } = {}) => {
      if (!user) {
        setEnrolledCourseIds([]);
        setEnrolledCourseSlugs([]);
        setEnrolledProgressMap({});
        return;
      }
      try {
        const res = await apiRequest('/learning/courses', fresh ? { fresh: true } : undefined);
        const list = res?.courses || [];
        const ids = [];
        const slugs = [];
        const progMap = {};
        for (const enr of list) {
          if (enr?.course?.id) {
            ids.push(enr.course.id);
            if (enr.progress) progMap[enr.course.id] = enr.progress;
          }
          if (enr?.course?.slug) {
            slugs.push(enr.course.slug);
            if (enr.progress) progMap[enr.course.slug] = enr.progress;
          }
        }
        setEnrolledCourseIds(ids);
        setEnrolledCourseSlugs(slugs);
        setEnrolledProgressMap(progMap);
      } catch {
        // Ignore transient fetch errors without wiping local state
      }
    },
    [user]
  );

  useEffect(() => {
    if (!user) {
      setEnrolledCourseIds([]);
      setEnrolledCourseSlugs([]);
      setEnrolledProgressMap({});
      return;
    }
    refreshEnrolments();
  }, [user, refreshEnrolments]);

  const idSet = useMemo(() => new Set(enrolledCourseIds), [enrolledCourseIds]);
  const slugSet = useMemo(() => new Set(enrolledCourseSlugs), [enrolledCourseSlugs]);

  const isEnrolledCourse = useCallback(
    (courseOrKey) => {
      if (!courseOrKey) return false;
      if (typeof courseOrKey === 'string') {
        return idSet.has(courseOrKey) || slugSet.has(courseOrKey);
      }
      return Boolean(
        (courseOrKey.id && idSet.has(courseOrKey.id)) ||
          (courseOrKey.slug && slugSet.has(courseOrKey.slug))
      );
    },
    [idSet, slugSet]
  );

  const getCourseProgress = useCallback(
    (courseOrKey) => {
      if (!courseOrKey) return null;
      if (typeof courseOrKey === 'string') {
        return enrolledProgressMap[courseOrKey] || null;
      }
      return (
        (courseOrKey.id && enrolledProgressMap[courseOrKey.id]) ||
        (courseOrKey.slug && enrolledProgressMap[courseOrKey.slug]) ||
        null
      );
    },
    [enrolledProgressMap]
  );

  // Automatically remove already-enrolled items from bag & saved list
  useEffect(() => {
    if (idSet.size === 0 && slugSet.size === 0) return;
    setItems((prev) => {
      const filtered = prev.filter((c) => !isEnrolledCourse(c));
      if (filtered.length !== prev.length && typeof window !== 'undefined') {
        window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(filtered));
      }
      return filtered.length !== prev.length ? filtered : prev;
    });
    setSaved((prev) => {
      const filtered = prev.filter((c) => !isEnrolledCourse(c));
      if (filtered.length !== prev.length && typeof window !== 'undefined') {
        window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(filtered));
      }
      return filtered.length !== prev.length ? filtered : prev;
    });
  }, [idSet, slugSet, isEnrolledCourse]);

  const addItem = useCallback(
    (course) => {
      if (!course?.slug) return false;
      if (isEnrolledCourse(course)) {
        return false;
      }
      const exists = items.some((c) => c.slug === course.slug);
      if (!exists) {
        const entry = {
          id: course.id,
          slug: course.slug,
          title: course.title,
          priceInr: course.priceInr || 0,
          level: course.level || 'BEGINNER',
          style: course.style || 'SWING',
          format: course.format || 'RECORDED',
          estimatedHours: course.estimatedHours || 0,
          ratingAvg: course.ratingAvg || 0,
          ratingCount: course.ratingCount || 0,
          isOfficial: Boolean(course.isOfficial),
          educatorName: course.educator?.fullName || 'Practice Desk Faculty',
          lessonCount:
            course.syllabusShape?.lessonCount ||
            (course.modules || []).reduce((acc, m) => acc + (m.lessons?.length || 0), 0),
        };
        persistItems([...items, entry]);
      }
      if (saved.some((s) => s.slug === course.slug)) {
        persistSaved(saved.filter((s) => s.slug !== course.slug));
      }
      return true;
    },
    [items, saved, persistItems, persistSaved, isEnrolledCourse]
  );

  const removeItem = useCallback(
    (slug) => {
      persistItems(items.filter((c) => c.slug !== slug));
    },
    [items, persistItems]
  );

  const saveForLater = useCallback(
    (slug) => {
      const target = items.find((c) => c.slug === slug);
      if (!target) return;
      persistItems(items.filter((c) => c.slug !== slug));
      if (!saved.some((s) => s.slug === slug) && !isEnrolledCourse(target)) {
        persistSaved([...saved, target]);
      }
    },
    [items, saved, persistItems, persistSaved, isEnrolledCourse]
  );

  const moveToCart = useCallback(
    (slug) => {
      const target = saved.find((s) => s.slug === slug);
      if (!target) return false;
      persistSaved(saved.filter((s) => s.slug !== slug));
      if (isEnrolledCourse(target)) return false;
      if (!items.some((c) => c.slug === slug)) {
        persistItems([...items, target]);
      }
      return true;
    },
    [items, saved, persistItems, persistSaved, isEnrolledCourse]
  );

  const removeSaved = useCallback(
    (slug) => {
      persistSaved(saved.filter((s) => s.slug !== slug));
    },
    [saved, persistSaved]
  );

  const clearCart = useCallback(() => {
    persistItems([]);
  }, [persistItems]);

  const isInCart = useCallback(
    (slug) => items.some((c) => c.slug === slug),
    [items]
  );

  const value = useMemo(
    () => ({
      items,
      saved,
      enrolledCourseIds,
      enrolledCourseSlugs,
      addItem,
      removeItem,
      saveForLater,
      moveToCart,
      removeSaved,
      clearCart,
      isInCart,
      isEnrolledCourse,
      getCourseProgress,
      refreshEnrolments,
    }),
    [
      items,
      saved,
      enrolledCourseIds,
      enrolledCourseSlugs,
      addItem,
      removeItem,
      saveForLater,
      moveToCart,
      removeSaved,
      clearCart,
      isInCart,
      isEnrolledCourse,
      getCourseProgress,
      refreshEnrolments,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  return useContext(CartContext);
}

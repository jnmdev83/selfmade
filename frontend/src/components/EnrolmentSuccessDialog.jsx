'use client';

import Link from 'next/link';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, CheckCircle, X } from '@phosphor-icons/react';
import ui from '../styles/ui.module.css';
import s from './EnrolmentSuccessDialog.module.css';

export default function EnrolmentSuccessDialog({
  open,
  onOpenChange,
  courses = [],
  targetLessonId = '',
}) {
  const safeCourses = Array.isArray(courses) ? courses.filter((c) => c?.slug) : [];
  const firstCourse = safeCourses[0] || null;
  const isMultiple = safeCourses.length > 1;

  const primaryHref = firstCourse
    ? targetLessonId && !isMultiple
      ? `/learn/${firstCourse.slug}?lesson=${encodeURIComponent(targetLessonId)}`
      : `/learn/${firstCourse.slug}`
    : '/my-learning';

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={ui.dialogOverlay} />
        <Dialog.Content className={`${ui.dialogContent} ${s.dialog}`}>
          <Dialog.Close asChild>
            <button type="button" className={s.closeBtn} aria-label="Close">
              <X size={18} aria-hidden="true" />
            </button>
          </Dialog.Close>

          <div className={s.iconWrap} aria-hidden="true">
            <CheckCircle size={34} weight="fill" />
          </div>

          <Dialog.Title asChild>
            <h2 className={s.title}>
              {isMultiple
                ? `Enrolled in ${safeCourses.length} programmes!`
                : 'Enrolment successful!'}
            </h2>
          </Dialog.Title>

          <Dialog.Description asChild>
            <p className={s.subtitle}>
              {isMultiple
                ? 'Your study access is active for all selected programmes. Start learning anytime.'
                : 'Your study access is active right away. Watch lessons, take notes, and practise at your own pace.'}
            </p>
          </Dialog.Description>

          {safeCourses.length > 0 && (
            <ul className={s.courseList}>
              {safeCourses.map((course) => (
                <li key={course.id || course.slug} className={s.courseItem}>
                  <div className={s.courseMeta}>
                    <span className={s.courseTitle}>{course.title}</span>
                    {course.educatorName ? (
                      <span className={s.courseEducator}>by {course.educatorName}</span>
                    ) : null}
                  </div>
                  {isMultiple && (
                    <Link
                      href={`/learn/${course.slug}`}
                      onClick={() => onOpenChange(false)}
                      className={s.courseOpenLink}
                    >
                      Open →
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className={s.actions}>
            <Link
              href={primaryHref}
              onClick={() => onOpenChange(false)}
              className={`${ui.btn} ${ui.btnPrimary} ${s.primaryBtn}`}
            >
              <span>Start learning</span>
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link
              href="/my-learning"
              onClick={() => onOpenChange(false)}
              className={`${ui.btn} ${ui.btnSecondary} ${s.secondaryBtn}`}
            >
              Go to My Learning
            </Link>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

'use client';

import { useState } from 'react';
import { Eye, EyeSlash } from '@phosphor-icons/react';
import styles from './PasswordInput.module.css';

/**
 * Accessible password input with an eye icon toggle to show or hide the password.
 */
export default function PasswordInput({
  id,
  name,
  value,
  onChange,
  required = false,
  autoComplete,
  placeholder,
  disabled = false,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.wrap}>
      <input
        id={id}
        name={name || id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        required={required}
        autoComplete={autoComplete}
        placeholder={placeholder}
        disabled={disabled}
        className={styles.input}
      />
      <button
        type="button"
        className={styles.toggleBtn}
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        title={visible ? 'Hide password' : 'Show password'}
        disabled={disabled}
      >
        {visible ? (
          <EyeSlash size={18} aria-hidden="true" />
        ) : (
          <Eye size={18} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

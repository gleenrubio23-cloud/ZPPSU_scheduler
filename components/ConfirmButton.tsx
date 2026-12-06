'use client';
import type { ReactNode } from 'react';

/** A submit button that asks "Are you sure?" first. */
export default function ConfirmButton({
  message, className, title, children,
}: { message: string; className?: string; title?: string; children: ReactNode }) {
  return (
    <button
      className={className}
      title={title}
      aria-label={title}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}

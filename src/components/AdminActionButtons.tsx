"use client";

import React from "react";

interface AdminActionButtonsProps {
  onManageQuestions?: () => void;
  onClone?: () => void;
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  isDeleting?: boolean;
  itemLabel?: string;
}

export default function AdminActionButtons({
  onManageQuestions,
  onClone,
  onView,
  onEdit,
  onDelete,
  isDeleting = false,
  itemLabel = "item",
}: AdminActionButtonsProps) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      {onManageQuestions && (
        <button
          type="button"
          onClick={onManageQuestions}
          title={`Manage Questions (${itemLabel})`}
          aria-label={`Manage Questions (${itemLabel})`}
          className="w-7 h-7 rounded-md bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center transition cursor-pointer"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"
            />
          </svg>
        </button>
      )}

      {onClone && (
        <button
          type="button"
          onClick={onClone}
          title={`Clone ${itemLabel}`}
          aria-label={`Clone ${itemLabel}`}
          className="w-7 h-7 rounded-md border border-slate-200 bg-white text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50 flex items-center justify-center transition cursor-pointer"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
            />
          </svg>
        </button>
      )}

      {onView && (
        <button
          type="button"
          onClick={onView}
          title={`View ${itemLabel} Details`}
          aria-label={`View ${itemLabel} Details`}
          className="w-7 h-7 rounded-md border border-slate-200 bg-white text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50 flex items-center justify-center transition cursor-pointer"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
            />
          </svg>
        </button>
      )}

      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          title={`Edit ${itemLabel}`}
          aria-label={`Edit ${itemLabel}`}
          className="w-7 h-7 rounded-md border border-slate-200 bg-white text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50 flex items-center justify-center transition cursor-pointer"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
            />
          </svg>
        </button>
      )}

      {onDelete && (
        <button
          type="button"
          disabled={isDeleting}
          onClick={onDelete}
          title={`Delete ${itemLabel}`}
          aria-label={`Delete ${itemLabel}`}
          className="w-7 h-7 rounded-md border border-red-100 bg-red-50/60 text-red-600 hover:text-white hover:bg-red-600 hover:border-red-600 flex items-center justify-center transition cursor-pointer disabled:opacity-50"
        >
          {isDeleting ? (
            <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
              />
            </svg>
          ) : (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
              />
            </svg>
          )}
        </button>
      )}
    </div>
  );
}

'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Loader2, Search, Check, X } from 'lucide-react';
import type { WilayahOption } from '@/app/api/wilayah/route';

interface RegionComboboxProps {
  id: string;
  label: string;
  value: string;
  options: WilayahOption[];
  placeholder: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  loading?: boolean;
  required?: boolean;
  allowCustom?: boolean;
  helperText?: string;
  onSelect: (option: WilayahOption | null, customValue?: string) => void;
}

export function RegionCombobox({
  id,
  label,
  value,
  options,
  placeholder,
  searchPlaceholder = 'Ketik nama wilayah...',
  disabled = false,
  loading = false,
  required = false,
  allowCustom = true,
  helperText,
  onSelect,
}: RegionComboboxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.name.toLowerCase().includes(q));
  }, [options, query]);

  const exactMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return options.some((opt) => opt.name.toLowerCase() === q);
  }, [options, query]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 20);
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const commitOption = (opt: WilayahOption) => {
    onSelect(opt);
    setQuery('');
    setOpen(false);
  };

  const commitCustom = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSelect(null, trimmed);
    setQuery('');
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="block text-xs font-bold text-[#5C4E4B] mb-1">
        {label}
        {required ? ' *' : ''}
      </label>

      <div className="relative flex items-center">
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => {
            if (disabled) return;
            setOpen((prev) => !prev);
          }}
          className={`flex w-full min-h-[42px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-sm transition ${
            disabled
              ? 'border-[#E8E0D5] bg-[#F5F1EB] text-[#8A7D7A] cursor-not-allowed'
              : open
                ? 'border-[#790F13] bg-white text-[#261B19] ring-2 ring-[#790F13]/15'
                : 'border-[#D8CEBF] bg-[#FCFAF5] text-[#261B19] hover:border-[#B9AA98]'
          }`}
        >
          <span className={`truncate ${value ? 'font-medium text-[#261B19]' : 'text-[#8A7D7A]'}`}>
            {loading ? 'Memuat daftar...' : value || placeholder}
          </span>
          <span className="flex items-center gap-1 shrink-0 text-[#6A5D5A]">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#790F13]" />
            ) : (
              <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180 text-[#790F13]' : ''}`} />
            )}
          </span>
        </button>

        {value && !disabled && !required && (
          <button
            type="button"
            aria-label={`Hapus pilihan ${label}`}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(null, '');
              setQuery('');
            }}
            className="absolute right-8 inline-flex h-6 w-6 items-center justify-center rounded-md text-[#8A7D7A] hover:bg-[#EFE9DF] hover:text-[#261B19]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {helperText && <p className="mt-1 text-[11px] text-[#7B6E6B]">{helperText}</p>}

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-[#D8CEBF] bg-white shadow-xl">
          <div className="flex items-center gap-2 border-b border-[#EFE9DF] bg-[#FCFAF5] px-3 py-2">
            <Search className="h-4 w-4 shrink-0 text-[#7B6E6B]" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setHighlightIdx((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHighlightIdx((i) => Math.max(0, i - 1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (filtered[highlightIdx]) {
                    commitOption(filtered[highlightIdx]);
                  } else if (allowCustom && query.trim()) {
                    commitCustom(query);
                  }
                }
              }}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-sm text-[#261B19] placeholder:text-[#9A8D8A] focus:outline-none"
            />
          </div>

          <ul role="listbox" aria-label={label} className="max-h-56 overflow-y-auto py-1 text-sm">
            {filtered.length > 0 ? (
              filtered.map((opt, idx) => {
                const selected = opt.name.toLowerCase() === value.trim().toLowerCase();
                const highlighted = idx === highlightIdx;
                return (
                  <li key={opt.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onClick={() => commitOption(opt)}
                      className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition ${
                        selected
                          ? 'bg-[#FDF2F2] font-bold text-[#790F13]'
                          : highlighted
                            ? 'bg-[#F6F2EA] text-[#261B19]'
                            : 'text-[#302A28] hover:bg-[#F6F2EA]'
                      }`}
                    >
                      <span className="truncate">{opt.name}</span>
                      {selected && <Check className="h-4 w-4 shrink-0 text-[#790F13]" />}
                    </button>
                  </li>
                );
              })
            ) : (
              <li className="px-3.5 py-3 text-xs text-[#6A5D5A]">
                Wilayah tidak ditemukan di daftar Kemendagri.
              </li>
            )}

            {allowCustom && query.trim() && !exactMatch && (
              <li className="border-t border-[#EFE9DF] mt-1 pt-1">
                <button
                  type="button"
                  onClick={() => commitCustom(query)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-bold text-[#790F13] hover:bg-[#FDF2F2]"
                >
                  <span>Gunakan &ldquo;{query.trim()}&rdquo; (input manual)</span>
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

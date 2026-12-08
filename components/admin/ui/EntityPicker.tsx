'use client';

import { useEffect, useState } from 'react';
import { Button, Callout, Dialog, IconButton, Spinner } from '@vapor-ui/core';
import {
  ChevronLeftOutlineIcon,
  ChevronRightOutlineIcon,
  CloseOutlineIcon,
  CorrectOutlineIcon,
  ImageOutlineIcon,
} from '@vapor-ui/icons';
import { api } from '@/lib/admin-api';
import type { Brand, Item, Material, Project } from '@/lib/admin-types';
import SearchInput from './SearchInput';
import ImagePlaceholder from './ImagePlaceholder';

export interface EntityPickerProps {
  kind: 'item' | 'project' | 'brand' | 'material';
  value: string[];
  onChange: (ids: string[]) => void;
}

interface Option {
  id: string;
  label: string;
  thumb?: string;
}

function itemToOption(item: Item): Option {
  const main = item.images?.find((img) => img.isMain) ?? item.images?.[0];
  return { id: item.id, label: item.name, thumb: main?.url };
}

function projectToOption(project: Project): Option {
  const main = project.images?.find((img) => img.isMain) ?? project.images?.[0];
  return { id: project.id, label: project.name, thumb: main?.url };
}

function brandToOption(brand: Brand): Option {
  return { id: brand.id, label: brand.name || brand.nameKo, thumb: brand.logoImageUrl };
}

function materialToOption(material: Material): Option {
  const label =
    material.code && material.code.toLowerCase() !== material.name.toLowerCase()
      ? `${material.code} · ${material.name}`
      : material.name;
  return { id: material.id, label, thumb: material.imageUrl };
}

function mapRowsToOptions(kind: EntityPickerProps['kind'], rows: unknown[]): Option[] {
  if (kind === 'item') return (rows as Item[]).map(itemToOption);
  if (kind === 'project') return (rows as Project[]).map(projectToOption);
  if (kind === 'brand') return (rows as Brand[]).map(brandToOption);
  return (rows as Material[]).map(materialToOption);
}

const ENDPOINTS: Record<EntityPickerProps['kind'], string> = {
  item: '/items',
  project: '/projects',
  brand: '/brands',
  material: '/materials',
};

const TRIGGER_LABELS: Record<EntityPickerProps['kind'], string> = {
  item: '아이템 선택',
  project: '프로젝트 선택',
  brand: '브랜드 선택',
  material: '마감재 선택',
};

export default function EntityPicker({
  kind,
  value,
  onChange,
}: EntityPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState<Option[]>([]);
  const [known, setKnown] = useState<Record<string, Option>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Resolve labels/thumbs for any selected IDs not yet cached in `known`
  // (fixes UUIDs showing up when total entities exceed the dialog page limit).
  const missingKey = value.filter((id) => !known[id]).join(',');
  useEffect(() => {
    if (!missingKey) return;
    let active = true;
    const ids = missingKey.split(',');
    const endpoint = ENDPOINTS[kind];
    api
      .get<{ items: unknown[]; total: number }>(endpoint, {
        ids: missingKey,
        limit: Math.max(ids.length, 50),
      })
      .then((res) => {
        if (!active || !res.success || !res.data) return;
        const mapped = mapRowsToOptions(kind, res.data.items);
        setKnown((prev) => {
          const next = { ...prev };
          mapped.forEach((opt) => {
            next[opt.id] = opt;
          });
          return next;
        });
      })
      .catch(() => {
        // best-effort label hydration
      });
    return () => {
      active = false;
    };
  }, [kind, missingKey]);

  // Load picker dialog choices only when open (or searching inside the dialog).
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError(null);
    const params: Record<string, string | number> = {
      limit: 500,
      ...(search.trim() ? { search: search.trim() } : {}),
    };
    const endpoint = ENDPOINTS[kind];
    api
      .get<{ items: unknown[]; total: number }>(endpoint, params)
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          const mapped = mapRowsToOptions(kind, res.data.items);
          setOptions(mapped);
          setKnown((prev) => {
            const next = { ...prev };
            mapped.forEach((opt) => {
              next[opt.id] = opt;
            });
            return next;
          });
        } else {
          setError(res.error ?? '목록을 불러오지 못했습니다.');
        }
      })
      .catch(() => {
        if (active) setError('목록을 불러오지 못했습니다.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kind, search, open]);

  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  };

  const remove = (id: string) => {
    onChange(value.filter((v) => v !== id));
  };

  // Selection order is the public display order (home curation), so chips can be reordered.
  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const selected: Option[] = value.map((id) => known[id] ?? { id, label: id });
  const triggerLabel = TRIGGER_LABELS[kind];

  return (
    <div className="space-y-3">
      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {selected.map((opt, index) => (
            <div
              key={opt.id}
              className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1"
            >
              {selected.length > 1 ? (
                <IconButton
                  type="button"
                  size="sm"
                  variant="ghost"
                  colorPalette="secondary"
                  aria-label="앞으로 이동"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ChevronLeftOutlineIcon size={14} />
                </IconButton>
              ) : null}
              {opt.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={opt.thumb} alt="" className="h-8 w-8 rounded object-cover" />
              ) : null}
              <span className="max-w-[140px] truncate text-sm text-gray-700">{opt.label}</span>
              {selected.length > 1 ? (
                <IconButton
                  type="button"
                  size="sm"
                  variant="ghost"
                  colorPalette="secondary"
                  aria-label="뒤로 이동"
                  disabled={index === selected.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ChevronRightOutlineIcon size={14} />
                </IconButton>
              ) : null}
              <IconButton
                type="button"
                size="sm"
                variant="ghost"
                colorPalette="secondary"
                aria-label="선택 제거"
                onClick={() => remove(opt.id)}
              >
                <CloseOutlineIcon size={14} />
              </IconButton>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-400">선택된 항목이 없습니다.</p>
      )}

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger
          render={<Button type="button" variant="outline" colorPalette="secondary" size="sm" />}
        >
          {triggerLabel}
        </Dialog.Trigger>
        <Dialog.Popup className="w-[640px] max-w-[90vw]">
          <Dialog.Title>{triggerLabel}</Dialog.Title>
          <Dialog.Body>
            <div className="mb-3">
              <SearchInput value={search} onChange={setSearch} placeholder="검색" />
            </div>

            {loading ? (
              <div className="flex justify-center py-8">
                <Spinner size="lg" />
              </div>
            ) : error ? (
              <Callout.Root colorPalette="danger">{error}</Callout.Root>
            ) : options.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-400">결과가 없습니다.</p>
            ) : (
              <div className="grid max-h-[420px] grid-cols-3 gap-3 overflow-y-auto sm:grid-cols-4">
                {options.map((opt) => {
                  const isSelected = value.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggle(opt.id)}
                      aria-pressed={isSelected}
                      className={`relative flex flex-col gap-1 rounded-md border p-2 text-left transition-colors ${
                        isSelected
                          ? 'border-v-primary bg-v-primary-100'
                          : 'border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {opt.thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={opt.thumb} alt="" className="h-20 w-full rounded object-cover" />
                      ) : (
                        <ImagePlaceholder
                          className="h-20 w-full rounded"
                          icon={<ImageOutlineIcon size={20} />}
                        />
                      )}
                      <span className="truncate text-xs text-gray-700">{opt.label}</span>
                      {isSelected ? (
                        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-v-primary-200 text-white">
                          <CorrectOutlineIcon size={12} />
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </Dialog.Body>
          <Dialog.Footer>
            <Dialog.Close render={<Button type="button" variant="fill" colorPalette="primary" />}>
              확인
            </Dialog.Close>
          </Dialog.Footer>
        </Dialog.Popup>
      </Dialog.Root>
    </div>
  );
}

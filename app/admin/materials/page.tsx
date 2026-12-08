// Design4Public CMS - 마감재 리스트 페이지

'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Button, Callout, Card, IconButton } from '@vapor-ui/core';
import {
  PlusOutlineIcon,
  ViewOnOutlineIcon,
  EditOutlineIcon,
  TrashOutlineIcon,
  BookOutlineIcon,
} from '@vapor-ui/icons';
import MainLayout from '@/components/admin/MainLayout';
import {
  PageHeader,
  ListToolbar,
  FilterSelect,
  StatusBadge,
  ConfirmDialog,
  DataTable,
  Pagination,
  EmptyState,
  Thumbnail,
  SuccessCallout,
  type DataTableColumn,
  type FilterSelectOption,
} from '@/components/admin/ui';
import { api } from '@/lib/admin-api';
import { useListController, type ListSort } from '@/lib/use-list-controller';
import type { Category, Material } from '@/lib/admin-types';

const LIMIT = 20;

const STATUS_OPTIONS: FilterSelectOption[] = [
  { value: 'all', label: '전체 상태' },
  { value: 'visible', label: '노출' },
  { value: 'hidden', label: '숨김' },
];

const SORT_OPTIONS: FilterSelectOption[] = [
  { value: 'latest', label: '최신순' },
  { value: 'name', label: '이름순' },
  { value: 'order', label: '정렬순' },
];

const SORT_MAP: Record<string, ListSort> = {
  latest: { key: 'created_at', dir: 'desc' },
  name: { key: 'name', dir: 'asc' },
  order: { key: 'order', dir: 'asc' },
};

export default function MaterialsPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Material | null>(null);
  const [deleting, setDeleting] = useState(false);

  const controller = useListController<Material>({
    limit: LIMIT,
    initialFilters: { status: 'all', categoryId: 'all' },
    initialSort: SORT_MAP.latest,
    fetch: async (params) => {
      const query: Record<string, string | number> = {
        page: params.page,
        limit: params.limit,
      };
      if (params.search) query.search = params.search;
      if (typeof params.status === 'string' && params.status !== 'all') query.status = params.status;
      if (typeof params.categoryId === 'string' && params.categoryId !== 'all') {
        query.categoryId = params.categoryId;
      }
      if (params.sort) query.sort = params.sort;
      if (params.dir) query.dir = params.dir;

      const response = await api.get('/materials', query);
      if (!response.success || !response.data) {
        throw new Error(response.error || '마감재 목록을 불러오는데 실패했습니다.');
      }
      const data = response.data as { items: Material[]; total: number };
      return { items: data.items, total: data.total };
    },
  });

  useEffect(() => {
    api.get('/categories', { type: 'material', limit: 200 }).then((res) => {
      if (res.success && res.data) {
        const data = res.data as { items?: Category[] };
        setCategories(data.items ?? []);
      }
    });
  }, []);

  const categoryOptions = useMemo<FilterSelectOption[]>(
    () => [
      { value: 'all', label: '전체 카테고리' },
      ...categories.map((c) => ({ value: c.id, label: c.name })),
    ],
    [categories],
  );

  const sortValue =
    controller.sort?.key === 'name'
      ? 'name'
      : controller.sort?.key === 'order'
        ? 'order'
        : 'latest';

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError(null);
    try {
      const response = await api.delete(`/materials/${deleteTarget.id}`);
      if (response.success) {
        setDeleteTarget(null);
        setSuccess('마감재가 삭제되었습니다.');
        controller.refetch();
      } else {
        setActionError(response.error || '마감재 삭제에 실패했습니다.');
      }
    } catch (err) {
      console.error('마감재 삭제 오류:', err);
      setActionError('마감재 삭제 중 오류가 발생했습니다.');
    } finally {
      setDeleting(false);
    }
  };

  const columns: DataTableColumn<Material>[] = [
    {
      key: 'swatch',
      header: '스와치',
      width: 'w-20',
      render: (material) => (
        <Thumbnail
          src={material.imageUrl}
          alt={material.name}
          className="h-12 w-12 rounded-md"
          icon={<BookOutlineIcon size={18} />}
        />
      ),
    },
    {
      key: 'code',
      header: '코드',
      sortable: true,
      width: 'w-32',
      nowrap: true,
      render: (material) =>
        material.code ? (
          <Badge colorPalette="contrast" size="sm">
            {material.code}
          </Badge>
        ) : (
          <span className="text-gray-300">-</span>
        ),
    },
    {
      key: 'name',
      header: '마감재명',
      sortable: true,
      render: (material) => (
        <div className="min-w-0">
          <div className="font-medium text-gray-900">{material.name}</div>
          {material.description ? (
            <div className="mt-0.5 line-clamp-1 text-xs text-gray-500">{material.description}</div>
          ) : null}
        </div>
      ),
    },
    {
      key: 'category',
      header: '카테고리',
      width: 'w-36',
      nowrap: true,
      render: (material) =>
        material.category ? (
          <Badge colorPalette="warning" size="sm">
            {material.category.name}
          </Badge>
        ) : (
          <span className="text-gray-300">-</span>
        ),
    },
    {
      key: 'items',
      header: '적용 아이템',
      width: 'w-28',
      nowrap: true,
      render: (material) => (
        <span className="text-sm text-gray-600">{material.connectedItems?.length ?? 0}개</span>
      ),
    },
    {
      key: 'status',
      header: '상태',
      width: 'w-24',
      nowrap: true,
      render: (material) => <StatusBadge kind="material" value={material.status ?? 'visible'} />,
    },
    {
      key: 'actions',
      header: '작업',
      width: 'w-32',
      align: 'right',
      nowrap: true,
      render: (material) => (
        <div className="flex items-center justify-end gap-1">
          <IconButton
            aria-label="상세보기"
            size="sm"
            variant="ghost"
            colorPalette="secondary"
            onClick={() => router.push(`/admin/materials/${material.id}`)}
          >
            <ViewOnOutlineIcon size={16} />
          </IconButton>
          <IconButton
            aria-label="편집"
            size="sm"
            variant="ghost"
            colorPalette="secondary"
            onClick={() => router.push(`/admin/materials/${material.id}/edit`)}
          >
            <EditOutlineIcon size={16} />
          </IconButton>
          <IconButton
            aria-label="삭제"
            size="sm"
            variant="ghost"
            colorPalette="danger"
            onClick={() => setDeleteTarget(material)}
          >
            <TrashOutlineIcon size={16} />
          </IconButton>
        </div>
      ),
    },
  ];

  const errorMessage = actionError ?? controller.error;

  return (
    <MainLayout>
      <PageHeader
        title="마감재 관리"
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              colorPalette="secondary"
              onClick={() => router.push('/admin/categories')}
            >
              카테고리 관리
            </Button>
            <Button
              colorPalette="primary"
              variant="fill"
              onClick={() => router.push('/admin/materials/new')}
            >
              <PlusOutlineIcon size={16} />
              새 마감재 추가
            </Button>
          </div>
        }
      />

      {errorMessage ? (
        <Callout.Root colorPalette="danger" className="mb-4">
          {errorMessage}
        </Callout.Root>
      ) : null}

      <SuccessCallout message={success} onClose={() => setSuccess(null)} />

      <Card.Root>
        <Card.Body>
          <ListToolbar
            search={controller.search}
            onSearchChange={controller.setSearch}
            searchPlaceholder="코드, 마감재명 또는 설명 검색"
            filters={
              <>
                <FilterSelect
                  value={controller.filters.categoryId ?? 'all'}
                  onValueChange={(value) => controller.setFilter('categoryId', value)}
                  options={categoryOptions}
                  width="w-40"
                />
                <FilterSelect
                  value={controller.filters.status ?? 'all'}
                  onValueChange={(value) => controller.setFilter('status', value)}
                  options={STATUS_OPTIONS}
                  width="w-32"
                />
              </>
            }
            sort={
              <FilterSelect
                value={sortValue}
                onValueChange={(value) => controller.setSort(SORT_MAP[value] ?? SORT_MAP.latest)}
                options={SORT_OPTIONS}
                width="w-32"
              />
            }
          />

          <DataTable
            columns={columns}
            rows={controller.items}
            rowKey={(material) => material.id}
            loading={controller.loading}
            sortKey={controller.sort?.key}
            sortDir={controller.sort?.dir}
            onSortChange={controller.toggleSort}
            empty={
              <EmptyState
                icon={<BookOutlineIcon size={40} />}
                title="등록된 마감재가 없습니다."
                description="새 마감재를 추가하여 스와치와 적용 아이템을 관리해 보세요."
              />
            }
          />

          <div className="mt-4">
            <Pagination
              page={controller.page}
              total={controller.total}
              limit={LIMIT}
              onPageChange={controller.setPage}
            />
          </div>
        </Card.Body>
      </Card.Root>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="마감재 삭제"
        description={
          deleteTarget
            ? `"${deleteTarget.name}" 마감재를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.`
            : undefined
        }
        confirmText="삭제"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </MainLayout>
  );
}

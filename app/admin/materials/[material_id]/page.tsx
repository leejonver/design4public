// Design4Public CMS - 마감재 상세 페이지

'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Badge, Button, Card, Spinner, Text } from '@vapor-ui/core';
import {
  ChevronLeftOutlineIcon,
  EditOutlineIcon,
  TrashOutlineIcon,
  BookOutlineIcon,
} from '@vapor-ui/icons';
import MainLayout from '@/components/admin/MainLayout';
import { ConfirmDialog, DataTable, PageHeader, StatusBadge, Thumbnail } from '@/components/admin/ui';
import type { DataTableColumn } from '@/components/admin/ui';
import { api } from '@/lib/admin-api';
import type { Item, Material } from '@/lib/admin-types';

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-2 py-2 sm:grid-cols-[120px_1fr] sm:gap-4">
      <dt className="text-sm font-medium text-gray-500">{label}</dt>
      <dd className="text-sm text-gray-800">{children}</dd>
    </div>
  );
}

export default function MaterialDetailPage() {
  const router = useRouter();
  const params = useParams();
  const materialId = params.material_id as string;

  const [material, setMaterial] = useState<Material | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!materialId) return;
    api
      .get<Material>(`/materials/${materialId}`)
      .then((res) => {
        if (res.success && res.data) setMaterial(res.data);
      })
      .catch((e) => console.error('마감재 조회 오류:', e))
      .finally(() => setLoading(false));
  }, [materialId]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await api.delete(`/materials/${materialId}`);
      if (res.success) {
        router.push('/admin/materials');
      }
    } finally {
      setDeleting(false);
      setConfirmOpen(false);
    }
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="flex justify-center py-20">
          <Spinner size="lg" />
        </div>
      </MainLayout>
    );
  }

  if (!material) {
    return (
      <MainLayout>
        <div className="py-20 text-center">
          <Text typography="body1" className="text-gray-400">
            마감재를 찾을 수 없습니다.
          </Text>
        </div>
      </MainLayout>
    );
  }

  const connectedItems = material.connectedItems ?? [];

  const itemColumns: DataTableColumn<Item>[] = [
    {
      key: 'image',
      header: '이미지',
      width: 'w-16',
      render: (item) => {
        const main = item.images?.find((img) => img.isMain) ?? item.images?.[0];
        return <Thumbnail src={main?.url} alt={item.name} className="h-10 w-10 rounded" />;
      },
    },
    {
      key: 'name',
      header: '아이템명',
      render: (item) => (
        <Link href={`/admin/items/${item.id}`} className="font-medium text-v-primary-100 hover:underline">
          {item.name}
        </Link>
      ),
    },
    {
      key: 'productCode',
      header: '제품 코드',
      width: 'w-36',
      render: (item) =>
        item.productCode ? (
          <Badge colorPalette="contrast" size="sm">
            {item.productCode}
          </Badge>
        ) : (
          <span className="text-gray-300">-</span>
        ),
    },
    {
      key: 'brand',
      header: '브랜드',
      width: 'w-40',
      render: (item) => <span className="text-gray-700">{item.brand?.name ?? '-'}</span>,
    },
  ];

  return (
    <MainLayout>
      <PageHeader
        title={material.code && material.code !== material.name ? `${material.code} · ${material.name}` : material.name}
        action={
          <div className="flex gap-2">
            <Button variant="outline" colorPalette="secondary" onClick={() => router.back()}>
              <ChevronLeftOutlineIcon size={16} />
              돌아가기
            </Button>
            <Button
              variant="fill"
              colorPalette="primary"
              onClick={() => router.push(`/admin/materials/${material.id}/edit`)}
            >
              <EditOutlineIcon size={16} />
              편집
            </Button>
            <Button
              variant="outline"
              colorPalette="danger"
              onClick={() => setConfirmOpen(true)}
            >
              <TrashOutlineIcon size={16} />
              삭제
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <Card.Root>
            <Card.Header>
              <Text typography="heading5">스와치 이미지</Text>
            </Card.Header>
            <Card.Body>
              {material.imageUrl ? (
                <Thumbnail
                  src={material.imageUrl}
                  alt={material.name}
                  className="aspect-square w-full rounded-md"
                />
              ) : (
                <div className="flex aspect-square flex-col items-center justify-center gap-2 rounded-md bg-gray-50">
                  <BookOutlineIcon size={48} className="text-gray-300" />
                  <Text typography="body2" className="text-gray-400">
                    이미지 없음
                  </Text>
                </div>
              )}
            </Card.Body>
          </Card.Root>
        </div>

        <div className="lg:col-span-3">
          <Card.Root>
            <Card.Header>
              <Text typography="heading5">마감재 정보</Text>
            </Card.Header>
            <Card.Body>
              <dl className="divide-y divide-gray-100">
                <InfoRow label="마감재 코드">
                  {material.code ? (
                    <Badge colorPalette="contrast" size="sm">
                      {material.code}
                    </Badge>
                  ) : (
                    <span className="text-gray-400">-</span>
                  )}
                </InfoRow>
                <InfoRow label="마감재명">
                  <span className="font-medium text-gray-900">{material.name}</span>
                </InfoRow>
                <InfoRow label="카테고리">
                  {material.category ? (
                    <Badge colorPalette="warning" size="sm">
                      {material.category.name}
                    </Badge>
                  ) : (
                    <span className="text-gray-400">-</span>
                  )}
                </InfoRow>
                <InfoRow label="상태">
                  <StatusBadge kind="material" value={material.status} />
                </InfoRow>
                <InfoRow label="정렬 순서">{material.order}</InfoRow>
                <InfoRow label="설명">
                  {material.description ? (
                    <p className="whitespace-pre-wrap text-gray-700">{material.description}</p>
                  ) : (
                    <span className="text-gray-400">-</span>
                  )}
                </InfoRow>
                <InfoRow label="등록일">
                  {new Date(material.createdAt).toLocaleDateString('ko-KR')}
                </InfoRow>
                <InfoRow label="수정일">
                  {new Date(material.updatedAt).toLocaleDateString('ko-KR')}
                </InfoRow>
              </dl>
            </Card.Body>
          </Card.Root>
        </div>
      </div>

      <Card.Root className="mt-6">
        <Card.Header>
          <Text typography="heading5">적용 아이템 ({connectedItems.length})</Text>
        </Card.Header>
        <Card.Body>
          <DataTable
            columns={itemColumns}
            rows={connectedItems}
            rowKey={(item) => item.id}
            empty="연결된 아이템이 없습니다."
          />
        </Card.Body>
      </Card.Root>

      <ConfirmDialog
        open={confirmOpen}
        title="마감재 삭제"
        description={`"${material.name}" 마감재를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.`}
        confirmText="삭제"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </MainLayout>
  );
}

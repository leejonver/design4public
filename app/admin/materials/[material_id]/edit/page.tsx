// Design4Public CMS - 마감재 편집 페이지

'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button, Callout, Card, Field, Select, Spinner, Text, TextInput, Textarea } from '@vapor-ui/core';
import { ChevronLeftOutlineIcon, SaveOutlineIcon } from '@vapor-ui/icons';
import MainLayout from '@/components/admin/MainLayout';
import { PageHeader, ImageUploader, EntityPicker } from '@/components/admin/ui';
import { api } from '@/lib/admin-api';
import type { Category, ImageData, Material, MaterialStatus } from '@/lib/admin-types';

const STATUS_OPTIONS = [
  { label: '노출', value: 'visible' },
  { label: '숨김', value: 'hidden' },
] as const;

export default function EditMaterialPage() {
  const router = useRouter();
  const params = useParams();
  const materialId = params.material_id as string;

  const [material, setMaterial] = useState<Material | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<MaterialStatus>('visible');
  const [order, setOrder] = useState('0');
  const [swatchImages, setSwatchImages] = useState<ImageData[]>([]);
  const [itemIds, setItemIds] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const populate = (m: Material) => {
    setCode(m.code ?? '');
    setName(m.name);
    setCategoryId(m.categoryId ?? m.category?.id ?? '');
    setDescription(m.description ?? '');
    setStatus(m.status ?? 'visible');
    setOrder(String(m.order ?? 0));
    setSwatchImages(
      m.imageUrl ? [{ id: m.imageUrl, url: m.imageUrl, alt: m.name, isMain: true }] : [],
    );
    setItemIds(m.connectedItems?.map((it) => it.id) ?? []);
  };

  useEffect(() => {
    api.get('/categories', { type: 'material', limit: 200 }).then((res) => {
      if (res.success && res.data) {
        const data = res.data as { items?: Category[] };
        setCategories(data.items ?? []);
      }
    });
  }, []);

  useEffect(() => {
    if (!materialId) return;
    api
      .get<Material>(`/materials/${materialId}`)
      .then((res) => {
        if (res.success && res.data) {
          setMaterial(res.data);
          populate(res.data);
        }
      })
      .catch((e) => console.error('마감재 조회 오류:', e))
      .finally(() => setDataLoading(false));
  }, [materialId]);

  const categoryOptions = categories.map((c) => ({ label: c.name, value: c.id }));

  const handleSubmit = async () => {
    setError(null);
    if (!name.trim()) {
      setError('마감재명을 입력해주세요.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.put(`/materials/${materialId}`, {
        code: code.trim() || null,
        name: name.trim(),
        categoryId: categoryId || null,
        imageUrl: swatchImages[0]?.url || null,
        description: description.trim() || null,
        status,
        order: Number(order) || 0,
        itemIds,
      });

      if (res.success) {
        router.push(`/admin/materials/${materialId}`);
      } else {
        setError(res.error || '마감재 수정에 실패했습니다.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '마감재 수정 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  if (dataLoading) {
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

  return (
    <MainLayout>
      <PageHeader
        title={`마감재 편집: ${material.name}`}
        action={
          <div className="flex gap-2">
            <Button variant="ghost" colorPalette="secondary" onClick={() => populate(material)}>
              초기값으로 리셋
            </Button>
            <Button variant="outline" colorPalette="secondary" onClick={() => router.back()}>
              <ChevronLeftOutlineIcon size={16} />
              돌아가기
            </Button>
          </div>
        }
      />

      {error ? (
        <Callout.Root colorPalette="danger" className="mb-4">
          {error}
        </Callout.Root>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card.Root>
            <Card.Header>
              <Text typography="heading5">기본 정보</Text>
            </Card.Header>
            <Card.Body className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field.Root>
                  <Field.Label>마감재 코드 (선택)</Field.Label>
                  <TextInput
                    value={code}
                    onValueChange={setCode}
                    placeholder="예: WWS, WWP, N206"
                    maxLength={40}
                  />
                </Field.Root>
                <Field.Root>
                  <Field.Label>마감재명 *</Field.Label>
                  <TextInput
                    value={name}
                    onValueChange={setName}
                    placeholder="예: 웜화이트, 차콜 패브릭"
                    maxLength={100}
                  />
                </Field.Root>
              </div>
              <Field.Root>
                <Field.Label>설명 (선택)</Field.Label>
                <Textarea
                  value={description}
                  onValueChange={setDescription}
                  placeholder="마감재의 질감, 특징, 사양 등을 입력하세요"
                  rows={4}
                  maxLength={1000}
                />
              </Field.Root>
            </Card.Body>
          </Card.Root>

          <Card.Root>
            <Card.Header>
              <Text typography="heading5">스와치 이미지</Text>
            </Card.Header>
            <Card.Body>
              <ImageUploader value={swatchImages} onChange={setSwatchImages} folder="materials" />
              <Text typography="body3" render={<p />} className="mt-2 text-gray-500">
                정사각형(1:1) 비율의 소재 샘플 이미지를 업로드하면 가장 깔끔하게 표시됩니다.
              </Text>
            </Card.Body>
          </Card.Root>

          <Card.Root>
            <Card.Header>
              <Text typography="heading5">적용 아이템</Text>
            </Card.Header>
            <Card.Body>
              <EntityPicker kind="item" value={itemIds} onChange={setItemIds} />
              <Text typography="body3" render={<p />} className="mt-2 text-gray-500">
                이 마감재가 적용되는 아이템을 연결하면 마감재 상세 팝업에서 바로 확인할 수 있습니다.
              </Text>
            </Card.Body>
          </Card.Root>
        </div>

        <div className="space-y-6">
          <Card.Root>
            <Card.Header>
              <Text typography="heading5">분류 및 상태</Text>
            </Card.Header>
            <Card.Body className="space-y-4">
              <Field.Root>
                <Field.Label>카테고리</Field.Label>
                <Select.Root
                  items={categoryOptions}
                  value={categoryId || null}
                  onValueChange={(v) => setCategoryId(v ?? '')}
                  placeholder={categories.length === 0 ? '카테고리 없음' : '카테고리를 선택하세요'}
                >
                  <Select.Trigger className="w-full" />
                  <Select.Popup>
                    {categories.map((cat) => (
                      <Select.Item key={cat.id} value={cat.id}>
                        {cat.name}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Root>
              </Field.Root>

              <Field.Root>
                <Field.Label>노출 상태</Field.Label>
                <Select.Root
                  items={STATUS_OPTIONS}
                  value={status}
                  onValueChange={(v) => setStatus((v as MaterialStatus) ?? 'visible')}
                >
                  <Select.Trigger className="w-full" />
                  <Select.Popup>
                    {STATUS_OPTIONS.map((option) => (
                      <Select.Item key={option.value} value={option.value}>
                        {option.label}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Root>
              </Field.Root>

              <Field.Root>
                <Field.Label>정렬 순서</Field.Label>
                <TextInput
                  inputMode="numeric"
                  value={order}
                  onValueChange={setOrder}
                  placeholder="0"
                />
              </Field.Root>
            </Card.Body>
          </Card.Root>

          <Card.Root>
            <Card.Body className="space-y-2">
              <Button
                variant="fill"
                colorPalette="primary"
                size="lg"
                className="w-full"
                onClick={handleSubmit}
                disabled={saving}
              >
                {saving ? <Spinner size="md" /> : <SaveOutlineIcon size={16} />}
                {saving ? '저장 중...' : '변경사항 저장'}
              </Button>
              <Button
                variant="outline"
                colorPalette="secondary"
                className="w-full"
                onClick={() => router.back()}
                disabled={saving}
              >
                취소
              </Button>
            </Card.Body>
          </Card.Root>
        </div>
      </div>
    </MainLayout>
  );
}

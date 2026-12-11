// Design4Public CMS - 관리자 관리 페이지 (마스터 전용, §8)

'use client';

import { useEffect, useState } from 'react';
import { Badge, Button, Callout, Card, Dialog, Field, IconButton, Select, Spinner, Text, TextInput } from '@vapor-ui/core';
import {
  CloseOutlineIcon,
  ConfirmOutlineIcon,
  CopyOutlineIcon,
  EditOutlineIcon,
  GroupOutlineIcon,
  LockOutlineIcon,
  MailOutlineIcon,
} from '@vapor-ui/icons';
import MainLayout from '@/components/admin/MainLayout';
import {
  PageHeader,
  ListToolbar,
  FilterSelect,
  StatusBadge,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Pagination,
} from '@/components/admin/ui';
import type { DataTableColumn } from '@/components/admin/ui';
import { api } from '@/lib/admin-api';
import { useListController } from '@/lib/use-list-controller';
import { useAuth } from '@/components/admin/AuthContext';
import type { Manager, ManagerRole, ApprovalStatus } from '@/lib/admin-types';

const LIMIT = 10;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_RE = /^(?=.*[a-zA-Z])(?=.*\d).{8,}$/;

const ROLE_LABELS: Record<ManagerRole, string> = {
  master: '마스터',
  admin: '관리자',
  content_manager: '콘텐츠매니저',
};

type Option = { value: string; label: string };

interface ManagerSummary {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  masters: number;
}

const ROLE_OPTIONS: Option[] = [
  { value: 'master', label: '마스터' },
  { value: 'admin', label: '관리자' },
  { value: 'content_manager', label: '콘텐츠매니저' },
];

const ROLE_FILTER_OPTIONS: Option[] = [{ value: 'all', label: '모든 권한' }, ...ROLE_OPTIONS];

const STATUS_FILTER_OPTIONS: Option[] = [
  { value: 'all', label: '모든 상태' },
  { value: 'approved', label: '활성' },
  { value: 'pending', label: '초대됨' },
  { value: 'rejected', label: '거부' },
];

const SORT_OPTIONS: Option[] = [
  { value: 'created_at', label: '가입일순' },
  { value: 'last_login_at', label: '최근 로그인순' },
  { value: 'name', label: '이름순' },
  { value: 'email', label: '이메일순' },
];

type SelectSize = 'sm' | 'md' | 'lg' | 'xl';

function SelectField({
  value,
  onValueChange,
  options,
  ariaLabel,
  disabled,
  size = 'md',
  className,
}: {
  value: string;
  onValueChange: (v: string) => void;
  options: Option[];
  ariaLabel: string;
  disabled?: boolean;
  size?: SelectSize;
  className?: string;
}) {
  return (
    <Select.Root
      value={value}
      onValueChange={(v) => {
        if (v !== null) onValueChange(v);
      }}
      items={options}
      disabled={disabled}
      size={size}
    >
      <Select.Trigger aria-label={ariaLabel} className={className} />
      <Select.Popup>
        {options.map((o) => (
          <Select.Item key={o.value} value={o.value}>
            {o.label}
          </Select.Item>
        ))}
      </Select.Popup>
    </Select.Root>
  );
}

const formatDate = (d?: string) => (d ? new Date(d).toLocaleDateString('ko-KR') : '-');

const formatDateTime = (d?: string) =>
  d
    ? new Date(d).toLocaleString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : '-';

function generateTempPassword(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = letters + digits;
  const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
  return `D4p!${pick(letters)}${pick(digits)}${Array.from({ length: 8 }, () => pick(all)).join('')}`;
}

export default function ManagersPage() {
  const { user, isMaster, loading: authLoading, refreshProfile } = useAuth();
  const [summary, setSummary] = useState<ManagerSummary | null>(null);

  const {
    items: managers,
    total,
    loading,
    error,
    clearError,
    search,
    setSearch,
    filters,
    setFilter,
    sort,
    setSort,
    toggleSort,
    page,
    setPage,
    refetch,
  } = useListController<Manager>({
    initialFilters: { role: 'all', status: 'all' },
    initialSort: { key: 'created_at', dir: 'desc' },
    limit: LIMIT,
    fetch: async (params) => {
      if (!isMaster) return { items: [], total: 0 };
      const res = await api.get('/managers', {
        search: params.search || undefined,
        role: params.role === 'all' ? undefined : params.role,
        status: params.status === 'all' ? undefined : params.status,
        sort: params.sort,
        dir: params.dir,
        page: params.page,
        limit: params.limit,
      });
      if (!res.success) throw new Error(res.error || '관리자 목록을 불러오는데 실패했습니다.');
      const data = res.data as
        | { items?: Manager[]; total?: number; summary?: ManagerSummary }
        | undefined;
      if (data?.summary) setSummary(data.summary);
      return { items: data?.items ?? [], total: data?.total ?? 0 };
    },
  });
  const roleFilter = (filters.role ?? 'all') as ManagerRole | 'all';
  const statusFilter = (filters.status ?? 'all') as ApprovalStatus | 'all';
  const sortValue = sort?.key ?? 'created_at';

  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; text: string } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Manager | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [resendingId, setResendingId] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<ManagerRole>('content_manager');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);

  const [resetTarget, setResetTarget] = useState<Manager | null>(null);
  const [resetMode, setResetMode] = useState<'email' | 'link' | 'password'>('email');
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [resetEmailSent, setResetEmailSent] = useState<string | null>(null);
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [resetSavedPw, setResetSavedPw] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(label);
      setTimeout(() => setCopiedText(null), 2000);
    } catch {
      setResetError('클립보드 복사에 실패했습니다. 직접 선택하여 복사해 주세요.');
    }
  };

  const submitInvite = async () => {
    setInviteError(null);
    const email = inviteEmail.trim();
    if (!email || !EMAIL_RE.test(email)) {
      setInviteError('올바른 이메일 주소를 입력해주세요.');
      return;
    }
    setInviting(true);
    try {
      const res = await api.post('/managers/invite', {
        email,
        role: inviteRole,
        name: inviteName.trim() || undefined,
      });
      if (res.success) {
        setFeedback({ type: 'success', text: '초대 메일을 발송했습니다.' });
        setInviteOpen(false);
        setInviteEmail('');
        setInviteName('');
        setInviteRole('content_manager');
        setInviteError(null);
        refetch();
      } else {
        setInviteError(res.error || '초대에 실패했습니다.');
      }
    } catch (e) {
      setInviteError(e instanceof Error ? e.message : '초대 중 오류가 발생했습니다.');
    } finally {
      setInviting(false);
    }
  };

  const resendInvite = async (m: Manager) => {
    if (resendingId) return;
    setResendingId(m.id);
    try {
      const res = await api.post('/managers/invite', {
        email: m.email,
        role: m.role,
        name: m.name || undefined,
      });
      if (res.success) {
        setFeedback({ type: 'success', text: `"${m.email}" 초대 메일을 다시 발송했습니다.` });
        refetch();
      } else {
        setFeedback({ type: 'danger', text: res.error || '재전송에 실패했습니다.' });
      }
    } catch (e) {
      setFeedback({
        type: 'danger',
        text: e instanceof Error ? e.message : '초대 재전송 중 오류가 발생했습니다.',
      });
    } finally {
      setResendingId(null);
    }
  };

  const openResetDialog = (m: Manager) => {
    setResetTarget(m);
    setResetMode('email');
    setResetPasswordInput(generateTempPassword());
    setResetEmailSent(null);
    setResetLink(null);
    setResetSavedPw(null);
    setResetError(null);
    setCopiedText(null);
  };

  const submitResetPassword = async () => {
    if (!resetTarget) return;
    setResetError(null);
    setResetEmailSent(null);
    setResetLink(null);
    setResetSavedPw(null);

    if (resetMode === 'password' && !PASSWORD_RE.test(resetPasswordInput)) {
      setResetError('비밀번호는 영문과 숫자를 포함해 8자 이상이어야 합니다.');
      return;
    }

    setResetBusy(true);
    try {
      const payload =
        resetMode === 'password'
          ? { mode: 'password', password: resetPasswordInput }
          : { mode: resetMode };
      const res = await api.post<{ actionLink?: string }>(
        `/managers/${resetTarget.id}/reset-password`,
        payload,
      );
      if (res.success) {
        if (resetMode === 'email') {
          const msg = `"${resetTarget.email}"로 비밀번호 재설정 메일을 발송했습니다.`;
          setResetEmailSent(msg);
          setFeedback({ type: 'success', text: msg });
        } else if (resetMode === 'link' && res.data?.actionLink) {
          setResetLink(res.data.actionLink);
          setFeedback({ type: 'success', text: `"${resetTarget.email}" 비밀번호 재설정 링크를 발급했습니다.` });
        } else {
          setResetSavedPw(resetPasswordInput);
          setFeedback({ type: 'success', text: `"${resetTarget.email}" 비밀번호를 변경했습니다.` });
        }
      } else {
        setResetError(res.error || '비밀번호 초기화에 실패했습니다.');
      }
    } catch (e) {
      setResetError(e instanceof Error ? e.message : '비밀번호 초기화 중 오류가 발생했습니다.');
    } finally {
      setResetBusy(false);
    }
  };

  useEffect(() => {
    if (isMaster) refetch();
  }, [isMaster, refetch]);

  const handleSearch = (v: string) => setSearch(v);
  const handleRoleFilter = (v: string) => setFilter('role', v);
  const handleStatusFilter = (v: string) => setFilter('status', v);
  const handleSort = (v: string) => {
    const dir = v === 'name' || v === 'email' ? 'asc' : 'desc';
    setSort({ key: v, dir });
  };

  // 공통 업데이트: 서버 가드(403/409) 메시지를 Callout으로 노출한다.
  const applyUpdate = async (
    id: string,
    patch: { name: string } | { role: ManagerRole } | { approvalStatus: ApprovalStatus },
    successText: string,
  ): Promise<boolean> => {
    try {
      const res = await api.put(`/managers/${id}`, patch);
      if (res.success) {
        refetch();
        if (id === user?.id && 'name' in patch) {
          void refreshProfile();
        }
        setFeedback({ type: 'success', text: successText });
        return true;
      }
      setFeedback({ type: 'danger', text: res.error || '수정에 실패했습니다.' });
      return false;
    } catch (e) {
      setFeedback({
        type: 'danger',
        text: e instanceof Error ? e.message : '수정 중 오류가 발생했습니다.',
      });
      return false;
    }
  };

  const handleRoleChange = (id: string, role: ManagerRole) =>
    applyUpdate(id, { role }, '권한이 변경되었습니다.');

  const handleApprove = async (m: Manager) => {
    if (approvingId) return;
    setApprovingId(m.id);
    try {
      await applyUpdate(m.id, { approvalStatus: 'approved' }, `"${m.email}" 계정을 승인했습니다.`);
    } finally {
      setApprovingId(null);
    }
  };

  const startEditName = (m: Manager) => {
    setEditingId(m.id);
    setEditingName(m.name);
  };
  const cancelEditName = () => {
    setEditingId(null);
    setEditingName('');
  };
  const saveEditName = async (id: string) => {
    const name = editingName.trim();
    if (!name) {
      setFeedback({ type: 'danger', text: '이름을 입력해주세요.' });
      return;
    }
    const ok = await applyUpdate(id, { name }, '이름이 수정되었습니다.');
    if (ok) cancelEditName();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/managers/${deleteTarget.id}`);
      if (res.success) {
        refetch();
        setFeedback({ type: 'success', text: '관리자가 삭제되었습니다.' });
        setDeleteTarget(null);
      } else {
        setFeedback({ type: 'danger', text: res.error || '관리자 삭제에 실패했습니다.' });
      }
    } catch (e) {
      setFeedback({
        type: 'danger',
        text: e instanceof Error ? e.message : '관리자 삭제 중 오류가 발생했습니다.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const columns: DataTableColumn<Manager>[] = [
    {
      key: 'name',
      header: '관리자',
      sortable: true,
      render: (m) => {
        const isSelf = m.id === user?.id;
        return (
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-v-primary-200 text-xs font-medium text-white">
              {m.name?.charAt(0) || m.email.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              {editingId === m.id ? (
                <div className="flex items-center gap-1">
                  <TextInput
                    value={editingName}
                    onValueChange={setEditingName}
                    placeholder="이름을 입력하세요"
                    aria-label="이름 편집"
                    className="w-32"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                        saveEditName(m.id);
                      }
                      if (e.key === 'Escape') cancelEditName();
                    }}
                  />
                  <IconButton
                    size="sm"
                    variant="ghost"
                    colorPalette="success"
                    aria-label="이름 저장"
                    onClick={() => saveEditName(m.id)}
                  >
                    <ConfirmOutlineIcon size={16} />
                  </IconButton>
                  <IconButton
                    size="sm"
                    variant="ghost"
                    colorPalette="secondary"
                    aria-label="편집 취소"
                    onClick={cancelEditName}
                  >
                    <CloseOutlineIcon size={16} />
                  </IconButton>
                </div>
              ) : (
                <div className="flex items-center gap-1 whitespace-nowrap">
                  <span className="font-medium text-gray-900">{m.name || '(이름 없음)'}</span>
                  {isSelf && (
                    <Badge colorPalette="hint" size="sm">
                      나
                    </Badge>
                  )}
                  <IconButton
                    size="sm"
                    variant="ghost"
                    colorPalette="secondary"
                    aria-label="이름 수정"
                    onClick={() => startEditName(m)}
                  >
                    <EditOutlineIcon size={14} />
                  </IconButton>
                </div>
              )}
              <div className="truncate text-xs text-gray-500" title={m.email}>
                {m.email}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'role',
      header: '역할',
      width: 'w-32',
      nowrap: true,
      render: (m) =>
        m.id === user?.id ? (
          <Badge colorPalette="primary" size="sm">
            {ROLE_LABELS[m.role]}
          </Badge>
        ) : (
          <SelectField
            value={m.role}
            onValueChange={(v) => handleRoleChange(m.id, v as ManagerRole)}
            options={ROLE_OPTIONS}
            ariaLabel="역할 변경"
            size="sm"
            className="w-28"
          />
        ),
    },
    {
      key: 'approvalStatus',
      header: '승인상태',
      width: 'w-20',
      nowrap: true,
      render: (m) => <StatusBadge kind="approval" value={m.approvalStatus} />,
    },
    {
      key: 'last_login_at',
      header: '최근 로그인',
      sortable: true,
      width: 'w-36',
      nowrap: true,
      render: (m) => (
        <span className="text-xs tabular-nums text-gray-600" title={m.lastLoginAt ?? undefined}>
          {m.lastLoginAt ? formatDateTime(m.lastLoginAt) : '기록 없음'}
        </span>
      ),
    },
    {
      key: 'created_at',
      header: '가입일',
      sortable: true,
      width: 'w-24',
      nowrap: true,
      render: (m) => <span className="text-xs tabular-nums text-gray-600">{formatDate(m.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: '작업',
      width: 'w-56',
      nowrap: true,
      render: (m) => (
        <div className="flex items-center gap-1 whitespace-nowrap">
          {m.approvalStatus !== 'approved' && (
            <Button
              size="sm"
              variant="outline"
              colorPalette="success"
              disabled={approvingId === m.id}
              onClick={() => handleApprove(m)}
            >
              {approvingId === m.id ? <Spinner size="md" /> : '승인'}
            </Button>
          )}
          {m.approvalStatus === 'pending' && (
            <Button
              size="sm"
              variant="outline"
              colorPalette="primary"
              disabled={resendingId === m.id}
              onClick={() => resendInvite(m)}
            >
              {resendingId === m.id ? <Spinner size="md" /> : '초대 재전송'}
            </Button>
          )}
          {m.approvalStatus === 'approved' && (
            <Button
              size="sm"
              variant="outline"
              colorPalette="secondary"
              onClick={() => openResetDialog(m)}
            >
              <LockOutlineIcon size={13} />
              비밀번호 초기화
            </Button>
          )}
          {m.id !== user?.id && (
            <Button
              size="sm"
              variant="ghost"
              colorPalette="danger"
              onClick={() => setDeleteTarget(m)}
            >
              {m.approvalStatus === 'pending' ? '초대 취소' : '삭제'}
            </Button>
          )}
        </div>
      ),
    },
  ];

  if (authLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      </MainLayout>
    );
  }

  // 클라이언트 측 권한 가드 (미들웨어/서버 가드와 더불어 마스터만 접근)
  if (!isMaster) {
    return (
      <MainLayout>
        <div className="flex flex-col items-center justify-center gap-2 py-20 text-center">
          <Text typography="heading4" render={<h3 />} className="text-gray-700">
            접근 권한이 없습니다
          </Text>
          <Text typography="body2" render={<p />} className="text-gray-500">
            관리자 관리 페이지는 마스터 권한이 필요합니다.
          </Text>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <PageHeader
        title="관리자 관리"
        description="관리자를 초대하고 역할·승인 상태·비밀번호를 관리합니다."
        action={
          <Button
            colorPalette="primary"
            onClick={() => {
              setInviteError(null);
              setInviteOpen(true);
            }}
          >
            <MailOutlineIcon size={16} /> 관리자 초대
          </Button>
        }
      />

      {summary && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card.Root>
            <Card.Body className="py-3">
              <Text typography="body3" className="text-gray-500">전체 계정</Text>
              <div className="mt-1 text-xl font-semibold text-gray-900">{summary.total}명</div>
            </Card.Body>
          </Card.Root>
          <Card.Root>
            <Card.Body className="py-3">
              <Text typography="body3" className="text-gray-500">활성 관리자</Text>
              <div className="mt-1 text-xl font-semibold text-green-700">{summary.approved}명</div>
            </Card.Body>
          </Card.Root>
          <Card.Root>
            <Card.Body className="py-3">
              <Text typography="body3" className="text-gray-500">승인/초대 대기</Text>
              <div className="mt-1 text-xl font-semibold text-amber-600">{summary.pending}명</div>
            </Card.Body>
          </Card.Root>
          <Card.Root>
            <Card.Body className="py-3">
              <Text typography="body3" className="text-gray-500">마스터</Text>
              <div className="mt-1 text-xl font-semibold text-v-primary-100">{summary.masters}명</div>
            </Card.Body>
          </Card.Root>
        </div>
      )}

      {(feedback || error) && (
        <Callout.Root
          colorPalette={error || feedback?.type !== 'success' ? 'danger' : 'success'}
          className="mb-4 flex items-start justify-between gap-2"
        >
          <Text typography="body2" render={<p />}>
            {error ?? feedback?.text}
          </Text>
          <IconButton
            size="sm"
            variant="ghost"
            colorPalette="secondary"
            aria-label="알림 닫기"
            onClick={() => {
              setFeedback(null);
              clearError();
            }}
          >
            <CloseOutlineIcon size={16} />
          </IconButton>
        </Callout.Root>
      )}

      <Card.Root>
        <Card.Body>
          <ListToolbar
            search={search}
            onSearchChange={handleSearch}
            searchPlaceholder="이름 또는 이메일 검색"
            filters={
              <>
                <FilterSelect
                  value={roleFilter}
                  onValueChange={handleRoleFilter}
                  options={ROLE_FILTER_OPTIONS}
                  placeholder="모든 권한"
                  width="w-40"
                />
                <FilterSelect
                  value={statusFilter}
                  onValueChange={handleStatusFilter}
                  options={STATUS_FILTER_OPTIONS}
                  placeholder="모든 상태"
                  width="w-40"
                />
              </>
            }
            sort={
              <FilterSelect
                value={sortValue}
                onValueChange={handleSort}
                options={SORT_OPTIONS}
                placeholder="가입일순"
                width="w-44"
              />
            }
          />

          <DataTable
            columns={columns}
            rows={managers}
            rowKey={(m) => m.id}
            loading={loading}
            sortKey={sort?.key}
            sortDir={sort?.dir}
            onSortChange={toggleSort}
            empty={
              <EmptyState
                icon={<GroupOutlineIcon size={40} />}
                title="관리자가 없습니다."
                description="검색 조건을 변경해 보세요."
              />
            }
          />

          <div className="mt-4 flex items-center justify-between gap-4">
            <Text typography="body3" className="text-gray-500">
              총 {total}명
            </Text>
            <Pagination page={page} total={total} limit={LIMIT} onPageChange={setPage} />
          </div>
        </Card.Body>
      </Card.Root>

      <ConfirmDialog
        open={!!deleteTarget}
        title={deleteTarget?.approvalStatus === 'pending' ? '초대 취소' : '관리자 삭제'}
        description={
          deleteTarget
            ? deleteTarget.approvalStatus === 'pending'
              ? `"${deleteTarget.email}" 초대를 취소하시겠습니까?`
              : `"${deleteTarget.name || deleteTarget.email}" 관리자를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.`
            : undefined
        }
        confirmText={deleteTarget?.approvalStatus === 'pending' ? '초대 취소' : '삭제'}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* 관리자 초대 모달 */}
      <Dialog.Root
        open={inviteOpen}
        onOpenChange={(next) => {
          setInviteOpen(next);
          if (!next) setInviteError(null);
        }}
      >
        <Dialog.Popup
          className="z-50 max-w-[92vw]"
          overlayElement={<Dialog.OverlayPrimitive className="z-40" />}
        >
          <Dialog.Header>
            <Dialog.Title>관리자 초대</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            <div className="flex flex-col gap-4 py-2">
              {inviteError ? <Callout.Root colorPalette="danger">{inviteError}</Callout.Root> : null}
              <Field.Root>
                <Field.Label>이메일</Field.Label>
                <TextInput
                  type="email"
                  value={inviteEmail}
                  onValueChange={(v) => {
                    setInviteEmail(v);
                    if (inviteError) setInviteError(null);
                  }}
                  placeholder="초대할 이메일 주소"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      e.preventDefault();
                      submitInvite();
                    }
                  }}
                />
              </Field.Root>
              <Field.Root>
                <Field.Label>이름 (선택)</Field.Label>
                <TextInput
                  value={inviteName}
                  onValueChange={setInviteName}
                  placeholder="이름"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      e.preventDefault();
                      submitInvite();
                    }
                  }}
                />
              </Field.Root>
              <Field.Root>
                <Field.Label>역할</Field.Label>
                <SelectField
                  value={inviteRole}
                  onValueChange={(v) => setInviteRole(v as ManagerRole)}
                  options={ROLE_OPTIONS}
                  ariaLabel="역할 선택"
                />
                <Text typography="body3" className="mt-1 text-gray-500">
                  마스터: 관리자 관리 포함 전체 권한 · 관리자/콘텐츠매니저: 콘텐츠 등록·수정·삭제
                </Text>
              </Field.Root>
            </div>
          </Dialog.Body>
          <Dialog.Footer className="justify-end gap-2">
            <Button
              variant="outline"
              colorPalette="secondary"
              onClick={() => setInviteOpen(false)}
              disabled={inviting}
            >
              취소
            </Button>
            <Button variant="fill" colorPalette="primary" onClick={submitInvite} disabled={inviting}>
              {inviting ? <Spinner size="md" /> : '초대 보내기'}
            </Button>
          </Dialog.Footer>
        </Dialog.Popup>
      </Dialog.Root>

      {/* 비밀번호 초기화 모달 */}
      <Dialog.Root
        open={!!resetTarget}
        onOpenChange={(next) => {
          if (!next) setResetTarget(null);
        }}
      >
        <Dialog.Popup
          className="z-50 w-[520px] max-w-[92vw]"
          overlayElement={<Dialog.OverlayPrimitive className="z-40" />}
        >
          <Dialog.Header>
            <Dialog.Title>비밀번호 초기화</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            {resetTarget && (
              <div className="flex flex-col gap-4 py-2">
                <Text typography="body2" className="text-gray-600">
                  대상 계정: <strong className="text-gray-900">{resetTarget.email}</strong>
                  {resetTarget.name ? ` (${resetTarget.name})` : ''}
                </Text>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={resetMode === 'email' ? 'fill' : 'outline'}
                    colorPalette={resetMode === 'email' ? 'primary' : 'secondary'}
                    onClick={() => {
                      setResetMode('email');
                      setResetError(null);
                    }}
                  >
                    재설정 메일 발송
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={resetMode === 'link' ? 'fill' : 'outline'}
                    colorPalette={resetMode === 'link' ? 'primary' : 'secondary'}
                    onClick={() => {
                      setResetMode('link');
                      setResetError(null);
                    }}
                  >
                    링크 직접 발급
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={resetMode === 'password' ? 'fill' : 'outline'}
                    colorPalette={resetMode === 'password' ? 'primary' : 'secondary'}
                    onClick={() => {
                      setResetMode('password');
                      setResetError(null);
                    }}
                  >
                    임시 비밀번호 설정
                  </Button>
                </div>

                {resetError ? <Callout.Root colorPalette="danger">{resetError}</Callout.Root> : null}

                {resetMode === 'email' ? (
                  <div className="space-y-3">
                    <Text typography="body3" className="text-gray-500">
                      Supabase 인증 메일러를 통해 대상 계정의 이메일로 비밀번호 재설정 링크를 바로 발송합니다.
                    </Text>
                    {resetEmailSent && (
                      <Callout.Root colorPalette="success">{resetEmailSent}</Callout.Root>
                    )}
                  </div>
                ) : resetMode === 'link' ? (
                  <div className="space-y-3">
                    <Text typography="body3" className="text-gray-500">
                      이메일 발송 제한과 무관하게 즉시 사용할 수 있는 1회용 비밀번호 재설정 링크를 생성합니다.
                      생성된 링크를 복사해 해당 관리자에게 전달해 주세요.
                    </Text>
                    {resetLink && (
                      <div className="space-y-2 rounded-md border border-green-200 bg-green-50 p-3">
                        <Text typography="body3" className="font-medium text-green-800">
                          재설정 링크가 생성되었습니다 (1회용)
                        </Text>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            readOnly
                            value={resetLink}
                            aria-label="생성된 재설정 링크"
                            className="flex-1 rounded border border-green-300 bg-white px-2 py-1 text-xs text-gray-800"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            colorPalette="primary"
                            onClick={() => copyToClipboard(resetLink, 'link')}
                          >
                            <CopyOutlineIcon size={14} />
                            {copiedText === 'link' ? '복사됨' : '복사'}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <Field.Root>
                      <Field.Label>새 임시 비밀번호</Field.Label>
                      <div className="flex items-center gap-2">
                        <TextInput
                          value={resetPasswordInput}
                          onValueChange={setResetPasswordInput}
                          placeholder="영문·숫자 포함 8자 이상"
                          className="flex-1"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          colorPalette="secondary"
                          onClick={() => setResetPasswordInput(generateTempPassword())}
                        >
                          자동 생성
                        </Button>
                      </div>
                    </Field.Root>
                    {resetSavedPw && (
                      <div className="flex items-center justify-between gap-2 rounded-md border border-green-200 bg-green-50 p-3">
                        <Text typography="body3" className="font-medium text-green-800">
                          변경 완료: <code className="rounded bg-white px-1.5 py-0.5">{resetSavedPw}</code>
                        </Text>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          colorPalette="primary"
                          onClick={() => copyToClipboard(resetSavedPw, 'pw')}
                        >
                          <CopyOutlineIcon size={14} />
                          {copiedText === 'pw' ? '복사됨' : '복사'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </Dialog.Body>
          <Dialog.Footer className="justify-end gap-2">
            <Button
              variant="outline"
              colorPalette="secondary"
              onClick={() => setResetTarget(null)}
              disabled={resetBusy}
            >
              닫기
            </Button>
            <Button
              variant="fill"
              colorPalette="primary"
              onClick={submitResetPassword}
              disabled={resetBusy}
            >
              {resetBusy ? (
                <Spinner size="md" />
              ) : resetMode === 'email' ? (
                '재설정 메일 발송'
              ) : resetMode === 'link' ? (
                '링크 생성'
              ) : (
                '비밀번호 변경'
              )}
            </Button>
          </Dialog.Footer>
        </Dialog.Popup>
      </Dialog.Root>
    </MainLayout>
  );
}

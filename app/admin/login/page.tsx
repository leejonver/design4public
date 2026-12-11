// Design4Public CMS - 로그인 페이지

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Callout, Card, Field, Spinner, Text, TextInput } from '@vapor-ui/core';
import { LockOutlineIcon, MailOutlineIcon } from '@vapor-ui/icons';
import { useAuth } from '@/components/admin/AuthContext';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const validate = () => {
    const next: { email?: string; password?: string } = {};
    if (!email) next.email = '이메일을 입력해주세요.';
    else if (!EMAIL_RE.test(email)) next.email = '올바른 이메일 형식을 입력해주세요.';
    if (!password) next.password = '비밀번호를 입력해주세요.';
    else if (password.length < 6) next.password = '비밀번호는 6자 이상이어야 합니다.';
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    setError(null);
    if (!validate()) return;

    setLoading(true);
    try {
      await login(email, password);
      router.push('/admin/projects');
    } catch (err) {
      setError(err instanceof Error ? err.message : '로그인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async () => {
    setError(null);
    setForgotMessage(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setFieldErrors({ email: '이메일을 입력해주세요.' });
      return;
    }
    if (!EMAIL_RE.test(trimmed)) {
      setFieldErrors({ email: '올바른 이메일 형식을 입력해주세요.' });
      return;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      const res = await fetch('/api/admin/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.success) {
        setError(body.error || '재설정 메일 발송에 실패했습니다.');
      } else {
        setForgotMessage(
          body.message || '비밀번호 재설정 메일을 발송했습니다. 메일함을 확인해 주세요.',
        );
      }
    } catch {
      setError('요청 처리 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: 'login' | 'forgot') => {
    setMode(next);
    setError(null);
    setForgotMessage(null);
    setFieldErrors({});
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200 p-6">
      <Card.Root className="w-full max-w-[400px] rounded-xl shadow-2xl">
        <Card.Body className="p-10">
          {/* 로고 및 타이틀 */}
          <div className="mb-8 text-center">
            <Text typography="heading2" render={<h1 />} className="text-v-primary-100">
              Design4Public
            </Text>
            <Text typography="body1" render={<p />} className="mt-2 text-gray-500">
              {mode === 'login' ? '콘텐츠관리자 로그인' : '비밀번호 재설정'}
            </Text>
          </div>

          {/* 에러 / 성공 메시지 */}
          {error ? (
            <Callout.Root colorPalette="danger" className="mb-6">
              {error}
            </Callout.Root>
          ) : null}
          {forgotMessage ? (
            <Callout.Root colorPalette="success" className="mb-6">
              {forgotMessage}
            </Callout.Root>
          ) : null}

          {mode === 'login' ? (
            /* 로그인 폼 */
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmit();
              }}
              className="space-y-4"
              noValidate
            >
              <Field.Root>
                <Field.Label>이메일</Field.Label>
                <div className="relative">
                  <MailOutlineIcon
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-gray-400"
                  />
                  <TextInput
                    type="email"
                    value={email}
                    onValueChange={setEmail}
                    placeholder="이메일 주소"
                    autoComplete="email"
                    size="lg"
                    className="pl-9"
                  />
                </div>
                {fieldErrors.email ? (
                  <Field.Error match>{fieldErrors.email}</Field.Error>
                ) : null}
              </Field.Root>

              <Field.Root>
                <Field.Label>비밀번호</Field.Label>
                <div className="relative">
                  <LockOutlineIcon
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-gray-400"
                  />
                  <TextInput
                    type="password"
                    value={password}
                    onValueChange={setPassword}
                    placeholder="비밀번호"
                    autoComplete="current-password"
                    size="lg"
                    className="pl-9"
                  />
                </div>
                {fieldErrors.password ? (
                  <Field.Error match>{fieldErrors.password}</Field.Error>
                ) : null}
              </Field.Root>

              <Button
                type="submit"
                colorPalette="primary"
                size="lg"
                disabled={loading}
                className="w-full"
              >
                {loading ? <Spinner size="md" /> : null}
                {loading ? '로그인 중...' : '로그인'}
              </Button>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-sm text-gray-500 transition-colors hover:text-v-primary-100 hover:underline"
                >
                  비밀번호를 잊으셨나요?
                </button>
              </div>
            </form>
          ) : (
            /* 비밀번호 재설정 메일 요청 폼 */
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleForgotSubmit();
              }}
              className="space-y-4"
              noValidate
            >
              <Text typography="body2" render={<p />} className="text-gray-500">
                등록된 관리자 이메일을 입력하면 비밀번호 재설정 메일을 보내드립니다.
              </Text>

              <Field.Root>
                <Field.Label>이메일</Field.Label>
                <div className="relative">
                  <MailOutlineIcon
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-gray-400"
                  />
                  <TextInput
                    type="email"
                    value={email}
                    onValueChange={setEmail}
                    placeholder="이메일 주소"
                    autoComplete="email"
                    size="lg"
                    className="pl-9"
                  />
                </div>
                {fieldErrors.email ? (
                  <Field.Error match>{fieldErrors.email}</Field.Error>
                ) : null}
              </Field.Root>

              <Button
                type="submit"
                colorPalette="primary"
                size="lg"
                disabled={loading}
                className="w-full"
              >
                {loading ? <Spinner size="md" /> : null}
                {loading ? '발송 중...' : '재설정 메일 발송'}
              </Button>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-sm text-gray-500 transition-colors hover:text-v-primary-100 hover:underline"
                >
                  로그인으로 돌아가기
                </button>
              </div>
            </form>
          )}
        </Card.Body>
      </Card.Root>
    </div>
  );
}

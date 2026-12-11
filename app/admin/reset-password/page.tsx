// Design4Public CMS - 비밀번호 재설정 페이지 (복구 링크 착지 페이지)

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button, Callout, Card, Field, Spinner, Text, TextInput } from '@vapor-ui/core';
import { LockOutlineIcon } from '@vapor-ui/icons';
import { supabase } from '@/lib/supabase/browser';

const PASSWORD_RE = /^(?=.*[a-zA-Z])(?=.*\d).{8,}$/;

type Phase = 'verifying' | 'ready' | 'invalid' | 'saving' | 'done';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('verifying');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirm?: string }>({});

  useEffect(() => {
    let active = true;
    (async () => {
      const url = new URL(window.location.href);

      const code = url.searchParams.get('code');
      if (code) {
        const { error: cErr } = await supabase.auth.exchangeCodeForSession(code);
        if (!cErr && active) {
          window.history.replaceState(null, '', window.location.pathname);
          setPhase('ready');
          return;
        }
      }

      const tokenHash = url.searchParams.get('token_hash');
      if (tokenHash) {
        const { error: vErr } = await supabase.auth.verifyOtp({
          type: 'recovery',
          token_hash: tokenHash,
        });
        if (!vErr && active) {
          window.history.replaceState(null, '', window.location.pathname);
          setPhase('ready');
          return;
        }
      }

      const hash = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = hash.get('access_token');
      const refreshToken = hash.get('refresh_token');
      if (accessToken && refreshToken) {
        const { error: sErr } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (!sErr && active) {
          window.history.replaceState(null, '', window.location.pathname);
          setPhase('ready');
          return;
        }
      }

      const { data } = await supabase.auth.getSession();
      if (data.session && active) {
        setPhase('ready');
        return;
      }

      if (active) setPhase('invalid');
    })();
    return () => {
      active = false;
    };
  }, []);

  const validate = () => {
    const next: { password?: string; confirm?: string } = {};
    if (!password) next.password = '새 비밀번호를 입력해주세요.';
    else if (password.length < 8) next.password = '비밀번호는 8자 이상이어야 합니다.';
    else if (!PASSWORD_RE.test(password))
      next.password = '비밀번호는 영문과 숫자를 포함해야 합니다.';
    if (!confirm) next.confirm = '비밀번호 확인을 입력해주세요.';
    else if (password !== confirm) next.confirm = '비밀번호가 일치하지 않습니다.';
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    setError(null);
    if (!validate()) return;
    setPhase('saving');
    try {
      const { error: updErr } = await supabase.auth.updateUser({ password });
      if (updErr) throw new Error(updErr.message || '비밀번호 변경에 실패했습니다.');
      setPhase('done');
      setTimeout(() => {
        router.push('/admin/projects');
      }, 1200);
    } catch (e) {
      setError(e instanceof Error ? e.message : '오류가 발생했습니다.');
      setPhase('ready');
    }
  };

  if (phase === 'verifying') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200 p-6">
        <Spinner size="lg" />
      </div>
    );
  }

  if (phase === 'invalid') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200 p-6">
        <Card.Root className="w-full max-w-[450px] rounded-xl shadow-2xl">
          <Card.Body className="p-10 text-center">
            <Text typography="heading3" render={<h2 />} className="text-gray-900">
              유효하지 않은 재설정 링크
            </Text>
            <Text typography="body1" render={<p />} className="mt-4 text-gray-500">
              비밀번호 재설정 링크가 만료되었거나 이미 사용되었습니다. 로그인 페이지에서 재설정 메일을 다시 요청하거나 마스터 관리자에게 문의해 주세요.
            </Text>
            <Link href="/admin/login" className="mt-8 inline-block text-v-primary-100 hover:underline">
              로그인 페이지로 이동
            </Link>
          </Card.Body>
        </Card.Root>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200 p-6">
        <Card.Root className="w-full max-w-[420px] rounded-xl shadow-2xl">
          <Card.Body className="p-10 text-center">
            <Text typography="heading3" render={<h2 />} className="text-gray-900">
              비밀번호가 변경되었습니다
            </Text>
            <Text typography="body1" render={<p />} className="mt-3 text-gray-500">
              잠시 후 관리자 페이지로 이동합니다.
            </Text>
          </Card.Body>
        </Card.Root>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200 p-6">
      <Card.Root className="w-full max-w-[420px] rounded-xl shadow-2xl">
        <Card.Body className="p-10">
          <div className="mb-8 text-center">
            <Text typography="heading2" render={<h1 />} className="text-v-primary-100">
              Design4Public
            </Text>
            <Text typography="body1" render={<p />} className="mt-2 text-gray-500">
              새 비밀번호 설정
            </Text>
          </div>

          {error ? (
            <Callout.Root colorPalette="danger" className="mb-6">
              {error}
            </Callout.Root>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit();
            }}
            className="space-y-4"
            noValidate
          >
            <Field.Root>
              <Field.Label>새 비밀번호</Field.Label>
              <div className="relative">
                <LockOutlineIcon
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-gray-400"
                />
                <TextInput
                  type="password"
                  value={password}
                  onValueChange={setPassword}
                  placeholder="영문·숫자 포함 8자 이상"
                  autoComplete="new-password"
                  size="lg"
                  className="pl-9"
                />
              </div>
              {fieldErrors.password ? <Field.Error match>{fieldErrors.password}</Field.Error> : null}
            </Field.Root>

            <Field.Root>
              <Field.Label>새 비밀번호 확인</Field.Label>
              <div className="relative">
                <LockOutlineIcon
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-gray-400"
                />
                <TextInput
                  type="password"
                  value={confirm}
                  onValueChange={setConfirm}
                  placeholder="비밀번호 확인"
                  autoComplete="new-password"
                  size="lg"
                  className="pl-9"
                />
              </div>
              {fieldErrors.confirm ? <Field.Error match>{fieldErrors.confirm}</Field.Error> : null}
            </Field.Root>

            <Button
              type="submit"
              colorPalette="primary"
              variant="fill"
              size="lg"
              className="mt-2 w-full"
              disabled={phase === 'saving'}
            >
              {phase === 'saving' ? <Spinner size="md" /> : '비밀번호 변경 완료'}
            </Button>
          </form>
        </Card.Body>
      </Card.Root>
    </div>
  );
}

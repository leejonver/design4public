import { vi } from "vitest";
/**
 * Sidebar 컴포넌트 테스트
 * Phase 1: 컴포넌트 단위 테스트
 */

import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import Sidebar from '@/components/admin/Sidebar'

// Next.js 라우터 모킹
vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => '/projects'),
  useRouter: vi.fn(() => ({
    push: vi.fn(),
  })),
}))

// AuthContext 모킹
vi.mock('@/components/admin/AuthContext', () => ({
  useAuth: vi.fn(() => ({
    user: {
      email: 'test@test.com',
      name: 'Test User',
      role: 'admin',
    },
    logout: vi.fn(),
  })),
}))

describe('Sidebar Component', () => {
  it('사이드바가 렌더링되어야 합니다', () => {
    render(<Sidebar collapsed={false} onToggle={() => {}} />)

    expect(screen.getByText(/design4public/i)).toBeInTheDocument()
    expect(screen.getByText('콘텐츠관리자')).toBeInTheDocument()
  })

  it('모든 메뉴 항목이 표시되어야 합니다', () => {
    render(<Sidebar collapsed={false} onToggle={() => {}} />)

    expect(screen.getByText('프로젝트')).toBeInTheDocument()
    expect(screen.getByText('아이템')).toBeInTheDocument()
    expect(screen.getByText('브랜드')).toBeInTheDocument()
    expect(screen.getByText('마감재')).toBeInTheDocument()
    expect(screen.getByText('사진')).toBeInTheDocument()
    expect(screen.getByText('카테고리 설정')).toBeInTheDocument()
  })

  it('사용자 정보가 표시되어야 합니다', () => {
    render(<Sidebar collapsed={false} onToggle={() => {}} />)

    expect(screen.getByText('Test User')).toBeInTheDocument()
    expect(screen.queryByText('test@test.com')).not.toBeInTheDocument()
  })

  it('로그아웃 버튼이 표시되어야 합니다', () => {
    render(<Sidebar collapsed={false} onToggle={() => {}} />)

    expect(screen.getByText('로그아웃')).toBeInTheDocument()
  })
})

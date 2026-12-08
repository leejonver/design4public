import { act, fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { ProjectMasthead } from "@/components/site/project-masthead";
import type { ProjectDetail } from "@/lib/types";

vi.mock("@/components/site/contact-modal", () => ({ ContactButton: () => null }));
const project: ProjectDetail = {
  id: "1", slug: "test", title: "Test", description: null, year: null,
  area: null, location: null, client: null, inquiryUrl: null, coverImage: null,
  categories: [], imageCount: 2, updatedAt: "", items: [],
  gallery: [
    { id: "a", url: "/a.jpg", alt: null, title: null },
    { id: "b", url: "/b.jpg", alt: null, title: null },
  ],
};

it("uses the active photo's natural ratio, including portrait photos and wraparound", async () => {
  const { container } = render(<ProjectMasthead project={project} />);
  const stage = container.querySelector('.d4p-pmast') as HTMLElement;
  const images = container.querySelectorAll('img');
  await act(async () => {
    [[1800, 1200], [900, 1600]].forEach(([width, height], index) => {
      Object.defineProperties(images[index], { naturalWidth: { value: width }, naturalHeight: { value: height } });
      fireEvent.load(images[index]);
    });
  });
  expect(stage.style.getPropertyValue('--pmast-ratio')).toBe('1.5');
  fireEvent.click(screen.getByRole('button', { name: '다음 사진' }));
  expect(stage.style.getPropertyValue('--pmast-ratio')).toBe('0.5625');
  fireEvent.click(screen.getByRole('button', { name: '다음 사진' }));
  expect(stage.style.getPropertyValue('--pmast-ratio')).toBe('1.5');
  fireEvent.click(screen.getByRole('button', { name: '이전 사진' }));
  expect(stage.style.getPropertyValue('--pmast-ratio')).toBe('0.5625');
});

it("keeps a usable placeholder when there are no photos", () => {
  render(<ProjectMasthead project={{ ...project, gallery: [] }} />);
  expect(screen.getByText('T')).toBeVisible();
  expect(screen.queryByRole('button', { name: '다음 사진' })).not.toBeInTheDocument();
});

it("describes project photos using authored text before the project fallback", () => {
  render(<ProjectMasthead project={{ ...project, gallery: [
    { ...project.gallery[0], alt: "라운지 테이블과 의자" },
    { ...project.gallery[1], alt: "  " },
  ] }} />);
  expect(screen.getByRole('img', { name: '라운지 테이블과 의자' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Test 사진 2' })).toBeInTheDocument();
});

it("shows only the active photo's linked items and leaves the area blank when none are linked", () => {
  const withPhotoItems: ProjectDetail = {
    ...project,
    gallery: [
      {
        id: "a", url: "/a.jpg", alt: null, title: null,
        items: [{
          id: "i1", slug: "sofa-1", name: "라운지 소파", productCode: "SF01",
          description: null, naraUrl: null, image: null,
          brandName: "디자인포퍼블릭", brandNameEn: null, brandSlug: "d4p",
          categories: ["Sofa"], updatedAt: "",
        }],
      },
      { id: "b", url: "/b.jpg", alt: null, title: null, items: [] },
    ],
  };

  render(<ProjectMasthead project={withPhotoItems} />);
  expect(screen.getByRole('heading', { level: 2, name: '이 공간에 사용된 가구' })).toBeVisible();
  expect(screen.getByText('라운지 소파')).toBeVisible();

  // Clicking the second thumbnail switches to a photo with no tagged items → section stays blank
  fireEvent.click(screen.getByRole('button', { name: 'Test 썸네일 2' }));
  expect(screen.queryByRole('heading', { level: 2, name: '이 공간에 사용된 가구' })).not.toBeInTheDocument();
  expect(screen.queryByText('라운지 소파')).not.toBeInTheDocument();
  expect(screen.queryByText(/연결된 아이템이 없습니다/)).not.toBeInTheDocument();
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MaterialsView } from "@/app/(site)/materials/materials-view";
import type { MaterialSummary } from "@/lib/types";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams(),
}));

const materials: MaterialSummary[] = [
  {
    id: "m1",
    slug: "wwp",
    name: "웜월넛",
    code: "WWP",
    categoryId: "c1",
    categoryName: "라미네이트",
    imageUrl: null,
    description: "내구성이 뛰어난 라미네이트",
    order: 0,
    createdAt: "2026-10-01T00:00:00Z",
    updatedAt: "2026-10-01T00:00:00Z",
    items: [
      {
        id: "i1",
        slug: "desk-1200",
        name: "덕트형 데스크(1인) 1200",
        productCode: "GC1211MWP",
        description: null,
        naraUrl: null,
        image: null,
        brandName: "디자인포퍼블릭",
        brandNameEn: null,
        brandSlug: "d4p",
        categories: ["Desk"],
        updatedAt: "",
      },
    ],
  },
  {
    id: "m2",
    slug: "n206",
    name: "차콜 패브릭",
    code: "N206",
    categoryId: "c2",
    categoryName: "패브릭",
    imageUrl: null,
    description: null,
    order: 1,
    createdAt: "2026-11-01T00:00:00Z",
    updatedAt: "2026-11-01T00:00:00Z",
    items: [],
  },
];

describe("MaterialsView", () => {
  it("filters by category and opens detail popup modal with linked items", () => {
    render(<MaterialsView materials={materials} categories={["패브릭", "라미네이트"]} count={2} />);

    expect(screen.getByRole("button", { name: /WWP/ })).toBeVisible();
    expect(screen.getByRole("button", { name: /N206/ })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "라미네이트" }));
    expect(screen.getByRole("button", { name: /WWP/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: /N206/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /WWP/ }));
    const dialog = screen.getByRole("dialog", { name: "WWP 마감재 상세" });
    expect(dialog).toBeVisible();
    expect(screen.getByText("덕트형 데스크(1인) 1200")).toBeVisible();
    expect(screen.getByText("GC1211MWP")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

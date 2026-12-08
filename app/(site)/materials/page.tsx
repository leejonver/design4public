import type { Metadata } from "next";
import { fetchCategories, fetchMaterials } from "@/lib/api";
import { createPageMetadata } from "@/lib/seo";
import { MaterialsView } from "./materials-view";

export const revalidate = 3600;

export const metadata: Metadata = createPageMetadata({
  title: "마감재 · 오피스 가구 소재 및 색상",
  description: "패브릭, 인조가죽, 천연가죽, 라미네이트, 무늬목 등 오피스 가구 마감재와 적용 제품을 살펴보세요.",
  path: "/materials",
});

export default async function MaterialsPage() {
  const [materials, categories] = await Promise.all([
    fetchMaterials(),
    fetchCategories("material"),
  ]);

  return (
    <MaterialsView
      materials={materials}
      categories={categories.map((c) => c.name)}
      count={materials.length}
    />
  );
}

"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Container, Overline } from "@/components/site/primitives";
import { PageHero } from "@/components/site/page-chrome";
import { FilterChip } from "@/components/site/ui";
import type { MaterialSummary } from "@/lib/types";

const SWATCH_SIZES = "(max-width:640px) 33vw, (max-width:1024px) 20vw, 14vw";

function MaterialDetailModal({
  material,
  onClose,
}: {
  material: MaterialSummary;
  onClose: () => void;
}) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const primaryTitle = material.code || material.name;
  const secondaryName =
    material.code && material.code.toLowerCase() !== material.name.toLowerCase()
      ? material.name
      : null;

  return (
    <div
      className="d4p-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${primaryTitle} 마감재 상세`}
      onClick={onClose}
    >
      <div className="d4p-material-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="d4p-material-modal-close"
          onClick={onClose}
          aria-label="닫기"
        >
          <X size={20} strokeWidth={1.5} />
        </button>

        <div className="d4p-material-modal-top">
          <div className="d4p-material-modal-swatch">
            {material.imageUrl ? (
              <Image
                src={material.imageUrl}
                alt={material.name}
                fill
                sizes="(max-width:640px) 85vw, 340px"
                style={{ objectFit: "cover" }}
              />
            ) : (
              <span className="d4p-material-fallback">
                {(material.code || material.name).slice(0, 4)}
              </span>
            )}
          </div>

          <div className="d4p-material-modal-info">
            {material.categoryName && <Overline>{material.categoryName}</Overline>}
            <h2 className="d4p-material-modal-title">{primaryTitle}</h2>
            {secondaryName && <p className="d4p-material-modal-subtitle">{secondaryName}</p>}
            {material.description && (
              <p className="d4p-material-modal-desc">{material.description}</p>
            )}
          </div>
        </div>

        <div className="d4p-material-modal-items">
          <div className="d4p-material-modal-items-head">
            <Overline>Applied Items</Overline>
            <h3>적용 아이템 ({material.items.length})</h3>
          </div>

          {material.items.length > 0 ? (
            <div className="d4p-material-item-grid">
              {material.items.map((item) => (
                <Link
                  key={item.id}
                  href={`/items/${item.slug}`}
                  className="d4p-material-item-card"
                  onClick={onClose}
                >
                  <div className="d4p-material-item-thumb">
                    {item.image ? (
                      <Image
                        src={item.image}
                        alt={item.name}
                        fill
                        sizes="160px"
                        style={{ objectFit: "contain", padding: 8 }}
                      />
                    ) : (
                      <span>{item.name.charAt(0)}</span>
                    )}
                  </div>
                  <div className="d4p-material-item-meta">
                    {item.brandName && <span className="d4p-material-item-brand">{item.brandName}</span>}
                    <span className="d4p-material-item-name">{item.name}</span>
                    {item.productCode && (
                      <span className="d4p-material-item-code">{item.productCode}</span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="d4p-material-empty-items">아직 연결된 적용 아이템이 없습니다.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function MaterialsListView({
  materials,
  categories,
  count,
  initialSlug,
}: {
  materials: MaterialSummary[];
  categories: string[];
  count: number;
  initialSlug?: string;
}) {
  const router = useRouter();
  const [category, setCategory] = useState("전체");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"latest" | "name">("name");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(initialSlug ?? null);

  useEffect(() => {
    setSelectedSlug(initialSlug ?? null);
  }, [initialSlug]);

  const categoryList = useMemo(() => {
    const extras = materials
      .map((m) => m.categoryName)
      .filter((name): name is string => typeof name === "string" && name.length > 0 && !categories.includes(name));
    const merged = [...categories, ...new Set(extras)];
    // Keep "기타" at the end of the category list (matching standard Korean catalog UX).
    const named = merged.filter((name) => name !== "기타");
    const others = merged.filter((name) => name === "기타");
    return ["전체", ...named, ...others];
  }, [categories, materials]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = materials.filter((m) => {
      if (category !== "전체" && m.categoryName !== category) return false;
      if (!q) return true;
      const hay = [
        m.code,
        m.name,
        m.description,
        m.categoryName,
        ...m.items.flatMap((it) => [it.name, it.productCode, it.brandName]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    const sorted = [...list];
    if (sort === "latest") {
      sorted.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } else {
      sorted.sort((a, b) => {
        if (a.order !== b.order) return a.order - b.order;
        return (a.code || a.name).localeCompare(b.code || b.name, "ko");
      });
    }
    return sorted;
  }, [materials, category, search, sort]);

  const selectedMaterial = useMemo(
    () => (selectedSlug ? materials.find((m) => m.slug === selectedSlug) ?? null : null),
    [materials, selectedSlug],
  );

  const openModal = (material: MaterialSummary) => {
    setSelectedSlug(material.slug);
    router.replace(`/materials?material=${encodeURIComponent(material.slug)}`, { scroll: false });
  };

  const closeModal = () => {
    setSelectedSlug(null);
    router.replace("/materials", { scroll: false });
  };

  return (
    <div>
      <PageHero
        breadcrumb={[{ label: "홈", href: "/" }, { label: "마감재" }]}
        title="MATERIALS"
        count={category === "전체" && !search.trim() ? count : filtered.length}
        lead="공공공간 오피스 가구에 적용되는 다양한 마감재와 색상을 확인해 보세요."
      />

      <Container style={{ padding: "var(--sp-6) var(--gutter) var(--sp-9)" }}>
        {/* Mobile collapsible filter bar */}
        <div className="d4p-materials-mobile-controls">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <button
              type="button"
              className="d4p-filter-chip"
              aria-expanded={filtersOpen}
              aria-controls="material-mobile-filters"
              onClick={() => setFiltersOpen((o) => !o)}
            >
              {filtersOpen ? "필터 접기" : "카테고리 필터"}
              {!filtersOpen && category !== "전체" && ` · ${category}`}
            </button>
            <label className="d4p-sort">
              <span>정렬</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as "latest" | "name")}
              >
                <option value="latest">신규순</option>
                <option value="name">이름순</option>
              </select>
            </label>
          </div>
          {filtersOpen && (
            <div id="material-mobile-filters" className="d4p-materials-mobile-panel">
              <div className="d4p-facet-row" role="group" aria-label="마감재 카테고리 필터">
                {categoryList.map((cat) => (
                  <FilterChip
                    key={cat}
                    selected={category === cat}
                    onClick={() => setCategory(cat)}
                  >
                    {cat}
                  </FilterChip>
                ))}
              </div>
              <div className="d4p-material-search-box">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="색상명, 코드, 제품명"
                  aria-label="마감재 검색"
                />
                <Search size={16} strokeWidth={1.5} />
              </div>
            </div>
          )}
        </div>

        <div className="d4p-materials-layout">
          {/* Desktop sidebar */}
          <aside className="d4p-materials-sidebar" aria-label="마감재 분류">
            <h2 className="d4p-materials-sidebar-title">Category</h2>
            <ul className="d4p-materials-cat-list">
              {categoryList.map((cat) => {
                const active = category === cat;
                return (
                  <li key={cat}>
                    <button
                      type="button"
                      className="d4p-materials-cat-btn"
                      data-active={active ? "1" : undefined}
                      aria-pressed={active}
                      onClick={() => setCategory(cat)}
                    >
                      {cat}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="d4p-material-search-box" style={{ marginTop: 20 }}>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="색상명, 코드, 제품명"
                aria-label="마감재 검색"
              />
              <Search size={16} strokeWidth={1.5} />
            </div>
          </aside>

          {/* Main grid */}
          <div className="d4p-materials-main">
            <div className="d4p-materials-toolbar">
              <span className="d4p-materials-count">총 {filtered.length}개</span>
              <div className="d4p-materials-sort-tabs" role="group" aria-label="정렬">
                <button
                  type="button"
                  data-active={sort === "latest" ? "1" : undefined}
                  aria-pressed={sort === "latest"}
                  onClick={() => setSort("latest")}
                >
                  신규순
                </button>
                <button
                  type="button"
                  data-active={sort === "name" ? "1" : undefined}
                  aria-pressed={sort === "name"}
                  onClick={() => setSort("name")}
                >
                  이름순
                </button>
              </div>
            </div>

            {filtered.length > 0 ? (
              <div className="d4p-materials-grid">
                {filtered.map((mat) => {
                  const title = mat.code || mat.name;
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      className="d4p-material-card"
                      onClick={() => openModal(mat)}
                    >
                      <div className="d4p-material-swatch">
                        {mat.imageUrl ? (
                          <Image
                            src={mat.imageUrl}
                            alt={mat.name}
                            fill
                            sizes={SWATCH_SIZES}
                            style={{ objectFit: "cover" }}
                          />
                        ) : (
                          <span className="d4p-material-fallback">
                            {title.slice(0, 4)}
                          </span>
                        )}
                      </div>
                      <div className="d4p-material-card-meta">
                        <span className="d4p-material-card-title">{title}</span>
                        {mat.code && mat.code.toLowerCase() !== mat.name.toLowerCase() && (
                          <span className="d4p-material-card-name">{mat.name}</span>
                        )}
                        {mat.categoryName && (
                          <span className="d4p-material-card-cat">{mat.categoryName}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p role="status" className="d4p-materials-empty">
                {materials.length === 0
                  ? "등록된 마감재가 없습니다."
                  : "선택한 조건에 맞는 마감재가 없습니다."}
              </p>
            )}
          </div>
        </div>
      </Container>

      {selectedMaterial && (
        <MaterialDetailModal material={selectedMaterial} onClose={closeModal} />
      )}
    </div>
  );
}

function MaterialsViewInner(props: {
  materials: MaterialSummary[];
  categories: string[];
  count: number;
}) {
  const searchParams = useSearchParams();
  const initialSlug = searchParams.get("material")?.trim() || undefined;
  return <MaterialsListView {...props} initialSlug={initialSlug} />;
}

export function MaterialsView(props: {
  materials: MaterialSummary[];
  categories: string[];
  count: number;
}) {
  return (
    <Suspense fallback={<MaterialsListView {...props} />}>
      <MaterialsViewInner {...props} />
    </Suspense>
  );
}

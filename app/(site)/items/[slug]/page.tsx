import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Mail } from "lucide-react";
import { fetchItemBySlug } from "@/lib/api";
import type { ItemDetail } from "@/lib/types";
import { JsonLd } from "@/components/json-ld";
import { createPageMetadata, productSchema, breadcrumbSchema, jsonLdGraph } from "@/lib/seo";
import { Container, Overline } from "@/components/site/primitives";
import { Breadcrumb } from "@/components/site/page-chrome";
import { StickyTitle } from "@/components/site/sticky-title";
import { DetailHero } from "@/components/site/gallery";
import { ButtonLink } from "@/components/site/ui";
import { ContactButton } from "@/components/site/contact-modal";
import { ProjectCard } from "@/components/site/cards";

export const revalidate = 3600;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item: ItemDetail | null = await fetchItemBySlug(slug);
  if (!item) return {};
  return createPageMetadata({
    title: item.name,
    description:
      item.description ??
      `${item.brandName ? `${item.brandName} ` : ""}${item.name} 오피스 가구 아이템 정보와 사양입니다.`,
    path: `/items/${slug}`,
    images: [item.image, ...item.gallery.map((g) => g.url)],
    type: "article",
  });
}

export default async function ItemDetailPage({ params }: Props) {
  const { slug } = await params;
  const item: ItemDetail | null = await fetchItemBySlug(slug);
  if (!item) notFound();

  const jsonLd = jsonLdGraph([
    productSchema({
      name: item.name,
      description: item.description,
      images: [item.image, ...item.gallery.map((g) => g.url)],
      brand: item.brandName ?? item.brandNameEn,
      path: `/items/${item.slug}`,
    }),
    breadcrumbSchema([
      { name: "홈", path: "/" },
      { name: "아이템", path: "/items" },
      { name: item.name, path: `/items/${item.slug}` },
    ]),
  ]);

  const brandLabel = item.brandName ?? item.brandNameEn;
  const categoriesLabel = item.categories.join(" · ");
  const stickyMeta = [brandLabel, categoriesLabel].filter(Boolean).join(" · ");

  return (
    <div>
      <JsonLd data={jsonLd} />
      <StickyTitle
        title={item.name}
        meta={stickyMeta || undefined}
        threshold={300}
        actions={
          <ContactButton size="sm">문의하기</ContactButton>
        }
      />

      <Container style={{ padding: "var(--sp-5) var(--gutter) var(--sp-9)" }}>
        <div style={{ marginBottom: "var(--sp-5)" }}>
          <Breadcrumb
            items={[
              { label: "홈", href: "/" },
              { label: "아이템", href: "/items" },
              { label: item.name },
            ]}
          />
        </div>

        <div className="d4p-detail-split d4p-item-detail" style={{ alignItems: "start", gap: "var(--sp-8)" }}>
          <div className="d4p-item-media">
            <DetailHero images={item.gallery} ratio="1 / 1" />
          </div>

          <div>
            {brandLabel &&
              (item.brandSlug ? (
                <Link href={`/brands/${item.brandSlug}`}>
                  <Overline>{brandLabel}</Overline>
                </Link>
              ) : (
                <Overline>{brandLabel}</Overline>
              ))}
            <h1
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 600,
                fontSize: "var(--fs-h3)",
                letterSpacing: "-0.02em",
                color: "var(--ink-900)",
                margin: "12px 0 0",
              }}
            >
              {item.name}
            </h1>
            {categoriesLabel && (
              <p
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "var(--fs-body)",
                  color: "var(--ink-500)",
                  margin: "10px 0 0",
                }}
              >
                {categoriesLabel}
              </p>
            )}
            {item.productCode && (
              <p
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "var(--fs-sm)",
                  fontWeight: 600,
                  letterSpacing: "0.06em",
                  color: "var(--ink-500)",
                  margin: "8px 0 0",
                }}
              >
                제품코드 · <span style={{ color: "var(--ink-900)" }}>{item.productCode}</span>
              </p>
            )}

            <div style={{ display: "flex", gap: 10, margin: "24px 0 28px", flexWrap: "wrap" }}>
              <ContactButton variant="primary" iconLeft={<Mail size={16} strokeWidth={1.5} />}>
                문의하기
              </ContactButton>
              {item.naraUrl && (
                <ButtonLink
                  variant="secondary"
                  href={item.naraUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  iconRight={<ExternalLink size={16} strokeWidth={1.5} />}
                >
                  나라장터에서 보기
                </ButtonLink>
              )}
              {item.naraUrl && (
                <span className="d4p-nara-pc-note">나라장터 상품 페이지는 PC에서 확인 가능</span>
              )}
            </div>

            {item.description && (
              <p
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "var(--fs-body)",
                  lineHeight: 1.7,
                  color: "var(--ink-700)",
                  margin: 0,
                  whiteSpace: "pre-wrap",
                }}
              >
                {item.description}
              </p>
            )}

            {item.materials && item.materials.length > 0 && (
              <div
                style={{
                  marginTop: "var(--sp-6)",
                  paddingTop: "var(--sp-5)",
                  borderTop: "1px solid var(--border-hair)",
                }}
              >
                <Overline>Materials</Overline>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 10,
                    marginTop: 12,
                  }}
                >
                  {item.materials.map((mat) => (
                    <Link
                      key={mat.id}
                      href={`/materials?material=${encodeURIComponent(mat.slug)}`}
                      className="d4p-item-material-chip"
                    >
                      <span className="d4p-item-material-swatch">
                        {mat.imageUrl ? (
                          <Image src={mat.imageUrl} alt={mat.name} fill sizes="32px" style={{ objectFit: "cover" }} />
                        ) : (
                          <span>{(mat.code || mat.name).slice(0, 2)}</span>
                        )}
                      </span>
                      <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                        <span style={{ fontSize: "var(--fs-sm)", fontWeight: 600, color: "var(--ink-900)", lineHeight: 1.2 }}>
                          {mat.code || mat.name}
                        </span>
                        {mat.categoryName && (
                          <span style={{ fontSize: "var(--fs-xs)", color: "var(--ink-400)", lineHeight: 1.2 }}>
                            {mat.categoryName}
                          </span>
                        )}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {item.projects.length > 0 && (
          <div
            style={{
              marginTop: "var(--sp-8)",
              borderTop: "1px solid var(--border-hair)",
              paddingTop: "var(--sp-7)",
            }}
          >
            <Overline>Used in projects</Overline>
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 600,
                fontSize: "var(--fs-h4)",
                margin: "8px 0 22px",
                color: "var(--ink-900)",
              }}
            >
              도입 프로젝트
            </h2>
            <div className="d4p-grid-3">
              {item.projects.map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
            </div>
          </div>
        )}
      </Container>
    </div>
  );
}

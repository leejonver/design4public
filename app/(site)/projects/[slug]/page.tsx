import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchProjectBySlug } from "@/lib/api";
import { Container } from "@/components/site/primitives";
import { Breadcrumb } from "@/components/site/page-chrome";
import { StickyTitle } from "@/components/site/sticky-title";
import { ProjectMasthead } from "@/components/site/project-masthead";
import { ContactButton } from "@/components/site/contact-modal";
import { JsonLd } from "@/components/json-ld";
import {
  createPageMetadata, compactText, truncateDescription,
  articleSchema, imageObjectSchema, breadcrumbSchema, jsonLdGraph,
} from "@/lib/seo";

export const revalidate = 3600;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const project = await fetchProjectBySlug(slug);
  if (!project) return {};

  const description = truncateDescription(
    compactText(project.description, `${project.title} 공공조달 가구 납품 프로젝트 사례입니다.`)
  );

  return createPageMetadata({
    title: project.title,
    description,
    path: `/projects/${project.slug}`,
    images: [project.coverImage, project.gallery[0]?.url],
    type: "article",
  });
}

export default async function ProjectDetailPage({ params }: Props) {
  const { slug } = await params;
  const project = await fetchProjectBySlug(slug);
  if (!project) notFound();

  const galleryUrls = project.gallery.map((g) => g.url);
  const jsonLd = jsonLdGraph([
    articleSchema({
      headline: project.title,
      description: project.description,
      images: [project.coverImage, ...galleryUrls],
      dateModified: project.updatedAt,
      path: `/projects/${project.slug}`,
    }),
    ...project.gallery.map((g) =>
      imageObjectSchema({ url: g.url, caption: g.title ?? g.alt, description: null })
    ),
    breadcrumbSchema([
      { name: "홈", path: "/" },
      { name: "프로젝트", path: "/projects" },
      { name: project.title, path: `/projects/${project.slug}` },
    ]),
  ]);

  const meta = [...project.categories, project.year, project.location]
    .filter(Boolean)
    .join(" · ");

  return (
    <Container className="d4p-project-detail" style={{ padding: "var(--sp-5) var(--gutter) var(--sp-9)" }}>
      <JsonLd data={jsonLd} />
      <div style={{ marginBottom: "var(--sp-5)" }}>
        <Breadcrumb
          items={[
            { label: "홈", href: "/" },
            { label: "프로젝트", href: "/projects" },
            { label: project.title },
          ]}
        />
      </div>

      <StickyTitle
        title={project.title}
        meta={meta}
        threshold={360}
        actions={
          <ContactButton size="sm" projectSlug={project.slug}>
            문의하기
          </ContactButton>
        }
      />

      <ProjectMasthead project={project} />
    </Container>
  );
}

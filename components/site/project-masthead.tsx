"use client";

import { useState, useCallback, useEffect, useRef, type CSSProperties } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Mail, X } from "lucide-react";
import { Overline } from "@/components/site/primitives";
import { ButtonLink } from "@/components/site/ui";
import { ContactButton } from "@/components/site/contact-modal";
import { ItemCard } from "@/components/site/cards";
import type { ProjectDetail } from "@/lib/types";

export function ProjectMasthead({ project }: { project: ProjectDetail }) {
  const gallery = project.gallery;
  const imgs = gallery.length ? gallery.map((g) => g.url) : [project.coverImage];

  const [i, setI] = useState(0);
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const thumbsRailRef = useRef<HTMLDivElement>(null);

  const go = useCallback(
    (d: number) => setI((v) => (v + d + imgs.length) % imgs.length),
    [imgs.length],
  );

  // Keep the active thumbnail centered in the horizontal strip when changing photos.
  useEffect(() => {
    const rail = thumbsRailRef.current;
    if (!rail) return;
    const activeBtn = rail.querySelector<HTMLElement>('[data-active="1"]');
    if (activeBtn && typeof activeBtn.scrollIntoView === "function") {
      activeBtn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  }, [i]);

  // Lightbox keyboard navigation and scroll lock.
  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [lightboxOpen, go]);

  const scrollThumbs = (dir: -1 | 1) => {
    const rail = thumbsRailRef.current;
    if (!rail) return;
    const step = Math.max(240, rail.clientWidth * 0.8);
    if (typeof rail.scrollBy === "function") {
      rail.scrollBy({ left: dir * step, behavior: "smooth" });
    } else {
      rail.scrollLeft += dir * step;
    }
  };

  const overline = [...project.categories, project.year].filter(Boolean).join(" · ");
  const area = project.area != null ? `${project.area.toLocaleString()}㎡` : null;
  const rawFacts: [string, string | null][] = [
    ["위치", project.location],
    ["면적", area],
    ["분류", project.categories.join(" · ") || null],
  ];
  const facts = rawFacts.filter((f): f is [string, string] => Boolean(f[1]));

  const activePhoto = gallery[i] ?? null;
  const activeItems = activePhoto?.items ?? [];
  const activeUrl = imgs[i] ?? null;

  return (
    <>
      <div
        className="d4p-pmast"
        style={{ "--pmast-ratio": ratios[imgs[i] ?? ""] ?? 3 / 2 } as CSSProperties}
      >
        <div className="d4p-pmast-panel">
          <Overline>{overline}</Overline>
          <h1 className="d4p-pmast-title">{project.title}</h1>
          {project.client && (
            <div
              style={{
                fontFamily: "var(--font-sans)",
                fontSize: "var(--fs-body)",
                color: "var(--ink-500)",
                marginTop: 10,
              }}
            >
              발주 · {project.client}
            </div>
          )}
          {project.description && (
            <p
              style={{
                fontFamily: "var(--font-sans)",
                fontSize: "var(--fs-body)",
                lineHeight: 1.7,
                color: "var(--ink-700)",
                margin: "16px 0 0",
                whiteSpace: "pre-wrap",
                wordBreak: "keep-all",
              }}
            >
              {project.description}
            </p>
          )}
          <dl
            className="d4p-pmast-facts"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 16,
              marginTop: "var(--sp-5)",
              paddingTop: "var(--sp-5)",
              borderTop: "1px solid var(--border-hair)",
            }}
          >
            {facts.map(([l, v]) => (
              <div key={l}>
                <dt
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "var(--fs-label)",
                    fontWeight: 700,
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    color: "var(--ink-400)",
                  }}
                >
                  {l}
                </dt>
                <dd
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "var(--fs-body)",
                    fontWeight: 600,
                    color: "var(--ink-900)",
                    marginTop: 4,
                    marginLeft: 0,
                  }}
                >
                  {v}
                </dd>
              </div>
            ))}
          </dl>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: "var(--sp-6)", alignItems: "center" }}>
            <ContactButton
              variant="primary"
              iconLeft={<Mail size={16} strokeWidth={1.5} />}
              projectSlug={project.slug}
            >
              문의하기
            </ContactButton>
            {project.inquiryUrl && (
              <ButtonLink
                variant="secondary"
                href={project.inquiryUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                조달 정보 보기
              </ButtonLink>
            )}
          </div>
        </div>

        <div className="d4p-pmast-right">
          <div className="d4p-pmast-media">
            <div className="d4p-pmast-viewport">
              <div className="d4p-pmast-track" style={{ transform: `translateX(-${i * 100}%)` }}>
                {imgs.map((src, idx) => (
                  <div
                    key={gallery[idx]?.id ?? idx}
                    className="d4p-pmast-slide"
                    onClick={() => {
                      if (src) setLightboxOpen(true);
                    }}
                    style={{ cursor: src ? "zoom-in" : "default" }}
                  >
                    {src ? (
                      <Image
                        src={src}
                        alt={
                          gallery[idx]?.alt?.trim() ||
                          gallery[idx]?.title?.trim() ||
                          `${project.title} 사진 ${idx + 1}`
                        }
                        fill
                        sizes="(max-width:860px) 100vw, (min-width:2240px) 1792px, 70vw"
                        quality={90}
                        style={{ objectFit: "contain" }}
                        onLoad={(event) => {
                          const { naturalWidth, naturalHeight } = event.currentTarget;
                          if (naturalWidth && naturalHeight) {
                            setRatios((current) => ({ ...current, [src]: naturalWidth / naturalHeight }));
                          }
                        }}
                        priority={idx === 0}
                      />
                    ) : (
                      <div
                        style={{
                          width: "100%",
                          height: "100%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          background: "var(--sunken)",
                          color: "var(--ink-400)",
                          fontFamily: "var(--font-display)",
                          fontWeight: 600,
                          fontSize: "var(--fs-h3)",
                        }}
                      >
                        {project.title.charAt(0) || "DESIGN4PUBLIC"}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {imgs.length > 1 && (
              <div className="d4p-pmast-count">
                {String(i + 1).padStart(2, "0")}{" "}
                <span style={{ opacity: 0.5 }}>/ {String(imgs.length).padStart(2, "0")}</span>
              </div>
            )}

            {imgs.length > 1 && (
              <div className="d4p-pmast-nav">
                <button type="button" onClick={() => go(-1)} aria-label="이전 사진">
                  <ChevronLeft size={20} strokeWidth={1.5} />
                </button>
                <button type="button" onClick={() => go(1)} aria-label="다음 사진">
                  <ChevronRight size={20} strokeWidth={1.5} />
                </button>
              </div>
            )}
          </div>

          {gallery.length > 1 && (
            <div className="d4p-pmast-thumbs-wrap" aria-label="프로젝트 사진 목록">
              <button
                type="button"
                className="d4p-pmast-thumbs-arrow"
                onClick={() => scrollThumbs(-1)}
                aria-label="이전 썸네일"
              >
                <ChevronLeft size={16} strokeWidth={1.75} />
              </button>
              <div ref={thumbsRailRef} className="d4p-pmast-thumbs-rail">
                {gallery.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    className="d4p-pmast-thumb"
                    data-active={idx === i ? "1" : undefined}
                    aria-label={`${project.title} 썸네일 ${idx + 1}`}
                    aria-current={idx === i ? "true" : undefined}
                    onClick={() => setI(idx)}
                  >
                    <Image
                      src={photo.url}
                      alt=""
                      fill
                      sizes="180px"
                      style={{ objectFit: "cover" }}
                    />
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="d4p-pmast-thumbs-arrow"
                onClick={() => scrollThumbs(1)}
                aria-label="다음 썸네일"
              >
                <ChevronRight size={16} strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>
      </div>

      {activeItems.length > 0 && (
        <section className="d4p-pmast-items" aria-label="이 공간에 사용된 가구">
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              marginBottom: 22,
            }}
          >
            <div>
              <Overline>Featured Items</Overline>
              <h2
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 600,
                  fontSize: "var(--fs-h4)",
                  marginTop: 8,
                  color: "var(--ink-900)",
                }}
              >
                이 공간에 사용된 가구
              </h2>
            </div>
          </div>
          <div className="d4p-related-items">
            {activeItems.map((it) => (
              <ItemCard key={it.id} item={it} />
            ))}
          </div>
        </section>
      )}

      {lightboxOpen && activeUrl && (
        <div
          className="d4p-modal-backdrop"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="사진 보기"
        >
          <button
            type="button"
            className="d4p-nav-arrow"
            style={{ top: 20, right: 20, transform: "none" }}
            onClick={(e) => {
              e.stopPropagation();
              setLightboxOpen(false);
            }}
            aria-label="닫기"
          >
            <X size={20} strokeWidth={1.5} />
          </button>

          {imgs.length > 1 && (
            <>
              <button
                type="button"
                className="d4p-nav-arrow"
                style={{ left: 20 }}
                onClick={(e) => {
                  e.stopPropagation();
                  go(-1);
                }}
                aria-label="라이트박스 이전 사진"
              >
                <ChevronLeft size={20} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                className="d4p-nav-arrow"
                style={{ right: 20 }}
                onClick={(e) => {
                  e.stopPropagation();
                  go(1);
                }}
                aria-label="라이트박스 다음 사진"
              >
                <ChevronRight size={20} strokeWidth={1.5} />
              </button>
            </>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element -- dynamic-aspect lightbox preview */}
          <img
            src={activeUrl}
            alt={activePhoto?.alt ?? activePhoto?.title ?? project.title}
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: "90vw",
              maxHeight: "86vh",
              objectFit: "contain",
              borderRadius: "var(--radius-sm)",
            }}
          />

          <span className="d4p-photo-counter">
            {String(i + 1).padStart(2, "0")} / {String(imgs.length).padStart(2, "0")}
          </span>
        </div>
      )}
    </>
  );
}

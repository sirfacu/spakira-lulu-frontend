import { pageTitle } from "@/lib/page-title";
import { useEffect, useRef } from "react";
import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { requirePathAccess } from "@/lib/route-access";
import {
  AYUDA_PATH,
  getHelpFlujo,
  isHelpSlug,
  renderHelpMarkdown,
} from "@/lib/help-flujos";

export const Route = createFileRoute("/_authenticated/panel/ayuda/$slug")({
  beforeLoad: (ctx) => {
    requirePathAccess(AYUDA_PATH)(ctx);
    if (!isHelpSlug(ctx.params.slug)) {
      throw redirect({ to: AYUDA_PATH });
    }
  },
  head: ({ params }) => {
    const doc = getHelpFlujo(params.slug);
    const title = doc?.title ?? "Ayuda";
    return {
      meta: [
        { title: pageTitle(title) },
        { name: "description", content: doc?.summary ?? "Guía operativa del panel." },
      ],
    };
  },
  component: AyudaArticulo,
});

function AyudaArticulo() {
  const { slug } = Route.useParams();
  const doc = getHelpFlujo(slug);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
  }, [slug]);

  if (!doc) {
    return (
      <AppShell title="Ayuda">
        <p className="text-sm text-muted-foreground">Guía no encontrada.</p>
        <Link to={AYUDA_PATH} className="mt-3 inline-flex text-sm text-primary underline">
          Volver al índice
        </Link>
      </AppShell>
    );
  }

  return (
    <AppShell title="Ayuda" subtitle={doc.title}>
      <div className="space-y-4">
        <Link
          to={AYUDA_PATH}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Volver al índice
        </Link>
        <article className="prose prose-sm max-w-none rounded-2xl border border-border bg-card px-5 py-6 text-foreground prose-headings:font-display prose-a:text-primary">
          <h2
            ref={titleRef}
            tabIndex={-1}
            className="mt-0 scroll-mt-28 font-display text-xl font-semibold outline-none"
          >
            {doc.title}
          </h2>
          <p className="text-xs text-muted-foreground">docs/flujos/{doc.slug}.md</p>
          <div className="mt-4">{renderHelpMarkdown(doc.body)}</div>
        </article>
      </div>
    </AppShell>
  );
}

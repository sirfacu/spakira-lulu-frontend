import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Empty } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { sanitizePreviewHtml } from "@/lib/sanitize-html";
import { EmailTemplatesPanel } from "@/components/config-email-panels";

const SAMPLE_VARS: Record<string, string> = {
  negocio: "Spa Kira",
  sede: "Chía",
  cliente: "Andrés Carrillo",
  mascota: "Queen",
  habitacion: "Habitación 1",
  producto: "noche",
  fecha_inicio: "2026-12-10",
  fecha_fin: "2026-12-12",
  tarifa: "35000",
  plan: "Colegio 3 d/sem",
  modo_traslado: "Sin traslado",
  fecha_firma: "2026-12-09",
};

function renderTemplate(raw: string): string {
  let out = raw || "";
  for (const [k, v] of Object.entries(SAMPLE_VARS)) {
    out = out.split(`{{${k}}}`).join(v);
  }
  return out;
}

type Channel = "email" | "contract" | "consent";

type TemplateListItem = {
  channel: Channel;
  key: string;
  name: string;
  subject?: string | null;
  enabled?: boolean;
  module?: string;
  kind?: string;
  version?: number;
};

type DocDetail = {
  key: string;
  name: string;
  subject?: string | null;
  body_html: string;
  body_text: string;
  enabled: boolean;
  variables?: string[];
};

export function HotelPlantillas() {
  const [channel, setChannel] = useState<Channel>("contract");
  const [selected, setSelected] = useState<string>("");
  const qc = useQueryClient();

  const listQ = useQuery({
    queryKey: ["hotel-templates", channel],
    enabled: channel !== "email",
    queryFn: () =>
      api<{ items: TemplateListItem[]; variables: string[] }>(
        `/hotel/templates?channel=${channel}`,
      ),
  });

  const items = listQ.data?.items ?? [];
  const activeKey = selected || items[0]?.key || "";

  const detailPath =
    channel === "contract"
      ? `/hotel/templates/contract/${activeKey}`
      : `/hotel/templates/consent/${activeKey}`;

  const detailQ = useQuery({
    queryKey: ["hotel-template-detail", channel, activeKey],
    enabled: channel !== "email" && !!activeKey,
    queryFn: () => api<DocDetail>(detailPath),
  });

  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [html, setHtml] = useState("");
  const [text, setText] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const variables = listQ.data?.variables ?? detailQ.data?.variables ?? [];

  useEffect(() => {
    const d = detailQ.data;
    if (!d) return;
    setName(d.name || "");
    setSubject(d.subject || "");
    setHtml(d.body_html || "");
    setText(d.body_text || "");
    setEnabled(d.enabled !== false);
    setPreviewHtml(null);
  }, [detailQ.data]);

  const saveMut = useMutation({
    mutationFn: async () => {
      if (channel === "contract") {
        return api(detailPath, {
          method: "PUT",
          body: { name, subject, body_html: html, body_text: text, enabled },
        });
      }
      return api(detailPath, {
        method: "PUT",
        body: { name, body_html: html, body_text: text, enabled },
      });
    },
    onSuccess: async () => {
      toast.success("Plantilla guardada");
      await qc.invalidateQueries({ queryKey: ["hotel-templates"] });
      await qc.invalidateQueries({ queryKey: ["hotel-template-detail"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const insertVar = (v: string) => {
    const token = `{{${v}}}`;
    setHtml((h) => `${h}${h.endsWith("\n") || !h ? "" : "\n"}${token}`);
  };

  const showDraftPreview = () => {
    setPreviewHtml(renderTemplate(html));
  };

  const tabs: { id: Channel; label: string }[] = [
    { id: "email", label: "Correo" },
    { id: "contract", label: "Contratos" },
    { id: "consent", label: "Consentimientos" },
  ];

  return (
    <AppShell
      title="Plantillas"
      subtitle="Hotel · plantillas"
    >
      <div
        className="mb-4 flex flex-wrap gap-2"
        role="tablist"
        aria-label="Tipo de plantilla"
        onKeyDown={(e) => {
          const order = tabs.map((t) => t.id);
          const i = order.indexOf(channel);
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const next =
              e.key === "ArrowRight"
                ? order[(i + 1) % order.length]
                : order[(i - 1 + order.length) % order.length];
            setChannel(next);
            setSelected("");
            setPreviewHtml(null);
          }
        }}
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`hotel-tpl-tab-${t.id}`}
            aria-selected={channel === t.id}
            aria-controls={`hotel-tpl-panel-${t.id}`}
            tabIndex={channel === t.id ? 0 : -1}
            className={`rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              channel === t.id ? "bg-primary/15 text-primary" : "border bg-background"
            }`}
            onClick={() => {
              setChannel(t.id);
              setSelected("");
              setPreviewHtml(null);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {channel === "email" ? (
        <div
          id="hotel-tpl-panel-email"
          role="tabpanel"
          aria-labelledby="hotel-tpl-tab-email"
          className="rounded-xl border border-border bg-card p-4"
        >
          <EmailTemplatesPanel
            module="hotel"
            allowCreate={false}
            intro="Correos del módulo hotel. Mismo editor que Configuración → Correos."
          />
        </div>
      ) : (
        <div
          id={`hotel-tpl-panel-${channel}`}
          role="tabpanel"
          aria-labelledby={`hotel-tpl-tab-${channel}`}
          className="grid gap-4 lg:grid-cols-[14rem_1fr]"
        >
          <ul className="space-y-1 rounded-xl border bg-card p-2" aria-label="Lista de plantillas">
            {listQ.isLoading ? (
              <li className="px-2 py-1 text-sm text-muted-foreground">Cargando…</li>
            ) : !items.length ? (
              <li>
                <Empty message="Sin plantillas en este canal." />
              </li>
            ) : (
              items.map((it) => (
                <li key={it.key}>
                  <button
                    type="button"
                    className={`w-full rounded-lg px-2 py-2 text-left text-sm ${
                      activeKey === it.key ? "bg-primary/15 font-semibold text-primary" : "hover:bg-muted"
                    }`}
                    onClick={() => setSelected(it.key)}
                  >
                    {it.name}
                  </button>
                </li>
              ))
            )}
          </ul>

          <div className="space-y-3 rounded-xl border bg-card p-4">
            {!activeKey ? (
              <p className="text-sm text-muted-foreground">Elegí una plantilla.</p>
            ) : detailQ.isLoading ? (
              <p className="text-sm text-muted-foreground">Cargando…</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <Switch
                      checked={enabled}
                      onCheckedChange={setEnabled}
                      aria-label="Plantilla habilitada"
                    />
                    {enabled ? "Habilitada" : "Deshabilitada"}
                  </label>
                </div>
                <label className="block text-sm font-medium">
                  Nombre
                  <input
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                {channel === "contract" ? (
                  <label className="block text-sm font-medium">
                    Asunto / título
                    <input
                      className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                    />
                  </label>
                ) : null}
                {variables.length ? (
                  <div className="flex flex-wrap gap-1" aria-label="Variables">
                    {variables.map((v) => (
                      <button
                        key={v}
                        type="button"
                        className="rounded-md border bg-background px-2 py-0.5 font-mono text-xs hover:bg-muted"
                        onClick={() => insertVar(v)}
                      >
                        {`{{${v}}}`}
                      </button>
                    ))}
                  </div>
                ) : null}
                <label className="block text-sm font-medium">
                  HTML
                  <Textarea
                    className="mt-1 min-h-[10rem] font-mono text-xs"
                    value={html}
                    onChange={(e) => setHtml(e.target.value)}
                  />
                </label>
                <label className="block text-sm font-medium">
                  Texto
                  <Textarea
                    className="mt-1 min-h-[6rem] font-mono text-xs"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={saveMut.isPending}
                    onClick={() => saveMut.mutate()}
                  >
                    {saveMut.isPending ? "Guardando…" : "Guardar"}
                  </Button>
                  <Button type="button" variant="outline" onClick={showDraftPreview}>
                    Vista previa
                  </Button>
                </div>
                {previewHtml ? (
                  <div
                    className="prose prose-sm max-w-none rounded-lg border bg-muted/30 p-3 text-sm"
                    role="region"
                    aria-label="Vista previa"
                    dangerouslySetInnerHTML={{
                      __html: sanitizePreviewHtml(previewHtml),
                    }}
                  />
                ) : null}
              </>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}

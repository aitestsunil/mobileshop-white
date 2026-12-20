import { useEffect, useState, type FormEvent } from "react";
import { FormField, Modal, PageHeader, StatusBadge, useToast } from "@client/components/ui";
import { useAdminAuth } from "@client/components/AdminAuthGuard";

type TabKey = "contact" | "business" | "features" | "templates" | "staff" | "payments" | "security" | "backups" | "account";

export function SettingsPage() {
  const { admin } = useAdminAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<TabKey>(admin.role === "owner" ? "contact" : "account");

  const [contact, setContact] = useState({ phone: "", whatsapp: "", email: "", address: "", city: "", state: "", pincode: "", map_embed_url: "", business_hours: "" });
  const [business, setBusiness] = useState({ gstin: "", currency: "INR", order_prefix: "ORD-", repair_prefix: "RPR-", invoice_footer: "" });
  const [social, setSocial] = useState({ instagram: "", facebook: "", youtube: "" });
  const [seo, setSeo] = useState({ default_title: "", default_description: "" });
  const [features, setFeatures] = useState({ enable_shop: true, enable_repairs: true, enable_pickup: true, enable_cod: true, enable_pay_at_shop: true });
  const [security, setSecurity] = useState({ turnstile_enabled: false, turnstile_site_key: "", turnstile_secret_key: "" });
  const [paymentsCfg, setPaymentsCfg] = useState<{
    enable_online: boolean;
    enable_cod: boolean;
    mode: "test" | "live" | "unconfigured";
    keyIdConfigured: boolean;
    keySecretConfigured: boolean;
    webhookSecretConfigured: boolean;
    allKeysConfigured: boolean;
  }>({
    enable_online: false,
    enable_cod: true,
    mode: "unconfigured",
    keyIdConfigured: false,
    keySecretConfigured: false,
    webhookSecretConfigured: false,
    allKeysConfigured: false,
  });
  const [savingPayments, setSavingPayments] = useState(false);
  const [backups, setBackups] = useState<Array<{ key: string; name: string; size: number; uploaded: string }>>([]);
  const [backingUp, setBackingUp] = useState(false);
  const [repairTpl, setRepairTpl] = useState<Record<string, string>>({});
  const [orderTpl, setOrderTpl] = useState<Record<string, string>>({});

  const [staff, setStaff] = useState<Array<{ id: string; name: string; email: string; role: "owner" | "staff"; active: boolean }>>([]);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPass, setNewPass] = useState("");
  const [resetTarget, setResetTarget] = useState<{ id: string; name: string } | null>(null);
  const [resetPass, setResetPass] = useState("");

  const [curPass, setCurPass] = useState("");
  const [nextPass, setNextPass] = useState("");

  useEffect(() => {
    if (admin.role !== "owner") return;
    void fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d: { settings?: Record<string, Record<string, unknown>> }) => {
        if (d.settings?.contact) setContact((p) => ({ ...p, ...(d.settings?.contact as typeof p) }));
        if (d.settings?.business) setBusiness((p) => ({ ...p, ...(d.settings?.business as typeof p) }));
        if (d.settings?.social) setSocial((p) => ({ ...p, ...(d.settings?.social as typeof p) }));
        if (d.settings?.seo) setSeo((p) => ({ ...p, ...(d.settings?.seo as typeof p) }));
        if (d.settings?.features) setFeatures((p) => ({ ...p, ...(d.settings?.features as typeof p) }));
        if (d.settings?.security) setSecurity((p) => ({ ...p, ...(d.settings?.security as typeof p) }));
        if (d.settings?.repair_templates) setRepairTpl(d.settings.repair_templates as Record<string, string>);
        if (d.settings?.order_templates) setOrderTpl(d.settings.order_templates as Record<string, string>);
      });
    void fetch("/api/admin/staff")
      .then((r) => r.json())
      .then((d: { items?: Array<{ id: string; name: string; email: string; role: "owner" | "staff"; active: boolean }> }) => setStaff(d.items ?? []));
    void fetch("/api/admin/backups")
      .then((r) => r.json())
      .then((d: { items?: Array<{ key: string; name: string; size: number; uploaded: string }> }) => setBackups(d.items ?? []))
      .catch(() => {});
    void fetch("/api/admin/settings/payments")
      .then((r) => r.json())
      .then((d: Partial<typeof paymentsCfg>) => {
        if (typeof d.enable_online === "boolean") {
          setPaymentsCfg((prev) => ({ ...prev, ...d }));
        }
      })
      .catch(() => {});
  }, [admin.role]);

  async function saveSetting(key: string, value: unknown) {
    const res = await fetch(`/api/admin/settings/${key}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(value),
    });
    if (!res.ok) {
      showToast("Save failed.", "error");
      return;
    }
    showToast("Settings saved.", "success");
  }

  async function handleAddStaff(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim(), email: newEmail.trim(), password: newPass, role: "staff" }),
    });
    if (!res.ok) {
      showToast("Failed to add staff.", "error");
      return;
    }
    setNewName("");
    setNewEmail("");
    setNewPass("");
    showToast("Staff account created.", "success");
    const d = (await fetch("/api/admin/staff").then((r) => r.json())) as { items?: typeof staff };
    setStaff(d.items ?? []);
  }

  async function handleResetPassword() {
    if (!resetTarget || resetPass.length < 8) {
      showToast("Password must be at least 8 characters.", "error");
      return;
    }
    const res = await fetch(`/api/admin/staff/${resetTarget.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: resetPass }),
    });
    if (!res.ok) {
      showToast("Reset failed.", "error");
      return;
    }
    showToast("Password reset.", "success");
    setResetTarget(null);
    setResetPass("");
  }

  async function toggleRole(m: { id: string; role: "owner" | "staff" }) {
    const nextRole = m.role === "owner" ? "staff" : "owner";
    const res = await fetch(`/api/admin/staff/${m.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: nextRole }),
    });
    if (!res.ok) {
      showToast("Failed to change role.", "error");
      return;
    }
    setStaff((prev) => prev.map((x) => (x.id === m.id ? { ...x, role: nextRole } : x)));
    showToast("Role updated.", "success");
  }

  async function handleChangeOwnPassword(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: curPass, newPassword: nextPass }),
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      showToast(d.error ?? "Failed to change password.", "error");
      return;
    }
    setCurPass("");
    setNextPass("");
    showToast("Your password has been updated.", "success");
  }

  const visibleTabs: TabKey[] =
    admin.role === "owner"
      ? ["contact", "business", "features", "templates", "staff", "payments", "security", "backups", "account"]
      : ["account"];

  return (
    <div>
      <PageHeader title="Settings" description="Configure contact, business, templates, staff, and account security." />

      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-surface-border">
        {visibleTabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold capitalize ${
              tab === t ? "border-brand-primary text-brand-primary" : "border-transparent text-ink-muted"
            }`}
          >
            {t === "account" ? "My Account" : t}
          </button>
        ))}
      </div>

      {tab === "contact" ? (
        <div className="max-w-xl space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField id="c-phone" label="Phone"><input id="c-phone" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
            <FormField id="c-wa" label="WhatsApp"><input id="c-wa" value={contact.whatsapp} onChange={(e) => setContact({ ...contact, whatsapp: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          </div>
          <FormField id="c-email" label="Email"><input id="c-email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          <FormField id="c-addr" label="Address"><input id="c-addr" value={contact.address} onChange={(e) => setContact({ ...contact, address: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="c-city" label="City"><input id="c-city" value={contact.city} onChange={(e) => setContact({ ...contact, city: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
            <FormField id="c-pin" label="Pincode"><input id="c-pin" value={contact.pincode} onChange={(e) => setContact({ ...contact, pincode: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          </div>
          <FormField id="c-hrs" label="Business Hours"><input id="c-hrs" value={contact.business_hours} onChange={(e) => setContact({ ...contact, business_hours: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          <FormField id="c-map" label="Map Embed URL"><input id="c-map" value={contact.map_embed_url} onChange={(e) => setContact({ ...contact, map_embed_url: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          <button type="button" onClick={() => void saveSetting("contact", contact)} className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse">Save Contact</button>
        </div>
      ) : null}

      {tab === "business" ? (
        <div className="max-w-xl space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
          <div className="grid grid-cols-2 gap-3">
            <FormField id="bz-cur" label="Currency"><input id="bz-cur" value={business.currency} onChange={(e) => setBusiness({ ...business, currency: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
            <FormField id="bz-gst" label="GSTIN"><input id="bz-gst" value={business.gstin} onChange={(e) => setBusiness({ ...business, gstin: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
            <FormField id="bz-op" label="Order Prefix"><input id="bz-op" value={business.order_prefix} onChange={(e) => setBusiness({ ...business, order_prefix: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
            <FormField id="bz-rp" label="Repair Prefix"><input id="bz-rp" value={business.repair_prefix} onChange={(e) => setBusiness({ ...business, repair_prefix: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          </div>
          <FormField id="bz-inv" label="Invoice Footer"><textarea id="bz-inv" rows={2} value={business.invoice_footer} onChange={(e) => setBusiness({ ...business, invoice_footer: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField id="so-ig" label="Instagram"><input id="so-ig" value={social.instagram} onChange={(e) => setSocial({ ...social, instagram: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
            <FormField id="so-fb" label="Facebook"><input id="so-fb" value={social.facebook} onChange={(e) => setSocial({ ...social, facebook: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
            <FormField id="so-yt" label="YouTube"><input id="so-yt" value={social.youtube} onChange={(e) => setSocial({ ...social, youtube: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          </div>
          <FormField id="se-t" label="Default SEO Title"><input id="se-t" value={seo.default_title} onChange={(e) => setSeo({ ...seo, default_title: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          <FormField id="se-d" label="Default SEO Description"><textarea id="se-d" rows={2} value={seo.default_description} onChange={(e) => setSeo({ ...seo, default_description: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" /></FormField>
          <button
            type="button"
            onClick={() => {
              void saveSetting("business", business);
              void saveSetting("social", social);
              void saveSetting("seo", seo);
            }}
            className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse"
          >
            Save Business Settings
          </button>
        </div>
      ) : null}

      {tab === "features" ? (
        <div className="max-w-xl space-y-3 rounded-xl border border-surface-border bg-surface-base p-5">
          {([
            ["enable_shop", "Enable Online Shop"],
            ["enable_repairs", "Enable Repair Booking"],
            ["enable_pickup", "Enable Doorstep Pickup"],
            ["enable_cod", "Enable Cash on Delivery"],
            ["enable_pay_at_shop", "Enable Pay at Shop"],
          ] as const).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between py-2 text-sm">
              <span className="font-medium text-ink">{label}</span>
              <input type="checkbox" checked={features[key]} onChange={(e) => setFeatures({ ...features, [key]: e.target.checked })} className="h-4 w-4" />
            </label>
          ))}
          <button type="button" onClick={() => void saveSetting("features", features)} className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse">Save Features</button>
        </div>
      ) : null}

      {tab === "templates" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
            <div>
              <h2 className="text-sm font-bold text-ink">Repair WhatsApp Templates</h2>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Placeholders: {"{{name}}"}, {"{{code}}"}, {"{{device}}"}, {"{{shop}}"}, {"{{price}}"}, {"{{track_url}}"}
              </p>
            </div>
            {["booked", "received", "diagnosing", "awaiting_approval", "repairing", "ready", "delivered", "cancelled"].map((s) => {
              const raw = repairTpl[s] ?? "";
              const preview = raw
                .replace(/\{\{name\}\}/g, "Rahul")
                .replace(/\{\{code\}\}/g, "REP-1042")
                .replace(/\{\{device\}\}/g, "iPhone 14 Pro")
                .replace(/\{\{shop\}\}/g, "Your Shop")
                .replace(/\{\{price\}\}/g, "₹4,999")
                .replace(/\{\{track_url\}\}/g, `${window.location.origin}/track?code=REP-1042`);
              return (
                <div key={s} className="space-y-1.5">
                  <FormField id={`rt-${s}`} label={s.replace(/_/g, " ")}>
                    <textarea id={`rt-${s}`} rows={2} value={raw} onChange={(e) => setRepairTpl({ ...repairTpl, [s]: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-xs" />
                  </FormField>
                  {raw.trim() ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[11px] text-emerald-950">
                      <span className="font-semibold text-emerald-700">Preview: </span>
                      {preview}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <button type="button" onClick={() => void saveSetting("repair_templates", repairTpl)} className="rounded-lg bg-brand-primary px-4 py-2 text-xs font-semibold text-ink-inverse">Save Repair Templates</button>
          </div>

          <div className="space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
            <div>
              <h2 className="text-sm font-bold text-ink">Order WhatsApp Templates</h2>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Placeholders: {"{{name}}"}, {"{{order}}"}, {"{{shop}}"}, {"{{total}}"}
              </p>
            </div>
            {["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"].map((s) => {
              const raw = orderTpl[s] ?? "";
              const preview = raw
                .replace(/\{\{name\}\}/g, "Priya")
                .replace(/\{\{order\}\}/g, "ORD-2048")
                .replace(/\{\{shop\}\}/g, "Your Shop")
                .replace(/\{\{total\}\}/g, "₹12,499");
              return (
                <div key={s} className="space-y-1.5">
                  <FormField id={`ot-${s}`} label={s}>
                    <textarea id={`ot-${s}`} rows={2} value={raw} onChange={(e) => setOrderTpl({ ...orderTpl, [s]: e.target.value })} className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-xs" />
                  </FormField>
                  {raw.trim() ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[11px] text-emerald-950">
                      <span className="font-semibold text-emerald-700">Preview: </span>
                      {preview}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <button type="button" onClick={() => void saveSetting("order_templates", orderTpl)} className="rounded-lg bg-brand-primary px-4 py-2 text-xs font-semibold text-ink-inverse">Save Order Templates</button>
          </div>
        </div>
      ) : null}

      {tab === "staff" ? (
        <div className="max-w-xl space-y-4">
          <form onSubmit={handleAddStaff} className="space-y-3 rounded-xl border border-surface-border bg-surface-base p-5">
            <h2 className="text-sm font-semibold text-ink">Add Staff Member</h2>
            <input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name" className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            <input required type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="Email" className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            <input required minLength={8} type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="Password (min 8 chars)" className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            <button type="submit" className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse">Add Staff</button>
          </form>

          <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-base">
            <ul className="divide-y divide-surface-border">
              {staff.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-ink">{m.name}</p>
                    <p className="text-xs text-ink-muted">{m.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge variant={m.role === "owner" ? "info" : "neutral"}>{m.role}</StatusBadge>
                    <button type="button" onClick={() => void toggleRole(m)} className="rounded border border-surface-border px-2 py-1 text-xs">Toggle Role</button>
                    <button type="button" onClick={() => setResetTarget({ id: m.id, name: m.name })} className="rounded border border-surface-border px-2 py-1 text-xs">Reset Password</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {tab === "payments" && admin.role === "owner" ? (
        <div className="max-w-xl space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink">Online Payments (Razorpay)</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Accept UPI, cards, and netbanking. Keys are stored safely in Cloudflare Worker secrets.
              </p>
            </div>
            <StatusBadge
              variant={
                paymentsCfg.mode === "live"
                  ? "success"
                  : paymentsCfg.mode === "test"
                    ? "info"
                    : "danger"
              }
            >
              {paymentsCfg.mode === "live"
                ? "Live Mode"
                : paymentsCfg.mode === "test"
                  ? "Test Mode"
                  : "Unconfigured"}
            </StatusBadge>
          </div>

          <div className="space-y-1.5 rounded-lg border border-surface-border bg-surface-muted/40 p-3 text-xs">
            <p className="font-semibold text-ink">Cloudflare Secret Status</p>
            <div className="flex justify-between">
              <span className="text-ink-muted">RAZORPAY_KEY_ID</span>
              <span className={paymentsCfg.keyIdConfigured ? "font-semibold text-emerald-700" : "font-semibold text-red-600"}>
                {paymentsCfg.keyIdConfigured ? "Configured" : "Missing"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">RAZORPAY_KEY_SECRET</span>
              <span className={paymentsCfg.keySecretConfigured ? "font-semibold text-emerald-700" : "font-semibold text-red-600"}>
                {paymentsCfg.keySecretConfigured ? "Configured" : "Missing"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">RAZORPAY_WEBHOOK_SECRET</span>
              <span className={paymentsCfg.webhookSecretConfigured ? "font-semibold text-emerald-700" : "font-semibold text-red-600"}>
                {paymentsCfg.webhookSecretConfigured ? "Configured" : "Missing"}
              </span>
            </div>
          </div>

          {!paymentsCfg.allKeysConfigured ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Add all 3 secrets in Cloudflare Dashboard → Workers &amp; Pages → your worker → Settings → Variables and Secrets to enable Razorpay.
            </p>
          ) : null}

          <div className="space-y-2 border-t border-surface-border pt-3">
            <label className="flex items-center justify-between py-1 text-sm">
              <span className="font-medium text-ink">Enable online payment (Razorpay)</span>
              <input
                type="checkbox"
                disabled={!paymentsCfg.allKeysConfigured}
                checked={paymentsCfg.enable_online}
                onChange={(e) => {
                  const nextOnline = e.target.checked;
                  setPaymentsCfg((prev) => ({
                    ...prev,
                    enable_online: nextOnline,
                    enable_cod: !nextOnline ? true : prev.enable_cod,
                  }));
                }}
                className="h-4 w-4 disabled:opacity-50"
              />
            </label>
            <label className="flex items-center justify-between py-1 text-sm">
              <span className="font-medium text-ink">Keep Cash on Delivery / Pay at Shop</span>
              <input
                type="checkbox"
                disabled={!paymentsCfg.enable_online}
                checked={paymentsCfg.enable_cod}
                onChange={(e) =>
                  setPaymentsCfg((prev) => ({
                    ...prev,
                    enable_cod: e.target.checked,
                  }))
                }
                className="h-4 w-4 disabled:opacity-50"
              />
            </label>
          </div>

          <div className="space-y-1.5 border-t border-surface-border pt-3">
            <p className="text-xs font-semibold text-ink">Webhook URL</p>
            <div className="flex gap-2">
              <input
                readOnly
                value={`${window.location.origin}/api/payments/razorpay/webhook`}
                className="flex-1 rounded-lg border border-surface-border bg-surface-muted px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(
                    `${window.location.origin}/api/payments/razorpay/webhook`,
                  );
                  showToast("Webhook URL copied!", "success");
                }}
                className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
              >
                Copy
              </button>
            </div>
            <p className="text-[11px] text-ink-muted">
              Tick these 4 events in Razorpay: <span className="font-mono">payment.captured</span>,{" "}
              <span className="font-mono">payment.failed</span>,{" "}
              <span className="font-mono">order.paid</span>,{" "}
              <span className="font-mono">refund.processed</span>.
            </p>
          </div>

          <button
            type="button"
            disabled={savingPayments}
            onClick={() => {
              setSavingPayments(true);
              void fetch("/api/admin/settings/payments", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  enable_online: paymentsCfg.enable_online,
                  enable_cod: paymentsCfg.enable_cod,
                }),
              })
                .then(async (r) => {
                  const d = (await r.json().catch(() => ({}))) as { error?: string };
                  if (!r.ok) throw new Error(d.error ?? "Save failed");
                  showToast("Payment settings saved.", "success");
                })
                .catch((err) => showToast(err instanceof Error ? err.message : "Save failed", "error"))
                .finally(() => setSavingPayments(false));
            }}
            className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse disabled:opacity-60"
          >
            {savingPayments ? "Saving..." : "Save Payment Settings"}
          </button>
        </div>
      ) : null}

      {tab === "security" && admin.role === "owner" ? (
        <div className="max-w-xl space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
          <div>
            <h2 className="text-sm font-bold text-ink">Cloudflare Turnstile (Optional)</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Protect admin login, checkout, and repair bookings from bots. Leave keys empty to disable verification.
            </p>
          </div>
          <label className="flex items-center justify-between py-1 text-sm">
            <span className="font-medium text-ink">Enable Turnstile</span>
            <input
              type="checkbox"
              checked={security.turnstile_enabled}
              onChange={(e) => setSecurity({ ...security, turnstile_enabled: e.target.checked })}
              className="h-4 w-4"
            />
          </label>
          <FormField id="sec-site-key" label="Turnstile Site Key">
            <input
              id="sec-site-key"
              value={security.turnstile_site_key}
              onChange={(e) => setSecurity({ ...security, turnstile_site_key: e.target.value })}
              placeholder="0x4AAAAAAA..."
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </FormField>
          <FormField id="sec-secret-key" label="Turnstile Secret Key">
            <input
              id="sec-secret-key"
              type="password"
              value={security.turnstile_secret_key}
              onChange={(e) => setSecurity({ ...security, turnstile_secret_key: e.target.value })}
              placeholder="0x4AAAAAAA..."
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </FormField>
          <button
            type="button"
            onClick={() => void saveSetting("security", security)}
            className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse"
          >
            Save Security Settings
          </button>
        </div>
      ) : null}

      {tab === "backups" && admin.role === "owner" ? (
        <div className="max-w-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border bg-surface-base p-5">
            <div>
              <h2 className="text-sm font-bold text-ink">Database Backups (D1 → R2)</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Automated weekly backup every Sunday at 3:00 AM IST. Retains the latest 8 backups.
              </p>
            </div>
            <button
              type="button"
              disabled={backingUp}
              onClick={() => {
                setBackingUp(true);
                void fetch("/api/admin/backups", { method: "POST" })
                  .then(async (r) => {
                    const d = (await r.json().catch(() => ({}))) as { error?: string; key?: string };
                    if (!r.ok) throw new Error(d.error ?? "Backup failed");
                    showToast(`Backup created: ${d.key ?? "done"}`, "success");
                    const listRes = await fetch("/api/admin/backups");
                    const listData = (await listRes.json()) as {
                      items?: Array<{ key: string; name: string; size: number; uploaded: string }>;
                    };
                    setBackups(listData.items ?? []);
                  })
                  .catch((err) => showToast(err instanceof Error ? err.message : "Backup failed", "error"))
                  .finally(() => setBackingUp(false));
              }}
              className="rounded-lg bg-brand-primary px-4 py-2 text-xs font-semibold text-ink-inverse disabled:opacity-60"
            >
              {backingUp ? "Backing up..." : "Backup Now"}
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-base">
            {backups.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-muted">No backups yet. Tap &ldquo;Backup Now&rdquo; to create one.</p>
            ) : (
              <ul className="divide-y divide-surface-border">
                {backups.map((b) => (
                  <li key={b.key} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-ink">{b.name}</p>
                      <p className="text-xs text-ink-muted">
                        {new Date(b.uploaded).toLocaleString()} &middot; {(b.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <a
                      href={`/api/admin/backups/${encodeURIComponent(b.name)}`}
                      className="rounded-lg border border-surface-border px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-muted"
                    >
                      Download
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {tab === "account" ? (
        <form onSubmit={handleChangeOwnPassword} className="max-w-md space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
          <h2 className="text-base font-semibold text-ink">Change My Password</h2>
          <FormField id="ac-cur" label="Current password" required>
            <input id="ac-cur" type="password" required value={curPass} onChange={(e) => setCurPass(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </FormField>
          <FormField id="ac-new" label="New password (min 8 characters)" required>
            <input id="ac-new" type="password" required minLength={8} value={nextPass} onChange={(e) => setNextPass(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </FormField>
          <button type="submit" className="w-full rounded-lg bg-brand-primary py-2.5 text-sm font-semibold text-ink-inverse">Update Password</button>
        </form>
      ) : null}

      <Modal open={Boolean(resetTarget)} title={`Reset Password: ${resetTarget?.name ?? ""}`} onClose={() => setResetTarget(null)}>
        <div className="space-y-3">
          <FormField id="rs-pass" label="New password (min 8 chars)">
            <input id="rs-pass" type="password" minLength={8} value={resetPass} onChange={(e) => setResetPass(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </FormField>
          <button type="button" onClick={() => void handleResetPassword()} className="w-full rounded-lg bg-brand-primary py-2 text-sm font-semibold text-ink-inverse">Reset Password</button>
        </div>
      </Modal>
    </div>
  );
}

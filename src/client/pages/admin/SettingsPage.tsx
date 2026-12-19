import { useEffect, useState, type FormEvent } from "react";
import { FormField, PageHeader, StatusBadge, useToast } from "@client/components/ui";
import { useAdminAuth } from "@client/components/AdminAuthGuard";

type TabKey = "contact" | "features" | "templates" | "staff";

export function SettingsPage() {
  const { admin } = useAdminAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<TabKey>("contact");

  const [contact, setContact] = useState({
    phone: "",
    whatsapp: "",
    email: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    business_hours: "",
  });
  const [features, setFeatures] = useState({
    enable_shop: true,
    enable_repairs: true,
    enable_pickup: true,
    enable_cod: true,
    enable_pay_at_shop: true,
  });
  const [repairTpl, setRepairTpl] = useState<Record<string, string>>({});
  const [staff, setStaff] = useState<Array<{ id: string; name: string; email: string; role: string; active: boolean }>>([]);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPass, setNewPass] = useState("");

  useEffect(() => {
    if (admin.role !== "owner") return;
    void fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d: { settings?: Record<string, Record<string, unknown>> }) => {
        if (d.settings?.contact) setContact((p) => ({ ...p, ...(d.settings?.contact as typeof p) }));
        if (d.settings?.features) setFeatures((p) => ({ ...p, ...(d.settings?.features as typeof p) }));
        if (d.settings?.repair_templates) setRepairTpl(d.settings.repair_templates as Record<string, string>);
      });
    void fetch("/api/admin/staff")
      .then((r) => r.json())
      .then((d: { items?: Array<{ id: string; name: string; email: string; role: string; active: boolean }> }) => setStaff(d.items ?? []));
  }, [admin.role]);

  if (admin.role !== "owner") {
    return (
      <PageHeader
        title="Settings"
        description="Only the shop owner can manage store settings and staff."
      />
    );
  }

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
    const d = (await fetch("/api/admin/staff").then((r) => r.json())) as {
      items?: Array<{ id: string; name: string; email: string; role: string; active: boolean }>;
    };
    setStaff(d.items ?? []);
  }

  return (
    <div>
      <PageHeader title="Settings" description="Configure contact info, features, WhatsApp templates, and staff." />

      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-surface-border">
        {(["contact", "features", "templates", "staff"] as TabKey[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold capitalize ${
              tab === t ? "border-brand-primary text-brand-primary" : "border-transparent text-ink-muted"
            }`}
          >
            {t}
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
          <button type="button" onClick={() => void saveSetting("contact", contact)} className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse">
            Save Contact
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
              <input
                type="checkbox"
                checked={features[key]}
                onChange={(e) => setFeatures({ ...features, [key]: e.target.checked })}
                className="h-4 w-4"
              />
            </label>
          ))}
          <button type="button" onClick={() => void saveSetting("features", features)} className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse">
            Save Features
          </button>
        </div>
      ) : null}

      {tab === "templates" ? (
        <div className="max-w-xl space-y-4 rounded-xl border border-surface-border bg-surface-base p-5">
          <p className="text-xs text-ink-muted">
            Placeholders: {"{{name}}"}, {"{{code}}"}, {"{{device}}"}, {"{{shop}}"}, {"{{price}}"}, {"{{track_url}}"}
          </p>
          {["booked", "received", "diagnosing", "awaiting_approval", "repairing", "ready", "delivered", "cancelled"].map((s) => (
            <FormField key={s} id={`tpl-${s}`} label={`Status: ${s.replace(/_/g, " ")}`}>
              <textarea
                id={`tpl-${s}`}
                rows={2}
                value={repairTpl[s] ?? ""}
                onChange={(e) => setRepairTpl({ ...repairTpl, [s]: e.target.value })}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-xs"
              />
            </FormField>
          ))}
          <button type="button" onClick={() => void saveSetting("repair_templates", repairTpl)} className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse">
            Save Templates
          </button>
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
                <li key={m.id} className="flex items-center justify-between px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-ink">{m.name}</p>
                    <p className="text-xs text-ink-muted">{m.email}</p>
                  </div>
                  <StatusBadge variant={m.role === "owner" ? "info" : "neutral"}>{m.role}</StatusBadge>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}

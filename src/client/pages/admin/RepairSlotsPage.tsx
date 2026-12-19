import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { FormField, PageHeader, useToast } from "@client/components/ui";

const DAYS = [
  { num: 0, label: "Sun" },
  { num: 1, label: "Mon" },
  { num: 2, label: "Tue" },
  { num: 3, label: "Wed" },
  { num: 4, label: "Thu" },
  { num: 5, label: "Fri" },
  { num: 6, label: "Sat" },
];

export function RepairSlotsPage() {
  const { showToast } = useToast();
  const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [slotsText, setSlotsText] = useState("");
  const [maxPerSlot, setMaxPerSlot] = useState("3");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetch("/api/admin/repairs/slots")
      .then((r) => r.json())
      .then((d: { working_days?: number[]; slots?: string[]; max_per_slot?: number }) => {
        if (d.working_days) setWorkingDays(d.working_days);
        if (d.slots) setSlotsText(d.slots.join("\n"));
        if (d.max_per_slot) setMaxPerSlot(String(d.max_per_slot));
      });
  }, []);

  function toggleDay(day: number) {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((x) => x !== day) : [...prev, day].sort(),
    );
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const slots = slotsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/admin/repairs/slots", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          working_days: workingDays,
          slots,
          max_per_slot: Number.parseInt(maxPerSlot, 10) || 1,
        }),
      });
      if (!res.ok) throw new Error("Save failed");
      showToast("Slot settings saved.", "success");
    } catch {
      showToast("Failed to save slot settings.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-xl">
      <PageHeader
        title="Repair Slots"
        description="Configure working days, time slots, and capacity."
        actions={<Link to="/admin/repairs" className="rounded-lg border border-surface-border px-3 py-2 text-xs font-semibold">Back</Link>}
      />

      <form onSubmit={handleSave} className="space-y-5 rounded-xl border border-surface-border bg-surface-base p-5">
        <div>
          <p className="mb-2 text-sm font-medium text-ink">Working days</p>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((d) => (
              <button
                key={d.num}
                type="button"
                onClick={() => toggleDay(d.num)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  workingDays.includes(d.num)
                    ? "border-brand-primary bg-brand-primary text-ink-inverse"
                    : "border-surface-border text-ink-muted"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <FormField id="s-slots" label="Time slots (one per line)">
          <textarea
            id="s-slots"
            rows={5}
            value={slotsText}
            onChange={(e) => setSlotsText(e.target.value)}
            className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
        </FormField>

        <FormField id="s-max" label="Max bookings per slot">
          <input
            id="s-max"
            type="number"
            min={1}
            value={maxPerSlot}
            onChange={(e) => setMaxPerSlot(e.target.value)}
            className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
        </FormField>

        <button type="submit" disabled={saving} className="w-full rounded-lg bg-brand-primary py-2.5 text-sm font-semibold text-ink-inverse disabled:opacity-60">
          {saving ? "Saving..." : "Save Settings"}
        </button>
      </form>
    </div>
  );
}

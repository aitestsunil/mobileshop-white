import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { StoreLayout } from "@client/components/store/StoreLayout";
import { useSiteConfig } from "@client/context/SiteConfigContext";
import { FormField, useToast } from "@client/components/ui";
import { formatINR, whatsappLink } from "@client/lib/format";

interface IssueOption {
  issue: string;
  priceFrom: number | null;
  priceTo: number | null;
  estTime: string;
}

interface SlotOption {
  slot: string;
  available: boolean;
  remaining: number;
}

const ISSUE_LABELS: Record<string, string> = {
  screen: "Screen / Display",
  battery: "Battery",
  charging: "Charging Port",
  camera: "Camera",
  speaker: "Speaker / Mic",
  water_damage: "Water Damage",
  software: "Software",
  other: "Other Issue",
};

const TOTAL_STEPS = 6;

export function RepairWizardPage() {
  const { config } = useSiteConfig();
  const { showToast } = useToast();

  const [step, setStep] = useState(1);
  const [brands, setBrands] = useState<string[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [issues, setIssues] = useState<IssueOption[]>([]);
  const [slots, setSlots] = useState<SlotOption[]>([]);
  const [slotsClosed, setSlotsClosed] = useState(false);

  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [selectedIssues, setSelectedIssues] = useState<string[]>([]);
  const [serviceType, setServiceType] = useState<"walk_in" | "pickup">("walk_in");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slot, setSlot] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [deviceColor, setDeviceColor] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookingCode, setBookingCode] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/public/repair/brands")
      .then((r) => r.json())
      .then((d: { brands?: string[] }) => setBrands(d.brands ?? []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!brand) return;
    void fetch(`/api/public/repair/models?brand=${encodeURIComponent(brand)}`)
      .then((r) => r.json())
      .then((d: { models?: string[] }) => setModels(d.models ?? []))
      .catch(() => undefined);
  }, [brand]);

  useEffect(() => {
    if (!brand || !model) return;
    void fetch(
      `/api/public/repair/issues?brand=${encodeURIComponent(brand)}&model=${encodeURIComponent(model)}`,
    )
      .then((r) => r.json())
      .then((d: { issues?: IssueOption[] }) => setIssues(d.issues ?? []))
      .catch(() => undefined);
  }, [brand, model]);

  useEffect(() => {
    if (!date) return;
    void fetch(`/api/public/repair/slots?date=${encodeURIComponent(date)}`)
      .then((r) => r.json())
      .then((d: { closed?: boolean; slots?: SlotOption[] }) => {
        setSlotsClosed(Boolean(d.closed));
        setSlots(d.slots ?? []);
      })
      .catch(() => undefined);
  }, [date]);

  const filteredModels = useMemo(
    () =>
      models.filter((m) =>
        m.toLowerCase().includes(modelSearch.trim().toLowerCase()),
      ),
    [models, modelSearch],
  );

  const selectedIssueDetails = issues.filter((i) =>
    selectedIssues.includes(i.issue),
  );
  const estFrom = selectedIssueDetails.reduce(
    (sum, i) => sum + (i.priceFrom ?? 0),
    0,
  );
  const estTo = selectedIssueDetails.reduce(
    (sum, i) => sum + (i.priceTo ?? 0),
    0,
  );

  function toggleIssue(issue: string) {
    setSelectedIssues((prev) =>
      prev.includes(issue) ? prev.filter((x) => x !== issue) : [...prev, issue],
    );
  }

  async function handleConfirm() {
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      showToast("Enter a valid 10-digit Indian mobile number.", "error");
      return;
    }
    if (serviceType === "pickup") {
      if (address.trim().length < 5) {
        showToast("Please enter pickup address.", "error");
        return;
      }
      if (!/^\d{6}$/.test(pincode.trim())) {
        showToast("Enter a valid 6-digit pincode.", "error");
        return;
      }
    }

    setSubmitting(true);
    try {
      const primaryIssue = selectedIssues[0] ?? "other";
      const combinedNotes = [
        selectedIssues.length > 1
          ? `Issues: ${selectedIssues.map((i) => ISSUE_LABELS[i] ?? i).join(", ")}`
          : "",
        notes.trim(),
      ]
        .filter(Boolean)
        .join("\n");

      const res = await fetch("/api/repairs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand,
          model,
          issue: primaryIssue,
          description: combinedNotes,
          serviceType,
          preferredDate: date,
          preferredSlot: slot,
          name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
          deviceColor: deviceColor.trim(),
          website: "",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        bookingCode?: string;
        error?: string;
      };
      if (!res.ok || !data.bookingCode) {
        throw new Error(data.error ?? "Booking failed.");
      }
      setBookingCode(data.bookingCode);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Booking failed.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (!config.features.enableRepairs) {
    return (
      <StoreLayout>
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <h1 className="text-2xl font-bold text-ink">Repairs unavailable</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Online repair bookings are currently paused.
          </p>
        </div>
      </StoreLayout>
    );
  }

  if (bookingCode) {
    const trackUrl = `${window.location.origin}/track?code=${encodeURIComponent(bookingCode)}`;
    const calTitle = encodeURIComponent(`Repair: ${brand} ${model} (${bookingCode})`);
    const calDate = date.replace(/-/g, "");
    const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${calTitle}&dates=${calDate}/${calDate}`;

    return (
      <StoreLayout>
        <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
          <div className="rounded-2xl border border-surface-border bg-surface-base p-6 text-center shadow-sm sm:p-8">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-xl text-emerald-700">
              &#10003;
            </div>
            <h1 className="text-2xl font-bold text-ink">Booking Confirmed!</h1>
            <p className="mt-1 text-lg font-bold text-brand-primary">{bookingCode}</p>
            <div className="mt-5 space-y-1 rounded-xl bg-surface-muted p-4 text-left text-sm">
              <p><strong>Device:</strong> {brand} {model}</p>
              <p><strong>Issue(s):</strong> {selectedIssues.map((i) => ISSUE_LABELS[i] ?? i).join(", ")}</p>
              <p><strong>Type:</strong> {serviceType === "pickup" ? "Doorstep Pickup" : "Walk-in"}</p>
              <p><strong>Slot:</strong> {date} &middot; {slot}</p>
            </div>
            <div className="mt-6 flex flex-col gap-2.5">
              <Link
                to={`/track?code=${encodeURIComponent(bookingCode)}`}
                className="rounded-lg bg-brand-primary py-2.5 text-sm font-semibold text-ink-inverse"
              >
                Track Repair Status
              </Link>
              <a
                href={gcalUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-surface-border py-2.5 text-sm font-semibold text-ink"
              >
                Add to Google Calendar
              </a>
              {config.contact.whatsapp ? (
                <a
                  href={whatsappLink(
                    config.contact.whatsapp,
                    `Hi ${config.shopName}, I booked a repair (${bookingCode}) for ${brand} ${model}. Track: ${trackUrl}`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white"
                >
                  Message Shop on WhatsApp
                </a>
              ) : null}
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`My repair booking ${bookingCode} at ${config.shopName}: ${trackUrl}`)}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-emerald-600 py-2.5 text-sm font-semibold text-emerald-700"
              >
                Share on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </StoreLayout>
    );
  }

  return (
    <StoreLayout>
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-ink">Book a Repair</h1>
        <div className="mt-3 mb-6">
          <div className="flex justify-between text-xs font-medium text-ink-muted">
            <span>Step {step} of {TOTAL_STEPS}</span>
            <span>{Math.round((step / TOTAL_STEPS) * 100)}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full bg-brand-primary transition-all"
              style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-surface-border bg-surface-base p-5 sm:p-6">
          {step === 1 ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-ink">Select Brand</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[...brands, "Other"].map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => {
                      setBrand(b);
                      setModel("");
                      setSelectedIssues([]);
                      setStep(2);
                    }}
                    className={`rounded-xl border p-4 text-center text-sm font-semibold transition-colors ${
                      brand === b
                        ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
                        : "border-surface-border hover:bg-surface-muted"
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-ink">Select {brand} Model</h2>
              <input
                type="search"
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                placeholder="Search model..."
                className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {filteredModels.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setModel(m);
                      setStep(3);
                    }}
                    className="rounded-xl border border-surface-border px-4 py-3 text-left text-sm font-medium hover:bg-surface-muted"
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="border-t border-surface-border pt-3">
                <FormField id="other-model" label="Other model">
                  <div className="flex gap-2">
                    <input
                      id="other-model"
                      type="text"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder="Type your model name"
                      className="flex-1 rounded-lg border border-surface-border px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      disabled={!model.trim()}
                      onClick={() => setStep(3)}
                      className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                </FormField>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-ink">What needs fixing?</h2>
              <p className="text-xs text-ink-muted">Select one or more issues.</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {issues.map((opt) => {
                  const active = selectedIssues.includes(opt.issue);
                  return (
                    <button
                      key={opt.issue}
                      type="button"
                      onClick={() => toggleIssue(opt.issue)}
                      className={`rounded-xl border p-3.5 text-left transition-colors ${
                        active
                          ? "border-brand-primary bg-brand-primary/10"
                          : "border-surface-border hover:bg-surface-muted"
                      }`}
                    >
                      <p className="text-sm font-semibold text-ink">
                        {ISSUE_LABELS[opt.issue] ?? opt.issue}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        {opt.priceFrom != null && opt.priceTo != null
                          ? `${formatINR(opt.priceFrom)} – ${formatINR(opt.priceTo)}`
                          : "Price after inspection"}{" "}
                        &middot; {opt.estTime}
                      </p>
                    </button>
                  );
                })}
              </div>
              {selectedIssues.length > 0 && estTo > 0 ? (
                <div className="rounded-lg bg-surface-muted p-3 text-sm font-medium text-ink">
                  Estimated total: {formatINR(estFrom)} – {formatINR(estTo)}
                </div>
              ) : null}
              <button
                type="button"
                disabled={selectedIssues.length === 0}
                onClick={() => setStep(4)}
                className="w-full rounded-lg bg-brand-primary py-3 text-sm font-semibold text-ink-inverse disabled:opacity-50"
              >
                Continue
              </button>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-ink">Choose Service &amp; Slot</h2>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setServiceType("walk_in")}
                  className={`rounded-xl border p-3 text-sm font-semibold ${
                    serviceType === "walk_in"
                      ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
                      : "border-surface-border"
                  }`}
                >
                  Walk-in
                </button>
                {config.features.enablePickup ? (
                  <button
                    type="button"
                    onClick={() => setServiceType("pickup")}
                    className={`rounded-xl border p-3 text-sm font-semibold ${
                      serviceType === "pickup"
                        ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
                        : "border-surface-border"
                    }`}
                  >
                    Doorstep Pickup
                  </button>
                ) : null}
              </div>

              <FormField id="rep-date" label="Preferred Date" required>
                <input
                  id="rep-date"
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSlot("");
                  }}
                  className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm"
                />
              </FormField>

              {slotsClosed ? (
                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  We are closed on this day. Please pick another date.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {slots.map((s) => (
                    <button
                      key={s.slot}
                      type="button"
                      disabled={!s.available}
                      onClick={() => setSlot(s.slot)}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-semibold ${
                        slot === s.slot
                          ? "border-brand-primary bg-brand-primary text-ink-inverse"
                          : "border-surface-border hover:bg-surface-muted disabled:opacity-40"
                      }`}
                    >
                      {s.slot} {!s.available ? "(Full)" : ""}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={!slot}
                onClick={() => setStep(5)}
                className="w-full rounded-lg bg-brand-primary py-3 text-sm font-semibold text-ink-inverse disabled:opacity-50"
              >
                Continue
              </button>
            </div>
          ) : null}

          {step === 5 ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-ink">Your Details</h2>
              <FormField id="rep-name" label="Full name" required>
                <input
                  id="rep-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm"
                />
              </FormField>
              <FormField id="rep-phone" label="Mobile number (10 digits)" required>
                <input
                  id="rep-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm"
                />
              </FormField>
              {serviceType === "pickup" ? (
                <>
                  <FormField id="rep-addr" label="Pickup address" required>
                    <textarea
                      id="rep-addr"
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm"
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField id="rep-city" label="City">
                      <input
                        id="rep-city"
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
                      />
                    </FormField>
                    <FormField id="rep-pin" label="Pincode" required>
                      <input
                        id="rep-pin"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                        className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
                      />
                    </FormField>
                  </div>
                </>
              ) : null}
              <FormField id="rep-color" label="Device color (optional)">
                <input
                  id="rep-color"
                  type="text"
                  value={deviceColor}
                  onChange={(e) => setDeviceColor(e.target.value)}
                  className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm"
                />
              </FormField>
              <FormField id="rep-notes" label="Notes (optional)">
                <textarea
                  id="rep-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm"
                />
              </FormField>
              <button
                type="button"
                disabled={!name.trim() || phone.length !== 10}
                onClick={() => setStep(6)}
                className="w-full rounded-lg bg-brand-primary py-3 text-sm font-semibold text-ink-inverse disabled:opacity-50"
              >
                Review Booking
              </button>
            </div>
          ) : null}

          {step === 6 ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-ink">Review &amp; Confirm</h2>
              <div className="space-y-2 rounded-xl bg-surface-muted p-4 text-sm">
                <p><strong>Device:</strong> {brand} {model} {deviceColor ? `(${deviceColor})` : ""}</p>
                <p><strong>Issue(s):</strong> {selectedIssues.map((i) => ISSUE_LABELS[i] ?? i).join(", ")}</p>
                {estTo > 0 ? <p><strong>Est. price:</strong> {formatINR(estFrom)} – {formatINR(estTo)}</p> : null}
                <p><strong>Service:</strong> {serviceType === "pickup" ? "Doorstep Pickup" : "Walk-in"}</p>
                <p><strong>Date &amp; Slot:</strong> {date} &middot; {slot}</p>
                <p><strong>Customer:</strong> {name} ({phone})</p>
                {serviceType === "pickup" ? <p><strong>Pickup:</strong> {address}, {city} {pincode}</p> : null}
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirm()}
                className="w-full rounded-lg bg-brand-primary py-3 text-sm font-semibold text-ink-inverse disabled:opacity-60"
              >
                {submitting ? "Confirming..." : "Confirm Booking"}
              </button>
            </div>
          ) : null}

          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="mt-4 w-full rounded-lg border border-surface-border py-2 text-xs font-semibold text-ink-muted hover:bg-surface-muted"
            >
              &larr; Back
            </button>
          ) : null}
        </div>
      </div>
    </StoreLayout>
  );
}

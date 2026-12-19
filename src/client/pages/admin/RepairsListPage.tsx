import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  StatusBadge,
  useToast,
} from "@client/components/ui";
import { formatINR } from "@client/lib/format";

interface RepairRow {
  id: string;
  bookingCode: string;
  brand: string;
  model: string;
  issue: string;
  serviceType: string;
  preferredDate: string | null;
  preferredSlot: string | null;
  status: string;
  quotedPrice: number | null;
  finalPrice: number | null;
  customerName: string;
  customerPhone: string;
}

const STATUSES = [
  "all",
  "booked",
  "received",
  "diagnosing",
  "awaiting_approval",
  "repairing",
  "ready",
  "delivered",
  "cancelled",
] as const;

function BoardColumn({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`w-64 shrink-0 rounded-xl border p-3 transition-colors ${
        isOver
          ? "border-brand-primary bg-brand-primary/5"
          : "border-surface-border bg-surface-muted"
      }`}
    >
      <p className="mb-2 text-xs font-bold uppercase text-ink-muted">
        {title} ({count})
      </p>
      <div className="min-h-[80px] space-y-2">{children}</div>
    </div>
  );
}

function BoardCard({
  row,
  onOpen,
}: {
  row: RepairRow;
  onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: row.id });
  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.4 : 1,
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={onOpen}
      className="cursor-grab touch-pan-x rounded-lg border border-surface-border bg-surface-base p-3 shadow-sm active:cursor-grabbing"
    >
      <p className="text-[11px] font-semibold text-brand-primary">
        {row.bookingCode}
      </p>
      <p className="text-xs font-bold text-ink">
        {row.brand} {row.model}
      </p>
      <p className="text-[11px] text-ink-muted">{row.customerName}</p>
    </div>
  );
}

export function RepairsListPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [view, setView] = useState<"list" | "board">("list");
  const [status, setStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [items, setItems] = useState<RepairRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [newOpen, setNewOpen] = useState(false);
  const [wName, setWName] = useState("");
  const [wPhone, setWPhone] = useState("");
  const [wBrand, setWBrand] = useState("");
  const [wModel, setWModel] = useState("");
  const [wIssue, setWIssue] = useState("screen");
  const [wQuote, setWQuote] = useState("");
  const [creating, setCreating] = useState(false);

  const [activeCard, setActiveCard] = useState<RepairRow | null>(null);
  const [pendingMove, setPendingMove] = useState<{
    row: RepairRow;
    toStatus: string;
  } | null>(null);
  const [moveNote, setMoveNote] = useState("");
  const [moving, setMoving] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
  );

  function handleDragStart(event: DragStartEvent) {
    const found = items.find((i) => i.id === event.active.id);
    if (found) setActiveCard(found);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveCard(null);
    const { active, over } = event;
    if (!over) return;
    const toStatus = String(over.id);
    const row = items.find((i) => i.id === active.id);
    if (!row || row.status === toStatus) return;
    setMoveNote("");
    setPendingMove({ row, toStatus });
  }

  async function confirmBoardMove() {
    if (!pendingMove) return;
    const { row, toStatus } = pendingMove;
    const prevItems = items;
    const prevCounts = counts;
    const noteText = moveNote.trim();

    setMoving(true);
    setPendingMove(null);
    setItems((curr) =>
      curr.map((i) => (i.id === row.id ? { ...i, status: toStatus } : i)),
    );
    setCounts((curr) => ({
      ...curr,
      [row.status]: Math.max(0, (curr[row.status] ?? 1) - 1),
      [toStatus]: (curr[toStatus] ?? 0) + 1,
    }));

    try {
      const res = await fetch(`/api/admin/repairs/${row.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: toStatus,
          note: noteText,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Failed to update status");
      }
      showToast(
        `Moved ${row.bookingCode} to ${toStatus.replace(/_/g, " ")}.`,
        "success",
      );
    } catch (err) {
      setItems(prevItems);
      setCounts(prevCounts);
      showToast(err instanceof Error ? err.message : "Move failed", "error");
    } finally {
      setMoving(false);
      setMoveNote("");
    }
  }

  const loadRepairs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status !== "all") params.set("status", status);
      if (search.trim()) params.set("search", search.trim());
      if (dateFilter) params.set("date", dateFilter);

      const res = await fetch(`/api/admin/repairs?${params.toString()}`);
      const data = (await res.json()) as {
        items?: RepairRow[];
        counts?: Record<string, number>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to load repairs");
      setItems(data.items ?? []);
      setCounts(data.counts ?? {});
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Load failed", "error");
    } finally {
      setLoading(false);
    }
  }, [status, search, dateFilter, showToast]);

  useEffect(() => {
    void loadRepairs();
  }, [loadRepairs]);

  async function handleCreateWalkIn(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/repairs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: wName.trim(),
          phone: wPhone.trim(),
          brand: wBrand.trim(),
          model: wModel.trim(),
          issue: wIssue,
          quotedPrice: wQuote ? Math.round(Number.parseFloat(wQuote) * 100) : null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to create booking");
      showToast("Walk-in booking created.", "success");
      setNewOpen(false);
      setWName("");
      setWPhone("");
      setWBrand("");
      setWModel("");
      setWQuote("");
      if (data.id) navigate(`/admin/repairs/${data.id}`);
      else await loadRepairs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Create failed", "error");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Repairs"
        description="Manage repair bookings, statuses, pricing, and slots."
        actions={
          <>
            <a
              href="/api/admin/repairs/export"
              className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
            >
              Export CSV
            </a>
            <Link
              to="/admin/repairs/prices"
              className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
            >
              Prices
            </Link>
            <Link
              to="/admin/repairs/slots"
              className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
            >
              Slots
            </Link>
            <button
              type="button"
              onClick={() => setNewOpen(true)}
              className="rounded-lg bg-brand-primary px-3.5 py-2 text-xs font-semibold text-ink-inverse hover:bg-brand-primary-hover"
            >
              New Walk-in
            </button>
          </>
        }
      />

      {/* Toolbar */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search code, phone, name, model..."
          className="w-full rounded-lg border border-surface-border bg-surface-base px-3.5 py-2 text-sm sm:flex-1"
        />
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-lg border border-surface-border bg-surface-base px-3 py-2 text-sm"
        />
        <div className="inline-flex rounded-lg border border-surface-border bg-surface-base p-0.5">
          <button
            type="button"
            onClick={() => setView("list")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              view === "list" ? "bg-brand-primary text-ink-inverse" : "text-ink-muted"
            }`}
          >
            List
          </button>
          <button
            type="button"
            onClick={() => {
              setStatus("all");
              setView("board");
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              view === "board" ? "bg-brand-primary text-ink-inverse" : "text-ink-muted"
            }`}
          >
            Board
          </button>
        </div>
      </div>

      {/* Status Tabs (List view) */}
      {view === "list" ? (
        <div className="mb-4 flex gap-1 overflow-x-auto border-b border-surface-border pb-px">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={`whitespace-nowrap border-b-2 px-3 py-2 text-xs font-semibold capitalize ${
                status === s
                  ? "border-brand-primary text-brand-primary"
                  : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              {s.replace(/_/g, " ")} ({counts[s] ?? 0})
            </button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <p className="py-10 text-center text-sm text-ink-muted">Loading repairs...</p>
      ) : items.length === 0 ? (
        <EmptyState
          title="No repair bookings"
          description="Bookings from your storefront or walk-ins will appear here."
        />
      ) : view === "list" ? (
        <div className="space-y-3">
          {items.map((row) => (
            <div
              key={row.id}
              onClick={() => navigate(`/admin/repairs/${row.id}`)}
              className="cursor-pointer rounded-xl border border-surface-border bg-surface-base p-4 transition-colors hover:bg-surface-muted/50"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-brand-primary">
                    {row.bookingCode}
                  </p>
                  <p className="text-sm font-bold text-ink">
                    {row.brand} {row.model}{" "}
                    <span className="font-normal capitalize text-ink-muted">
                      &middot; {row.issue.replace(/_/g, " ")}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {row.customerName} ({row.customerPhone}) &middot;{" "}
                    {row.preferredDate ?? ""} {row.preferredSlot ?? ""}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <StatusBadge variant={row.status === "ready" || row.status === "delivered" ? "success" : row.status === "cancelled" ? "danger" : "info"}>
                    {row.status.replace(/_/g, " ")}
                  </StatusBadge>
                  {(row.finalPrice ?? row.quotedPrice) != null ? (
                    <span className="text-xs font-bold text-ink">
                      {formatINR(row.finalPrice ?? row.quotedPrice ?? 0)}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveCard(null)}
        >
          <div className="flex gap-3 overflow-x-auto pb-4">
            {STATUSES.filter((s) => s !== "all").map((col) => {
              const colItems = items.filter((i) => i.status === col);
              return (
                <BoardColumn
                  key={col}
                  id={col}
                  title={col.replace(/_/g, " ")}
                  count={colItems.length}
                >
                  {colItems.map((row) => (
                    <BoardCard
                      key={row.id}
                      row={row}
                      onOpen={() => navigate(`/admin/repairs/${row.id}`)}
                    />
                  ))}
                </BoardColumn>
              );
            })}
          </div>
          <DragOverlay>
            {activeCard ? (
              <div className="w-60 rounded-lg border border-brand-primary bg-surface-base p-3 shadow-lg">
                <p className="text-[11px] font-semibold text-brand-primary">
                  {activeCard.bookingCode}
                </p>
                <p className="text-xs font-bold text-ink">
                  {activeCard.brand} {activeCard.model}
                </p>
                <p className="text-[11px] text-ink-muted">
                  {activeCard.customerName}
                </p>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      <Modal
        open={Boolean(pendingMove)}
        title="Confirm status change"
        onClose={() => setPendingMove(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingMove(null)}
              className="rounded-lg border border-surface-border px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={moving}
              onClick={() => void confirmBoardMove()}
              className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse disabled:opacity-60"
            >
              {moving ? "Updating..." : "Confirm Move"}
            </button>
          </>
        }
      >
        {pendingMove ? (
          <div className="space-y-3">
            <p className="text-sm text-ink">
              Move{" "}
              <span className="font-semibold">
                {pendingMove.row.bookingCode}
              </span>{" "}
              from{" "}
              <span className="font-semibold capitalize">
                {pendingMove.row.status.replace(/_/g, " ")}
              </span>{" "}
              to{" "}
              <span className="font-semibold capitalize">
                {pendingMove.toStatus.replace(/_/g, " ")}
              </span>
              ?
            </p>
            <FormField id="board-move-note" label="Note (optional)">
              <textarea
                id="board-move-note"
                rows={2}
                value={moveNote}
                onChange={(e) => setMoveNote(e.target.value)}
                placeholder="Reason or update note for the status log..."
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </FormField>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={newOpen}
        title="New Walk-in Booking"
        onClose={() => setNewOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setNewOpen(false)}
              className="rounded-lg border border-surface-border px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="walkin-form"
              disabled={creating}
              className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-ink-inverse disabled:opacity-60"
            >
              {creating ? "Creating..." : "Create Booking"}
            </button>
          </>
        }
      >
        <form id="walkin-form" onSubmit={handleCreateWalkIn} className="space-y-3">
          <FormField id="w-name" label="Customer name" required>
            <input id="w-name" type="text" required value={wName} onChange={(e) => setWName(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </FormField>
          <FormField id="w-phone" label="Phone" required>
            <input id="w-phone" type="tel" required value={wPhone} onChange={(e) => setWPhone(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="w-brand" label="Brand" required>
              <input id="w-brand" type="text" required value={wBrand} onChange={(e) => setWBrand(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>
            <FormField id="w-model" label="Model" required>
              <input id="w-model" type="text" required value={wModel} onChange={(e) => setWModel(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="w-issue" label="Issue">
              <select id="w-issue" value={wIssue} onChange={(e) => setWIssue(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm">
                <option value="screen">Screen</option>
                <option value="battery">Battery</option>
                <option value="charging">Charging</option>
                <option value="camera">Camera</option>
                <option value="speaker">Speaker</option>
                <option value="water_damage">Water Damage</option>
                <option value="software">Software</option>
                <option value="other">Other</option>
              </select>
            </FormField>
            <FormField id="w-quote" label="Quoted (₹)">
              <input id="w-quote" type="number" min="0" value={wQuote} onChange={(e) => setWQuote(e.target.value)} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </FormField>
          </div>
        </form>
      </Modal>
    </div>
  );
}

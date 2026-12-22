import {
  beginPendingOperation,
  clearPendingOperation,
  listPendingOperationsForUser,
} from "@/services/pending-operation";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { addDays, format, startOfWeek } from "date-fns";
import { useStore } from "@/store";
import { api, ApiError, formatApiErrorMessage } from "@/services/api";
import { WORKFLOW_UNAVAILABLE } from "@/services/api/workflow";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/Modal";
import { formatCurrency, formatDateTime, getCenterDateString } from "@/utils";
import { isValidCalendarDate } from "@/utils/form-validation";
import type { Appointment } from "@/types";
export function AttendancePage() {
  const user = useStore((s) => s.currentUser);
  const appointments = useStore((s) => s.appointments);
  const children = useStore((s) => s.children);
  const services = useStore((s) => s.services);
  const attendance = useStore((s) => s.attendance);
  const assignments = useStore((s) => s.serviceAssignments);
  const assignmentsLoading = useStore((s) => s.assignmentsLoading);
  const assignmentsError = useStore((s) => s.assignmentsError);
  const loadAssignments = useStore((s) => s.fetchServiceAssignments);
  const save = useStore((s) => s.saveReception);
  const commit = useStore((s) => s.commitReception);
  const refresh = useStore((s) => s.fetchInitialData);
  const [searchParams] = useSearchParams();
  const initialNew = searchParams.get("new") === "1";
  const initialChild = searchParams.get("childId") || "";
  const [date, setDate] = useState(getCenterDateString());
  const [mode, setMode] = useState("day");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState(initialNew);
  const [childId, setChildId] = useState(initialNew ? initialChild : "");
  const availableAssignments = assignments.filter(
    (assignment) =>
      assignment.childId === childId &&
      assignment.status === "ACTIVE" &&
      assignment.completedSessions < assignment.totalSessions,
  );
  const [assignmentId, setAssignmentId] = useState("");
  const [newDate, setNewDate] = useState(date);
  const [time, setTime] = useState("");
  const [rescheduledFrom, setRescheduledFrom] = useState("");
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [status, setStatus] = useState<"PRESENT" | "ABSENT">("PRESENT");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const userId = user?.authUserId || user?.id || "";
  const [, setPendingRev] = useState(0);
  const pendingOps = userId
    ? listPendingOperationsForUser(userId, "reception-commit")
    : [];
  const syncPendingOps = () => setPendingRev((v) => v + 1);
  useEffect(() => {
    if (initialNew && initialChild) {
      void loadAssignments(initialChild);
    }
  }, [initialNew, initialChild, loadAssignments]);
  const canManage = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";
  const weekStart = format(
    startOfWeek(new Date(date + "T12:00:00"), { weekStartsOn: 1 }),
    "yyyy-MM-dd",
  );
  const weekEnd = format(
    addDays(new Date(weekStart + "T12:00:00"), 6),
    "yyyy-MM-dd",
  );
  const rows = appointments
    .filter(
      (a) =>
        (mode === "day"
          ? a.date === date
          : a.date >= weekStart && a.date <= weekEnd) &&
        (!filter || a.attendanceStatus === filter) &&
        `${children.find((c) => c.id === a.childId)?.fullName || a.childName || ""} ${a.serviceName || services.find((s) => s.id === a.serviceId)?.name || ""}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.startTime || "99:99").localeCompare(b.startTime || "99:99"),
    );
  const runCreate = async (
    input: Record<string, unknown>,
    operationId: string,
  ) => {
    if (busy) return;
    const record = beginPendingOperation({
      userId,
      scope: "reception-create",
      operationId,
      payload: input,
    });
    setBusy(true);
    setError("");
    try {
      await save(record.payload, record.idempotencyKey);
      clearPendingOperation(userId, "reception-create", operationId);
      setOpen(false);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      if (
        code === "VERSION_CONFLICT" ||
        code === "ASSIGNMENT_CAPACITY_EXCEEDED" ||
        code === "IDEMPOTENCY_KEY_CONFLICT"
      ) {
        clearPendingOperation(userId, "reception-create", operationId);
      }
      setError(formatApiErrorMessage(e) || "Amal tasdiqlanmadi");
    } finally {
      setBusy(false);
    }
  };
  const runCommit = async (
    apt: { id: string; version?: number },
    commitStatus: "PRESENT" | "ABSENT",
    commitNote: string,
  ) => {
    if (busy) return;
    const record = beginPendingOperation<{
      id: string;
      status: "PRESENT" | "ABSENT";
      note: string;
    }>({
      userId,
      scope: "reception-commit",
      operationId: apt.id,
      expectedVersion: apt.version,
      payload: { id: apt.id, status: commitStatus, note: commitNote },
    });
    syncPendingOps();
    setBusy(true);
    setError("");
    try {
      await commit(
        apt.id,
        record.payload.status,
        record.payload.note,
        record.idempotencyKey,
        record.expectedVersion,
      );
      clearPendingOperation(userId, "reception-commit", apt.id);
      syncPendingOps();
      setSelected(null);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      if (code === "VERSION_CONFLICT") {
        clearPendingOperation(userId, "reception-commit", apt.id);
        syncPendingOps();
        void refresh();
      } else if (
        code === "ASSIGNMENT_CAPACITY_EXCEEDED" ||
        code === "LEGACY_CHARGE_EXISTS" ||
        code === "BILLING_STATE_MISSING" ||
        code === "BILLING_STATE_INCONSISTENT" ||
        code === "IDEMPOTENCY_KEY_CONFLICT"
      ) {
        clearPendingOperation(userId, "reception-commit", apt.id);
        syncPendingOps();
      }
      setError(formatApiErrorMessage(e) || "Amal tasdiqlanmadi");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Qabul va davomat</h1>
          <p className="text-charcoal-600">
            Har bir qabulda bajarilgan xizmat va davomat alohida saqlanadi.
          </p>
        </div>
        {canManage && (
          <Button
            onClick={() => {
              setOpen(true);
              setError("");
              setNewDate(date);
              setRescheduledFrom("");
            }}
          >
            Qabul qo‘shish
          </Button>
        )}
      </div>
      {!api.workflow.enabled && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 p-4 bg-amber-50 text-amber-900"
        >
          {WORKFLOW_UNAVAILABLE} Avvalgi davomat tarixi bola kartasida
          saqlanadi.
        </p>
      )}
      <div className="flex flex-wrap gap-3 items-end">
        <Input
          label="Sana"
          type="date"
          value={date}
          onChange={(e) => {
            if (e.target.value) setDate(e.target.value);
          }}
        />
        <div className="flex gap-2">
          <Button
            variant={mode === "day" ? "primary" : "secondary"}
            onClick={() => setMode("day")}
          >
            Kun
          </Button>
          <Button
            variant={mode === "week" ? "primary" : "secondary"}
            onClick={() => setMode("week")}
          >
            Hafta
          </Button>
        </div>
        <Input
          label="Bola yoki xizmat"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="text-sm font-semibold">
          Davomat
          <select
            className="block mt-1 min-h-11 border rounded-lg p-2"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">Barchasi</option>
            <option value="PRESENT">Keldi</option>
            <option value="ABSENT">Kelmadi</option>
          </select>
        </label>
        <Button variant="secondary" onClick={() => void refresh()}>
          Yangilash
        </Button>
      </div>
      {pendingOps.length > 0 && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2 text-sm text-amber-950">
          <p className="font-semibold">Tugallanmagan davomat amallari ({pendingOps.length})</p>
          {pendingOps.map((op) => {
            const p = op.payload as { id?: string; status?: "PRESENT" | "ABSENT"; note?: string };
            const apt = appointments.find((a) => a.id === op.operationId);
            const childName =
              children.find((c) => c.id === apt?.childId)?.fullName || apt?.childName || "Bola";
            return (
              <div key={op.idempotencyKey} className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-200/70">
                <span>
                  {childName}: {p.status === "PRESENT" ? "Keldi" : "Kelmadi"} (versiya {op.expectedVersion ?? "—"})
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={busy || !api.workflow.enabled}
                    onClick={() =>
                      void runCommit(
                        { id: op.operationId, version: op.expectedVersion },
                        p.status || "PRESENT",
                        p.note || "",
                      )
                    }
                  >
                    Qayta yuborish
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      clearPendingOperation(userId, "reception-commit", op.operationId);
                      syncPendingOps();
                    }}
                  >
                    Bekor qilish
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {error && !open && !selected && (
        <p role="alert" className="text-danger-main">
          {error}
        </p>
      )}
      <div className="space-y-3">
        {rows.map((a) => {
          const recorded = attendance.find((r) => r.appointmentId === a.id);
          return (
            <article
              key={a.id}
              className="p-5 rounded-xl bg-white border border-warm-200 space-y-3"
            >
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <h2 className="font-bold text-lg">
                    {children.find((c) => c.id === a.childId)?.fullName ||
                      a.childName ||
                      "Bola"}
                  </h2>
                  <p>
                    {a.date} · {a.startTime || "Vaqt belgilanmagan"}
                  </p>
                </div>
                <div>
                  <p className="font-semibold">
                    {a.serviceName ||
                      services.find((s) => s.id === a.serviceId)?.name ||
                      "Xizmat"}
                  </p>
                  <p>
                    {a.durationMinutes ?? "—"} daqiqa ·{" "}
                    {a.price === undefined
                      ? "Narx tasdiqlanmagan"
                      : formatCurrency(a.price)}
                  </p>
                </div>
              </div>
              <p>
                {a.attendanceStatus === "PRESENT"
                  ? "Keldi"
                  : a.attendanceStatus === "ABSENT"
                    ? "Kelmadi"
                    : "Belgilanmagan"}
                {a.actualArrivalTime
                  ? ` · Kelgan vaqt: ${formatDateTime(a.actualArrivalTime)}`
                  : ""}
              </p>
              {recorded?.note && <p>Izoh: {recorded.note}</p>}
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  {(["PRESENT", "ABSENT"] as const).map((value) => (
                    <Button
                      key={value}
                      variant={value === "PRESENT" ? "primary" : "secondary"}
                      disabled={
                        !api.workflow.enabled ||
                        busy ||
                        !Number.isInteger(a.version) ||
                        !a.assignmentId
                      }
                      onClick={() => {
                        setSelected(a);
                        setStatus(value);
                        setNote(recorded?.note || "");
                        setError("");
                      }}
                    >
                      {value === "PRESENT" ? "Keldi" : "Kelmadi"}
                    </Button>
                  ))}
                  {a.attendanceStatus === "ABSENT" && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setChildId(a.childId);
                        setAssignmentId(a.assignmentId || "");
                        setRescheduledFrom(a.id);
                        setNewDate(date);
                        setTime("");
                        setOpen(true);
                        void loadAssignments(a.childId);
                      }}
                    >
                      Boshqa kunga ko‘chirish
                    </Button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {!rows.length && (
        <div className="p-6 border rounded-xl bg-white space-y-3">
          <p>
            {api.workflow.enabled
              ? "Tanlangan davrda qabul yo‘q."
              : "Qabullar serverga ulangach shu yerda ko‘rinadi."}
          </p>
          <Link
            className="text-brand-600 font-semibold min-h-11 inline-flex items-center"
            to="/dashboard/super-admin/children"
          >
            Bola kartasini ochish →
          </Link>
        </div>
      )}
      <Modal
        isOpen={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={
          rescheduledFrom ? "Qabulni boshqa kunga ko‘chirish" : "Qabul qo‘shish"
        }
      >
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const data = {
              childId,
              assignmentId,
              date: newDate,
              startTime: time || null,
              rescheduledFrom: rescheduledFrom || undefined,
            };
            if (
              !childId ||
              !assignmentId ||
              !isValidCalendarDate(newDate) ||
              (time !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
            ) {
              setError("Bola, biriktirilgan xizmat, sana va vaqtni tekshiring.");
              return;
            }
            void runCreate(
              data,
              `create:${childId}:${assignmentId}:${newDate}:${time || "any"}`,
            );
          }}
        >
          <label className="block text-sm font-semibold">
            Bola
            <select
              required
              disabled={Boolean(rescheduledFrom) || assignmentsLoading}
              className="block min-h-11 border rounded-lg p-2 w-full mt-1"
              value={childId}
              onChange={(e) => {
                setChildId(e.target.value);
                setAssignmentId("");
                if (e.target.value) void loadAssignments(e.target.value);
              }}
            >
              <option value="">Bolani tanlang</option>
              {children
                .filter((c) => c.status === "ACTIVE")
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Biriktirilgan xizmat
            <select
              required
              disabled={Boolean(rescheduledFrom)}
              className="block min-h-11 border rounded-lg p-2 w-full mt-1"
              value={assignmentId}
              onChange={(e) => setAssignmentId(e.target.value)}
            >
              <option value="">Xizmatni tanlang</option>
              {availableAssignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.serviceName ||
                      services.find((s) => s.id === a.serviceId)?.name}{" "}
                    · qolgan {a.totalSessions - a.completedSessions} seans
                  </option>
                ))}
            </select>
          </label>
          {childId && assignmentsLoading && (
            <p role="status" className="text-sm text-charcoal-600">
              Biriktirilgan xizmatlar yuklanmoqda…
            </p>
          )}
          {childId && assignmentsError && (
            <div role="alert" className="space-y-2 text-danger-main">
              <p>{assignmentsError}</p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void loadAssignments(childId)}
              >
                Xizmatlarni qayta yuklash
              </Button>
            </div>
          )}
          {childId &&
            !assignmentsLoading &&
            !assignmentsError &&
            availableAssignments.length === 0 && (
              <p role="status" className="text-sm text-charcoal-600">
                Bu bolaga faol xizmat biriktirilmagan yoki seanslari tugagan.
                Davomatdan oldin xizmatni bolaning kartasida biriktiring.
              </p>
            )}
          <Input
            label="Qabul sanasi"
            type="date"
            required
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
          />
          <Input
            label="Qabul vaqti (ixtiyoriy)"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
          <p className="text-sm">
            Xizmat biriktirilmagan bo‘lsa, avval bola kartasidan biriktiring.
          </p>
          {(!api.workflow.enabled || error) && (
            <p role="alert" className="text-danger-main">
              {error || WORKFLOW_UNAVAILABLE}
            </p>
          )}
          <Button type="submit" disabled={busy || !api.workflow.enabled}>
            {busy ? "Saqlanmoqda…" : "Qabulni saqlash"}
          </Button>
        </form>
      </Modal>
      <Modal
        isOpen={Boolean(selected)}
        onClose={() => {
          if (!busy) setSelected(null);
        }}
        title={
          status === "PRESENT"
            ? "Xizmat bajarilganini tasdiqlash"
            : "Kelmaganini belgilash"
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (selected) void runCommit(selected, status, note);
          }}
        >
          <p>
            {status === "PRESENT"
              ? "Xizmat bajarildi: bitta seans sarflanadi va xizmat narxi oila hisobidan yechiladi."
              : "Kelmadi: xizmat haqi va seans sarfi hisoblanmaydi."}
          </p>
          {selected?.attendanceStatus === "PRESENT" && status === "ABSENT" && (
            <p className="text-amber-900 bg-amber-50 p-3 rounded-lg">
              Avvalgi xizmat haqi qaytariladi va seans tiklanadi. Tarixda
              qaytarish yozuvi qoladi.
            </p>
          )}
          {selected?.attendanceStatus === status && (
            <p>
              Holat o‘zgarmasa, faqat izoh yangilanadi. Qayta pul yechilmaydi.
            </p>
          )}
          <Input
            label="Izoh (ixtiyoriy)"
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {error && (
            <p role="alert" className="text-danger-main">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy || !api.workflow.enabled}>
            {busy ? "Tasdiqlanmoqda…" : "Tasdiqlash"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}

import { useState } from "react";
import { useStore } from "@/store";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/primitives";
import { getCenterDateString } from "@/utils";
import { isValidCalendarDate, isValidChildName } from "@/utils/form-validation";
import type { Child } from "@/types";
import { formatApiErrorMessage } from "@/services/api";
export function CreateChildForm({
  onSuccess,
  onCancel,
  defaultParentId,
}: {
  onSuccess: (child: Child) => void;
  onCancel: () => void;
  defaultParentId?: string;
}) {
  const parents = useStore((s) => s.parents);
  const create = useStore((s) => s.createChild);
  const [name, setName] = useState("");
  const [birth, setBirth] = useState("");
  const [gender, setGender] = useState<"MALE" | "FEMALE">("MALE");
  const [parent, setParent] = useState(defaultParentId || "");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const todayStr = getCenterDateString();
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        if (
          !isValidChildName(name) ||
          !isValidCalendarDate(birth) ||
          birth > todayStr ||
          !parent ||
          address.trim().length > 500 ||
          notes.trim().length > 5000
        ) {
          setError("Bola ismi, tug‘ilgan sana va ota-onani tekshiring.");
          return;
        }
        setBusy(true);
        setError("");
        try {
          const trimmedAddress = address.trim();
          const trimmedNotes = notes.trim();
          const child = await create({
            fullName: name.trim(),
            dateOfBirth: birth,
            gender,
            parentId: parent,
            ...(trimmedAddress ? { address: trimmedAddress } : {}),
            ...(trimmedNotes ? { notes: trimmedNotes } : {}),
          } as Omit<Child, "id" | "createdAt">);
          onSuccess(child);
        } catch (e) {
          setError(formatApiErrorMessage(e) || "Bola saqlanmadi");
        } finally {
          setBusy(false);
        }
      }}
    >
      <Input
        label="To‘liq ism"
        required
        minLength={1}
        maxLength={201}
        autoComplete="name"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Input
        label="Tug‘ilgan sana"
        type="date"
        required
        max={todayStr}
        value={birth}
        onChange={(e) => setBirth(e.target.value)}
      />
      <label className="block text-sm font-semibold">
        Jinsi
        <select
          className="block w-full min-h-11 border rounded-lg p-2 mt-1"
          value={gender}
          onChange={(e) => setGender(e.target.value as "MALE" | "FEMALE")}
        >
          <option value="MALE">O‘g‘il</option>
          <option value="FEMALE">Qiz</option>
        </select>
      </label>
      <label className="block text-sm font-semibold">
        Ota-ona
        <select
          required
          className="block w-full min-h-11 border rounded-lg p-2 mt-1"
          value={parent}
          onChange={(e) => setParent(e.target.value)}
        >
          <option value="">Ota-onani tanlang</option>
          {parents
            .filter((p) => p.status !== "ARCHIVED")
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName} · {p.phone}
              </option>
            ))}
        </select>
      </label>
      <Input
        label="Manzil (ixtiyoriy)"
        maxLength={500}
        value={address}
        onChange={(e) => setAddress(e.target.value)}
      />
      <label className="block text-sm font-semibold">
        Qo‘shimcha ma’lumotlar
        <textarea
          className="block w-full border rounded-lg p-3 mt-1"
          rows={3}
          maxLength={5000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      <p className="text-sm text-charcoal-600">
        Saqlagandan keyin xizmat va seanslarni bola kartasidan biriktirasiz.
      </p>
      {error && (
        <p role="alert" className="text-danger-main">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          variant="secondary"
          type="button"
          disabled={busy}
          onClick={onCancel}
        >
          Bekor qilish
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Saqlanmoqda…" : "Bolani saqlash"}
        </Button>
      </div>
    </form>
  );
}

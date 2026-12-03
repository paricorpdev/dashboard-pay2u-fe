"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CreditCard, Pencil, Plus, Power, Trash2, X } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Label, LoadingBlock, Select } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import type { ServiceMaster, ServiceMasterRequest } from "@/lib/types";
import { formatCurrency, formatDateTime } from "@/lib/utils";

const PAGE_SIZE = 10;

interface FormState {
  code: string;
  displayName: string;
  provider: string;
  methodType: ServiceMaster["method_type"];
  providerMethodCode: string;
  feeType: ServiceMaster["fee_type"];
  feeValue: string;
  minAmount: string;
  maxAmount: string;
  isActive: boolean;
}

const emptyForm: FormState = {
  code: "",
  displayName: "",
  provider: "pay2u",
  methodType: "VA",
  providerMethodCode: "",
  feeType: "FIXED",
  feeValue: "0",
  minAmount: "1",
  maxAmount: "",
  isActive: true,
};

function toRequest(form: FormState): ServiceMasterRequest {
  return {
    code: form.code.trim().toUpperCase(),
    display_name: form.displayName.trim(),
    provider: form.provider.trim().toLowerCase(),
    method_type: form.methodType,
    provider_method_code: form.providerMethodCode.trim(),
    fee_type: form.feeType,
    fee_value: Number(form.feeValue),
    min_amount: Number(form.minAmount),
    max_amount: form.maxAmount.trim() ? Number(form.maxAmount) : null,
    is_active: form.isActive,
  };
}

function formFromRow(row: ServiceMaster): FormState {
  return {
    code: row.code,
    displayName: row.display_name,
    provider: row.provider,
    methodType: row.method_type,
    providerMethodCode: row.provider_method_code,
    feeType: row.fee_type,
    feeValue: String(row.fee_value),
    minAmount: String(row.min_amount),
    maxAmount: row.max_amount === null ? "" : String(row.max_amount),
    isActive: row.is_active,
  };
}

function formatFee(row: ServiceMaster): string {
  if (row.fee_type === "FIXED") return formatCurrency(row.fee_value);
  return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 4 }).format(row.fee_value * 100)}%`;
}

export default function ServicesPage() {
  const [rows, setRows] = useState<ServiceMaster[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceMaster | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await api.serviceMasters.list());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memuat master layanan.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesSearch = !query || [
        row.code,
        row.display_name,
        row.provider,
        row.provider_method_code,
        row.method_type,
      ].some((value) => value.toLowerCase().includes(query));
      const matchesStatus = statusFilter === "" || row.is_active === (statusFilter === "active");
      return matchesSearch && matchesStatus;
    });
  }, [rows, search, statusFilter]);

  const totalPage = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pageRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  useEffect(() => {
    if (page > totalPage) setPage(totalPage);
  }, [page, totalPage]);

  function startCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
    setError(null);
    setSuccess(null);
  }

  function startEdit(row: ServiceMaster) {
    setEditing(row);
    setForm(formFromRow(row));
    setFormOpen(true);
    setError(null);
    setSuccess(null);
  }

  function closeForm() {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(false);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const request = toRequest(form);
      if (editing) {
        await api.serviceMasters.update(editing.code, request);
        setSuccess(`Layanan ${request.code} berhasil diperbarui.`);
      } else {
        await api.serviceMasters.create(request);
        setSuccess(`Layanan ${request.code} berhasil ditambahkan.`);
      }
      closeForm();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan master layanan.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(row: ServiceMaster) {
    const nextActive = !row.is_active;
    if (!window.confirm(`${nextActive ? "Aktifkan" : "Nonaktifkan"} layanan ${row.code}?`)) return;
    setError(null);
    setSuccess(null);
    setBusyCode(row.code);
    try {
      await api.serviceMasters.update(row.code, {
        ...toRequest(formFromRow(row)),
        is_active: nextActive,
      });
      setSuccess(`Layanan ${row.code} ${nextActive ? "diaktifkan" : "dinonaktifkan"}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengubah status layanan.");
    } finally {
      setBusyCode(null);
    }
  }

  async function remove(row: ServiceMaster) {
    if (!window.confirm(`Hapus layanan ${row.code}? Layanan harus nonaktif dan belum pernah memiliki transaksi.`)) return;
    setError(null);
    setSuccess(null);
    setBusyCode(row.code);
    try {
      await api.serviceMasters.remove(row.code);
      setSuccess(`Layanan ${row.code} berhasil dihapus.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus layanan.");
    } finally {
      setBusyCode(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-foreground">Master Layanan</h2>
          <p className="text-sm text-muted-foreground">
            Atur metode pembayaran, harga admin, batas nominal, dan status layanan.
          </p>
        </div>
        {!formOpen ? (
          <Button onClick={startCreate}>
            <Plus className="h-4 w-4" /> Tambah Layanan
          </Button>
        ) : null}
      </div>

      {error ? <div className="rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {success ? <div className="rounded-2xl border border-success/30 bg-success/5 px-4 py-3 text-sm text-success">{success}</div> : null}

      {formOpen ? (
        <Card>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">{editing ? "Edit Layanan" : "Tambah Layanan"}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Harga tipe tetap memakai rupiah; harga tipe rate memakai angka desimal, misalnya 0,007 untuk 0,70%.
              </p>
            </div>
            <Button type="button" variant="ghost" onClick={closeForm} title="Tutup form">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <form onSubmit={submit} className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <div>
              <Label htmlFor="service-code">Kode layanan</Label>
              <Input id="service-code" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} required maxLength={50} disabled={Boolean(editing)} />
            </div>
            <div>
              <Label htmlFor="service-name">Nama layanan</Label>
              <Input id="service-name" value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} required maxLength={100} />
            </div>
            <div>
              <Label htmlFor="service-provider">Provider</Label>
              <Input id="service-provider" value={form.provider} onChange={(event) => setForm({ ...form, provider: event.target.value })} required maxLength={50} />
            </div>
            <div>
              <Label htmlFor="service-type">Tipe layanan</Label>
              <Select id="service-type" value={form.methodType} onChange={(event) => setForm({ ...form, methodType: event.target.value as FormState["methodType"] })}>
                <option value="VA">Virtual Account</option>
                <option value="QRIS">QRIS</option>
                <option value="CC">Credit Card</option>
                <option value="TRANSFER">Transfer</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="provider-method-code">Kode metode provider</Label>
              <Input id="provider-method-code" value={form.providerMethodCode} onChange={(event) => setForm({ ...form, providerMethodCode: event.target.value })} required maxLength={100} />
            </div>
            <div>
              <Label htmlFor="fee-type">Tipe harga admin</Label>
              <Select id="fee-type" value={form.feeType} onChange={(event) => setForm({ ...form, feeType: event.target.value as FormState["feeType"] })}>
                <option value="FIXED">Nominal tetap (Rp)</option>
                <option value="RATE">Persentase</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="fee-value">Harga admin {form.feeType === "FIXED" ? "(Rp)" : "(desimal)"}</Label>
              <Input id="fee-value" type="number" min="0" step="0.000001" value={form.feeValue} onChange={(event) => setForm({ ...form, feeValue: event.target.value })} required />
            </div>
            <div>
              <Label htmlFor="min-amount">Nominal minimum (Rp)</Label>
              <Input id="min-amount" type="number" min="1" step="1" value={form.minAmount} onChange={(event) => setForm({ ...form, minAmount: event.target.value })} required />
            </div>
            <div>
              <Label htmlFor="max-amount">Nominal maksimum (Rp, opsional)</Label>
              <Input id="max-amount" type="number" min={form.minAmount || "1"} step="1" value={form.maxAmount} onChange={(event) => setForm({ ...form, maxAmount: event.target.value })} />
            </div>
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-foreground">
              <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} className="h-4 w-4 accent-primary" />
              Layanan aktif
            </label>
            <div className="flex items-end gap-2 md:col-span-2 xl:col-span-3">
              <Button type="submit" loading={saving}>{editing ? "Simpan Perubahan" : "Tambah Layanan"}</Button>
              <Button type="button" variant="secondary" onClick={closeForm} disabled={saving}>Batal</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Label htmlFor="service-search">Cari layanan</Label>
            <Input id="service-search" placeholder="Kode, nama, provider…" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <div className="w-full sm:w-48">
            <Label htmlFor="service-status">Status</Label>
            <Select id="service-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </Select>
          </div>
        </div>

        {loading && rows.length === 0 ? (
          <LoadingBlock label="Memuat master layanan…" />
        ) : filteredRows.length === 0 ? (
          <EmptyState
            icon={<CreditCard className="h-6 w-6" />}
            title={rows.length === 0 ? "Belum ada master layanan" : "Layanan tidak ditemukan"}
            description={rows.length === 0 ? "Tambahkan layanan pembayaran dan atur harga adminnya." : "Ubah kata kunci atau filter status."}
            action={rows.length === 0 ? <Button onClick={startCreate}><Plus className="h-4 w-4" /> Tambah Layanan</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-3 pr-4 font-medium">Layanan</th>
                  <th className="pb-3 pr-4 font-medium">Provider</th>
                  <th className="pb-3 pr-4 font-medium">Harga Admin</th>
                  <th className="pb-3 pr-4 font-medium">Batas Nominal</th>
                  <th className="pb-3 pr-4 font-medium">Status</th>
                  <th className="pb-3 pr-4 font-medium">Diperbarui</th>
                  <th className="pb-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.code} className="border-b border-border/50 last:border-0">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-foreground">{row.display_name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{row.code} · {row.method_type}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="text-foreground">{row.provider}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{row.provider_method_code}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-foreground">{formatFee(row)}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{row.fee_type === "FIXED" ? "Nominal tetap" : "Persentase"}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-muted-foreground">
                      {formatCurrency(row.min_amount)} – {row.max_amount === null ? "Tanpa batas" : formatCurrency(row.max_amount)}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge tone={row.is_active ? "success" : "danger"}>{row.is_active ? "Aktif" : "Nonaktif"}</Badge>
                    </td>
                    <td className="py-3 pr-4 text-xs text-muted-foreground">{formatDateTime(row.updated_at)}</td>
                    <td className="py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" title="Edit layanan" aria-label={`Edit ${row.code}`} disabled={busyCode === row.code} onClick={() => startEdit(row)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" title={row.is_active ? "Nonaktifkan" : "Aktifkan"} aria-label={`${row.is_active ? "Nonaktifkan" : "Aktifkan"} ${row.code}`} disabled={busyCode === row.code || saving} onClick={() => void toggleStatus(row)}>
                          <Power className="h-4 w-4" />
                        </Button>
                        {!row.is_active ? (
                          <Button variant="ghost" title="Hapus layanan" aria-label={`Hapus ${row.code}`} disabled={busyCode === row.code || saving} onClick={() => void remove(row)}>
                            <Trash2 className="h-4 w-4 text-danger" />
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 flex items-center justify-between gap-4">
              <p className="text-xs text-muted-foreground">
                Menampilkan {filteredRows.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filteredRows.length)} dari {filteredRows.length} layanan · Halaman {page} dari {totalPage}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="secondary" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Halaman sebelumnya">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="secondary" disabled={page >= totalPage || loading} onClick={() => setPage((value) => Math.min(totalPage, value + 1))} aria-label="Halaman berikutnya">
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

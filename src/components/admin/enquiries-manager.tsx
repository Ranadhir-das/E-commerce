"use client";

import { useState, type FormEvent } from "react";
import { Eye, Search } from "lucide-react";
import { AdminPanel } from "@/components/admin/admin-primitives";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextInput } from "@/components/ui/form-controls";
import { ResponsiveTable, type TableColumn } from "@/components/ui/table";
import { AdminApiError, adminFetch, formatAdminDateTime } from "@/lib/admin-api";
import type { AdminEnquiryDTO } from "@/server/services/admin-enquiries.service";

const TYPE_LABELS: Record<AdminEnquiryDTO["enquiryType"], string> = {
  GENERAL: "General Contact",
  DEALERSHIP: "Dealership",
  NETWORK_MARKETING: "Network Marketing",
  CAREER: "Career",
};

export function EnquiriesManager({
  initialItems,
  initialCounts,
}: {
  initialItems: AdminEnquiryDTO[];
  initialCounts: {
    totalAll: number;
    newCount: number;
    inProgressCount: number;
    respondedCount: number;
    closedCount: number;
  };
}) {
  const [items, setItems] = useState<AdminEnquiryDTO[]>(initialItems);
  const [counts, setCounts] = useState(initialCounts);
  const [q, setQ] = useState("");
  const [enquiryType, setEnquiryType] = useState("");
  const [status, setStatus] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(false);

  const [selected, setSelected] = useState<AdminEnquiryDTO | null>(initialItems[0] ?? null);
  const [editStatus, setEditStatus] = useState<AdminEnquiryDTO["status"]>(
    initialItems[0]?.status ?? "NEW",
  );
  const [editNotes, setEditNotes] = useState(initialItems[0]?.adminNotes ?? "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function refresh(options: { clearFeedback?: boolean } = {}) {
    setLoading(true);
    if (options.clearFeedback !== false) {
      setFeedback(null);
    }
    try {
      const params = new URLSearchParams({ page: "1", limit: "40" });
      if (q.trim()) params.set("q", q.trim());
      if (enquiryType) params.set("enquiryType", enquiryType);
      if (status) params.set("status", status);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);

      const data = await adminFetch<{
        items: AdminEnquiryDTO[];
        counts: typeof initialCounts;
      }>(`/api/v1/admin/enquiries?${params.toString()}`);

      setItems(data.items);
      setCounts(data.counts);
      if (selected) {
        const refreshedSelected = data.items.find((i) => i.id === selected.id);
        if (refreshedSelected) {
          setSelected(refreshedSelected);
        }
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to load enquiries.",
      });
    } finally {
      setLoading(false);
    }
  }

  function selectEnquiry(item: AdminEnquiryDTO) {
    setSelected(item);
    setEditStatus(item.status);
    setEditNotes(item.adminNotes ?? "");
    setFeedback(null);
  }

  async function handleSaveEnquiry(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await adminFetch<{ enquiry: AdminEnquiryDTO }>(
        `/api/v1/admin/enquiries/${selected.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: editStatus,
            adminNotes: editNotes.trim() || null,
          }),
        },
      );
      setSelected(res.enquiry);
      setFeedback({ type: "success", text: `Enquiry updated to ${res.enquiry.status}.` });
      await refresh({ clearFeedback: false });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof AdminApiError ? err.message : "Failed to update enquiry.",
      });
    } finally {
      setSaving(false);
    }
  }

  const columns: readonly TableColumn<AdminEnquiryDTO>[] = [
    {
      key: "sender",
      header: "Sender & Subject",
      isRowHeader: true,
      render: (e) => (
        <div>
          <p className="font-medium text-[#202820]">{e.fullName}</p>
          <p className="text-xs text-[#525951]">
            {e.email} · {e.phone}
          </p>
          {e.subject && <p className="text-xs font-medium text-[#12372A]">{e.subject}</p>}
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (e) => <Badge tone="cream">{TYPE_LABELS[e.enquiryType]}</Badge>,
    },
    {
      key: "status",
      header: "Status",
      render: (e) => (
        <Badge
          tone={
            e.status === "NEW"
              ? "danger"
              : e.status === "IN_PROGRESS"
                ? "warning"
                : e.status === "RESPONDED"
                  ? "herbal"
                  : "neutral"
          }
        >
          {e.status.replace("_", " ")}
        </Badge>
      ),
    },
    {
      key: "received",
      header: "Received",
      render: (e) => (
        <span className="text-xs text-[#525951]">{formatAdminDateTime(e.createdAt)}</span>
      ),
    },
    {
      key: "actions",
      header: "Review",
      align: "right",
      render: (e) => (
        <Button variant="secondary" size="sm" onClick={() => selectEnquiry(e)}>
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Open
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-[6px] border border-[#E4DCC8] bg-white p-3.5">
          <p className="text-xs font-semibold uppercase text-[#525951]">All Enquiries</p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#12372A]">
            {counts.totalAll}
          </p>
        </div>
        <div className="rounded-[6px] border border-[#E4AAAA] bg-[#FDF0F0]/50 p-3.5">
          <p className="text-xs font-semibold uppercase text-[#8F1919]">New</p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#8F1919]">
            {counts.newCount}
          </p>
        </div>
        <div className="rounded-[6px] border border-[#DEC18E] bg-[#FDF5E7]/60 p-3.5">
          <p className="text-xs font-semibold uppercase text-[#7A4107]">In Progress</p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#7A4107]">
            {counts.inProgressCount}
          </p>
        </div>
        <div className="rounded-[6px] border border-[#C5D1B2] bg-[#EDF2E5]/60 p-3.5">
          <p className="text-xs font-semibold uppercase text-[#3F4F28]">Responded</p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#3F4F28]">
            {counts.respondedCount}
          </p>
        </div>
        <div className="rounded-[6px] border border-[#D7DBD6] bg-[#F2F3F1]/70 p-3.5">
          <p className="text-xs font-semibold uppercase text-[#3B403A]">Closed</p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#3B403A]">
            {counts.closedCount}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-[6px] border border-[#E4DCC8] bg-white p-4 md:grid-cols-12 md:items-end">
        <div className="md:col-span-3">
          <TextInput
            label="Search inbox"
            placeholder="Name, email, phone, city…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="md:col-span-2">
          <SelectField
            label="Enquiry Type"
            value={enquiryType}
            options={[
              { value: "", label: "All types" },
              { value: "GENERAL", label: "General Contact" },
              { value: "DEALERSHIP", label: "Dealership" },
              { value: "NETWORK_MARKETING", label: "Network Marketing" },
              { value: "CAREER", label: "Career" },
            ]}
            onChange={(e) => setEnquiryType(e.target.value)}
          />
        </div>
        <div className="md:col-span-2">
          <SelectField
            label="Status"
            value={status}
            options={[
              { value: "", label: "All statuses" },
              { value: "NEW", label: "New" },
              { value: "IN_PROGRESS", label: "In Progress" },
              { value: "RESPONDED", label: "Responded" },
              { value: "CLOSED", label: "Closed" },
            ]}
            onChange={(e) => setStatus(e.target.value)}
          />
        </div>
        <div className="md:col-span-2">
          <TextInput
            label="From Date"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div className="md:col-span-2">
          <TextInput
            label="To Date"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
        <div className="md:col-span-1">
          <Button
            variant="primary"
            size="md"
            loading={loading}
            className="w-full"
            onClick={() => void refresh()}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Split Inbox & Detail Workspace */}
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <ResponsiveTable
            caption={`Enquiries (${items.length})`}
            columns={columns}
            rows={items}
            rowKey={(e) => e.id}
            emptyMessage="No enquiries match the active filters."
          />
        </div>

        <div className="xl:col-span-5">
          <AdminPanel title="Enquiry Detail & Follow-Up">
            {feedback && (
              <Alert variant={feedback.type} className="mb-4">
                {feedback.text}
              </Alert>
            )}
            {!selected ? (
              <p className="py-8 text-center text-sm text-[#525951]">
                Select an enquiry from the inbox to read the complete message and update its
                handling status.
              </p>
            ) : (
              <div className="space-y-4" data-testid="enquiry-detail-panel">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EFE8D7] pb-3">
                  <div>
                    <Badge tone="cream">{TYPE_LABELS[selected.enquiryType]}</Badge>
                    <h3 className="mt-1.5 text-lg font-semibold text-[#12372A]">
                      {selected.fullName}
                    </h3>
                    <p className="text-xs text-[#525951]">
                      Received {formatAdminDateTime(selected.createdAt)}
                    </p>
                  </div>
                  <Badge
                    tone={
                      selected.status === "NEW"
                        ? "danger"
                        : selected.status === "IN_PROGRESS"
                          ? "warning"
                          : selected.status === "RESPONDED"
                            ? "herbal"
                            : "neutral"
                    }
                  >
                    {selected.status.replace("_", " ")}
                  </Badge>
                </div>

                <dl className="grid gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold text-[#525951]">Email</dt>
                    <dd className="break-all text-[#202820]">{selected.email}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[#525951]">Phone</dt>
                    <dd className="text-[#202820]">{selected.phone}</dd>
                  </div>
                  {(selected.city || selected.state) && (
                    <div>
                      <dt className="font-semibold text-[#525951]">Location</dt>
                      <dd className="text-[#202820]">
                        {[selected.city, selected.state].filter(Boolean).join(", ")}
                      </dd>
                    </div>
                  )}
                  {selected.companyOrExperience && (
                    <div>
                      <dt className="font-semibold text-[#525951]">Company / Experience</dt>
                      <dd className="text-[#202820]">{selected.companyOrExperience}</dd>
                    </div>
                  )}
                </dl>

                <div className="rounded-[6px] border border-[#E4DCC8] bg-[#FAF7EF] p-4">
                  {selected.subject && (
                    <p className="mb-1.5 text-sm font-semibold text-[#12372A]">
                      {selected.subject}
                    </p>
                  )}
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#202820]">
                    {selected.message}
                  </p>
                </div>

                <form onSubmit={handleSaveEnquiry} className="space-y-4 border-t border-[#EFE8D7] pt-4">
                  <SelectField
                    label="Workflow Status"
                    value={editStatus}
                    options={[
                      { value: "NEW", label: "New" },
                      { value: "IN_PROGRESS", label: "In Progress" },
                      { value: "RESPONDED", label: "Responded" },
                      { value: "CLOSED", label: "Closed" },
                    ]}
                    onChange={(e) =>
                      setEditStatus(e.target.value as AdminEnquiryDTO["status"])
                    }
                  />
                  <TextAreaField
                    label="Internal Administrative Notes"
                    rows={4}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Record call date, follow-up summary, or resolution details…"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    loading={saving}
                    data-testid="save-enquiry-btn"
                  >
                    Save Status &amp; Notes
                  </Button>
                </form>
              </div>
            )}
          </AdminPanel>
        </div>
      </div>
    </div>
  );
}

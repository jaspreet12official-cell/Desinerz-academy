import { useMemo, useState } from "react";

const initialData = [
  { id: 1, name: "Priya Kapoor", course: "UI/UX Designing", issued: "15 Jun 2026", valid: true },
  { id: 2, name: "Rahul Sharma", course: "Graphic Designing", issued: "20 Jun 2026", valid: true },
  { id: 3, name: "Anjali Nair", course: "Web Development", issued: "01 Jul 2026", valid: false },
  { id: 4, name: "Vikram Tiwari", course: "Digital Marketing", issued: "10 Jul 2026", valid: true },
];

const FILTERS = ["All", "Valid", "Revoked"];

const initials = (name) =>
  name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

function StatusBadge({ valid }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        valid ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${valid ? "bg-emerald-500" : "bg-rose-500"}`} />
      {valid ? "Valid" : "Revoked"}
    </span>
  );
}

function IssueModal({ onClose, onIssue }) {
  const [form, setForm] = useState({ name: "", course: "", file: null });
  const [error, setError] = useState("");

  const submit = () => {
    if (!form.name.trim() || !form.course.trim()) return setError("Enter the student name and course.");
    if (!form.file) return setError("Choose the certificate PDF to upload.");
    if (form.file.type !== "application/pdf") return setError("Only PDF files are allowed.");
    if (form.file.size > 2 * 1024 * 1024) return setError("File is larger than 2 MB.");
    onIssue({ name: form.name.trim(), course: form.course.trim(), fileName: form.file.name });
  };

  const input =
    "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 placeholder-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="issue-title"
        className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="issue-title" className="text-base font-semibold text-gray-900">Issue certificate</h2>
        <p className="mt-1 text-sm text-gray-500">The student can view and download it after logging in to their portal.</p>

        <div className="mt-5 space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Student name</span>
            <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Neha Verma" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Course</span>
            <input className={input} value={form.course} onChange={(e) => setForm({ ...form, course: e.target.value })} placeholder="e.g. Web Development" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Certificate file</span>
            <input
              type="file"
              accept="application/pdf"
              onChange={(e) => setForm({ ...form, file: e.target.files[0] || null })}
              className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-gray-700 hover:file:bg-gray-200"
            />
            <span className="mt-1 block text-xs text-gray-400">PDF only, up to 2 MB</span>
          </label>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100">Cancel</button>
          <button onClick={submit} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">Issue certificate</button>
        </div>
      </div>
    </div>
  );
}

export default function CertificatePage() {
  const [rows, setRows] = useState(initialData);
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [confirmId, setConfirmId] = useState(null);
  const [showIssue, setShowIssue] = useState(false);

  const counts = useMemo(
    () => ({
      All: rows.length,
      Valid: rows.filter((r) => r.valid).length,
      Revoked: rows.filter((r) => !r.valid).length,
    }),
    [rows]
  );

  const visible = rows.filter((r) => {
    if (filter === "Valid" && !r.valid) return false;
    if (filter === "Revoked" && r.valid) return false;
    const q = query.trim().toLowerCase();
    return !q || r.name.toLowerCase().includes(q) || r.course.toLowerCase().includes(q);
  });

  const setValid = (id, valid) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, valid } : r)));
    setConfirmId(null);
  };

  const issue = ({ name, course }) => {
    const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    setRows((rs) => [{ id: Date.now(), name, course, issued: today, valid: true }, ...rs]);
    setShowIssue(false);
  };

  const linkBtn = "rounded-md px-2 py-1 text-xs font-medium transition-colors";

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Certificates</h1>
          <p className="text-sm text-gray-500">Issued certificates students can download from their portal.</p>
        </div>
        <button
          onClick={() => setShowIssue(true)}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-300"
        >
          Issue certificate
        </button>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
          <div role="tablist" className="flex rounded-lg border border-gray-200 p-0.5">
            {FILTERS.map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  filter === f ? "bg-gray-900 text-white" : "text-gray-500 hover:bg-gray-50"
                }`}
              >
                {f} <span className={filter === f ? "text-gray-300" : "text-gray-400"}>{counts[f]}</span>
              </button>
            ))}
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search student or course"
            aria-label="Search certificates"
            className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-sm placeholder-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 sm:w-60"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500">
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Issued</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {visible.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">
                        {initials(r.name)}
                      </span>
                      <span className="text-sm font-medium text-gray-800">{r.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{r.course}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">{r.issued}</td>
                  <td className="px-4 py-3"><StatusBadge valid={r.valid} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {confirmId === r.id ? (
                        <>
                          <span className="mr-1 text-xs text-gray-500">{r.valid ? "Revoke this certificate?" : "Restore it?"}</span>
                          <button onClick={() => setValid(r.id, !r.valid)} className={`${linkBtn} bg-rose-600 text-white hover:bg-rose-700`}>
                            {r.valid ? "Yes, revoke" : "Yes, restore"}
                          </button>
                          <button onClick={() => setConfirmId(null)} className={`${linkBtn} text-gray-500 hover:bg-gray-100`}>Cancel</button>
                        </>
                      ) : (
                        <>
                          <button disabled={!r.valid} className={`${linkBtn} text-indigo-600 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent`}>View</button>
                          <button disabled={!r.valid} className={`${linkBtn} text-indigo-600 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent`}>Download</button>
                          <button onClick={() => setConfirmId(r.id)} className={`${linkBtn} ${r.valid ? "text-rose-600 hover:bg-rose-50" : "text-gray-600 hover:bg-gray-100"}`}>
                            {r.valid ? "Revoke" : "Restore"}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-gray-500">
                    {rows.length === 0 ? "No certificates issued yet. Use Issue certificate to add the first one." : "No certificates match your search or filter."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showIssue && <IssueModal onClose={() => setShowIssue(false)} onIssue={issue} />}
    </div>
  );
}
import { useMemo } from "react";

const student = {
  name: "Priya Kapoor",
  course: "UI/UX Designing",
  rollNo: "UX-2026-014",
  batch: "Jan 2026 – Jun 2026",
};

const installments = [
  { id: 1, label: "Admission fee", due: "05 Jan 2026", amount: 5000, paid: true, paidOn: "04 Jan 2026" },
  { id: 2, label: "Installment 1", due: "05 Mar 2026", amount: 12000, paid: true, paidOn: "03 Mar 2026" },
  { id: 3, label: "Installment 2", due: "05 May 2026", amount: 12000, paid: true, paidOn: "06 May 2026" },
  { id: 4, label: "Final installment", due: "05 Jul 2026", amount: 6000, paid: false, paidOn: null },
];

const certificate = { issued: "15 Jun 2026", valid: true };

const inr = (n) => "₹" + n.toLocaleString("en-IN");

function StatusPill({ paid, overdue }) {
  const style = paid
    ? "bg-emerald-50 text-emerald-700"
    : overdue
    ? "bg-rose-50 text-rose-700"
    : "bg-amber-50 text-amber-700";
  const dot = paid ? "bg-emerald-500" : overdue ? "bg-rose-500" : "bg-amber-500";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${style}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {paid ? "Paid" : overdue ? "Overdue" : "Due"}
    </span>
  );
}

export default function StudentFeesCertificatePage() {
  const today = new Date("2026-07-12"); // replace with new Date() in production

  const { total, paid, due, progress, rows } = useMemo(() => {
    const total = installments.reduce((s, i) => s + i.amount, 0);
    const paid = installments.filter((i) => i.paid).reduce((s, i) => s + i.amount, 0);
    const rows = installments.map((i) => ({ ...i, overdue: !i.paid && new Date(i.due) < today }));
    return { total, paid, due: total - paid, progress: Math.round((paid / total) * 100), rows };
  }, []);

  const nextDue = rows.find((r) => !r.paid);
  const canDownload = certificate.valid && due === 0;

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      {/* Student header */}
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-600 text-base font-semibold text-white">
          {student.name.split(" ").map((w) => w[0]).join("")}
        </span>
        <div>
          <h1 className="text-lg font-semibold text-gray-900">{student.name}</h1>
          <p className="text-sm text-gray-500">
            {student.course} · Roll no. {student.rollNo} · {student.batch}
          </p>
        </div>
      </div>

      {/* Fee summary */}
      <section className="rounded-xl border border-gray-200 bg-white p-5" aria-labelledby="fee-summary">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="fee-summary" className="text-sm font-medium text-gray-500">Fees paid</h2>
            <p className="mt-1 text-2xl font-semibold text-gray-900">
              {inr(paid)} <span className="text-base font-normal text-gray-400">of {inr(total)}</span>
            </p>
          </div>
          {due > 0 ? (
            <div className="text-right">
              <p className="text-sm text-gray-500">Balance due</p>
              <p className="text-xl font-semibold text-rose-600">{inr(due)}</p>
            </div>
          ) : (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700">All fees cleared</span>
          )}
        </div>

        <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Fees paid">
          <div className="h-full rounded-full bg-indigo-600" style={{ width: `${progress}%` }} />
        </div>

        {nextDue && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-50 px-4 py-3">
            <p className="text-sm text-gray-700">
              {nextDue.label}: <span className="font-medium">{inr(nextDue.amount)}</span> due on {nextDue.due}
            </p>
            <button className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-300">
              Pay {inr(nextDue.amount)}
            </button>
          </div>
        )}
      </section>

      {/* Fee structure */}
      <section className="rounded-xl border border-gray-200 bg-white" aria-labelledby="fee-structure">
        <div className="border-b border-gray-100 px-5 py-4">
          <h2 id="fee-structure" className="text-base font-semibold text-gray-900">Fee structure</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500">
                <th className="px-5 py-3">Payment</th>
                <th className="px-5 py-3">Due date</th>
                <th className="px-5 py-3 text-right">Amount</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-3 text-sm font-medium text-gray-800">{r.label}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-sm text-gray-600">{r.due}</td>
                  <td className="px-5 py-3 text-right text-sm tabular-nums text-gray-800">{inr(r.amount)}</td>
                  <td className="px-5 py-3">
                    <StatusPill paid={r.paid} overdue={r.overdue} />
                    {r.paid && <p className="mt-1 text-xs text-gray-400">on {r.paidOn}</p>}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {r.paid ? (
                      <button className="rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50">Download</button>
                    ) : (
                      <span className="text-xs text-gray-300">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-gray-200">
                <td colSpan={2} className="px-5 py-3 text-sm font-medium text-gray-700">Total course fee</td>
                <td className="px-5 py-3 text-right text-sm font-semibold tabular-nums text-gray-900">{inr(total)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Certificate */}
      <section className="rounded-xl border border-gray-200 bg-white p-5" aria-labelledby="my-certificate">
        <h2 id="my-certificate" className="text-base font-semibold text-gray-900">My certificate</h2>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-dashed border-gray-300 px-5 py-4">
          <div className="flex items-center gap-4">
            <div className={`flex h-14 w-11 items-center justify-center rounded border text-[10px] font-medium ${canDownload ? "border-indigo-200 bg-indigo-50 text-indigo-600" : "border-gray-200 bg-gray-50 text-gray-400"}`}>
              PDF
            </div>
            <div>
              <p className="text-sm font-medium text-gray-800">{student.course} certificate</p>
              {!certificate.valid ? (
                <p className="text-sm text-rose-600">This certificate has been withdrawn. Contact the office.</p>
              ) : due > 0 ? (
                <p className="text-sm text-gray-500">Clear the balance of {inr(due)} to unlock your certificate.</p>
              ) : (
                <p className="text-sm text-gray-500">Issued on {certificate.issued}</p>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              disabled={!canDownload}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent"
            >
              View
            </button>
            <button
              disabled={!canDownload}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-300 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 disabled:hover:bg-gray-200"
            >
              Download certificate
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
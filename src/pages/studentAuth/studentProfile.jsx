
import { useLocation, Navigate } from "react-router-dom";

const inr = (amount = 0) =>
  "₹" + Number(amount).toLocaleString("en-IN");

const formatDate = (date) => {
  if (!date) return "—";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatMonth = (month) => {
  if (!month) return "—";

  const [year, monthNumber] = month.split("-");

  return new Date(
    Number(year),
    Number(monthNumber) - 1
  ).toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
  });
};

function StatusPill({ status, overdue }) {
  const paid = status === "paid";

  const style = paid
    ? "bg-emerald-50 text-emerald-700"
    : overdue
    ? "bg-rose-50 text-rose-700"
    : "bg-amber-50 text-amber-700";

  const dot = paid
    ? "bg-emerald-500"
    : overdue
    ? "bg-rose-500"
    : "bg-amber-500";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${style}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {paid ? "Paid" : overdue ? "Overdue" : "Pending"}
    </span>
  );
}

export default function StudentFeesCertificatePage() {
  const location = useLocation();

  // Data received from backend login response
  const dashboard = location.state?.dashboard;

  // Extract dashboard details
  const student = dashboard?.student;
  const fees = dashboard?.fees;
  const certificate = dashboard?.certificate;

  // Redirect if dashboard data is unavailable
  if (!dashboard || !student) {
    return <Navigate to="/student/login" replace />;
  }

  // Student details
  const studentName = student.name || "Student";

  const courseName =
    student.course ||
    fees?.course ||
    "Course";

  const registrationNo =
    student.registrationNo ||
    fees?.regNo ||
    "—";

  // Fee details
  const total = Number(fees?.total || 0);
  const paid = Number(fees?.paid || 0);
  const due = Number(fees?.due || 0);

  const progress = Number(fees?.progress || 0);

  // Installments
  const installments = fees?.installments || [];

  const rows = installments.map((item) => ({
    ...item,
    status: item.status || (item.paid ? "paid" : "pending"),
    overdue: Boolean(item.overdue),
  }));

  const nextDue = rows.find(
    (item) => item.status !== "paid"
  );

  // Certificate
  const canDownload = Boolean(certificate?.canDownload);

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">

      {/* Student Header */}

      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-600 text-base font-semibold text-white">
          {studentName
            .split(" ")
            .map((word) => word[0])
            .join("")
            .toUpperCase()}
        </span>

        <div>
          <h1 className="text-lg font-semibold text-gray-900">
            {studentName}
          </h1>

          <p className="text-sm text-gray-500">
            {courseName} · Registration No. {registrationNo}
          </p>
        </div>
      </div>

      {/* Fee Summary */}

      <section className="rounded-xl border border-gray-200 bg-white p-5">

        <div className="flex flex-wrap items-start justify-between gap-4">

          <div>
            <h2 className="text-sm font-medium text-gray-500">
              Fees paid
            </h2>

            <p className="mt-1 text-2xl font-semibold text-gray-900">
              {inr(paid)}

              <span className="text-base font-normal text-gray-400">
                {" "}of {inr(total)}
              </span>
            </p>
          </div>

          <div className="text-right">
            <p className="text-sm text-gray-500">
              Balance due
            </p>

            <p className="text-xl font-semibold text-rose-600">
              {inr(due)}
            </p>
          </div>

        </div>

        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-indigo-600"
            style={{
              width: `${Math.min(progress, 100)}%`,
            }}
          />
        </div>

        {due === 0 && total > 0 && (
          <p className="mt-3 text-sm font-medium text-emerald-600">
            All fees cleared
          </p>
        )}

        {nextDue && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-50 px-4 py-3">

            <p className="text-sm text-gray-700">
              {nextDue.label || "Next installment"}:

              <span className="font-medium">
                {" "}{inr(nextDue.amount)}
              </span>

              {" "}· {formatMonth(nextDue.month)}
            </p>

          </div>
        )}

      </section>

      {/* Fee Structure */}

      <section className="rounded-xl border border-gray-200 bg-white">

        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="text-base font-semibold text-gray-900">
            Fee structure
          </h2>
        </div>

        <div className="overflow-x-auto">

          <table className="w-full min-w-[560px] text-left">

            <thead>
              <tr className="border-b border-gray-100 text-xs font-medium text-gray-500">
                <th className="px-5 py-3">Payment</th>
                <th className="px-5 py-3">Month</th>
                <th className="px-5 py-3 text-right">Amount</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Receipt</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-50">

              {rows.length > 0 ? (

                rows.map((item, index) => (

                  <tr key={item.id || item._id || index}>

                    <td className="px-5 py-3 text-sm font-medium text-gray-800">
                      {item.label || `Installment ${index + 1}`}
                    </td>

                    <td className="whitespace-nowrap px-5 py-3 text-sm text-gray-600">
                      {formatMonth(item.month)}
                    </td>

                    <td className="px-5 py-3 text-right text-sm tabular-nums text-gray-800">
                      {inr(item.amount)}
                    </td>

                    <td className="px-5 py-3">

                      <StatusPill
                        status={item.status}
                        overdue={item.overdue}
                      />

                      {item.status === "paid" && item.paidOn && (
                        <p className="mt-1 text-xs text-gray-400">
                          on {formatDate(item.paidOn)}
                        </p>
                      )}

                    </td>

                    <td className="px-5 py-3 text-right">

                      {item.status === "paid" && item.receiptNo ? (
                        <span className="text-xs text-indigo-600">
                          {item.receiptNo}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-300">
                          —
                        </span>
                      )}

                    </td>

                  </tr>

                ))

              ) : (

                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-8 text-center text-sm text-gray-500"
                  >
                    No installment records found.
                  </td>
                </tr>

              )}

            </tbody>

            <tfoot>
              <tr className="border-t border-gray-200">

                <td
                  colSpan={2}
                  className="px-5 py-3 text-sm font-medium text-gray-700"
                >
                  Total course fee
                </td>

                <td className="px-5 py-3 text-right text-sm font-semibold text-gray-900">
                  {inr(total)}
                </td>

                <td colSpan={2} />

              </tr>
            </tfoot>

          </table>

        </div>

      </section>

      {/* Certificate */}

      <section className="rounded-xl border border-gray-200 bg-white p-5">

        <h2 className="text-base font-semibold text-gray-900">
          My certificate
        </h2>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-dashed border-gray-300 px-5 py-4">

          <div className="flex items-center gap-4">

            <div
              className={`flex h-14 w-11 items-center justify-center rounded border text-[10px] font-medium ${
                canDownload
                  ? "border-indigo-200 bg-indigo-50 text-indigo-600"
                  : "border-gray-200 bg-gray-50 text-gray-400"
              }`}
            >
              PDF
            </div>

            <div>

              <p className="text-sm font-medium text-gray-800">
                {courseName} Certificate
              </p>

              <p className="text-sm text-gray-500">
                {certificate?.message ||
                  "Certificate has not been issued yet."}
              </p>

              {certificate?.issued && (
                <p className="mt-1 text-xs text-gray-400">
                  Issued on {formatDate(certificate.issued)}
                </p>
              )}

            </div>

          </div>

          <div className="flex gap-2">

            <button
              disabled={!canDownload}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300"
            >
              View
            </button>

            <button
              disabled={!canDownload}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
            >
              Download certificate
            </button>

          </div>

        </div>

      </section>

    </div>
  );
}

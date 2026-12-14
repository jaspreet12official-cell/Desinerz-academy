
import { useState, useEffect, useMemo, useCallback } from "react";

import {
  getEligibleStudents,
  getCertificates,
  issueCertificate,
  updateCertificateStatus,
  viewCertificate,
  downloadCertificate,
} from "../../services/certificateServices.js";

const FILTERS = ["All", "Valid", "Revoked"];

const formatDate = (date) => {
  if (!date) return "—";

  return new Date(date).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getStudent = (certificate) => certificate.studentId || {};

const getCourseName = (student) => {
  return typeof student.courseId === "object"
    ? student.courseId?.name || "—"
    : "—";
};

function StatusBadge({ valid }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        valid
          ? "bg-emerald-50 text-emerald-700"
          : "bg-rose-50 text-rose-700"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          valid ? "bg-emerald-500" : "bg-rose-500"
        }`}
      />
      {valid ? "Valid" : "Revoked"}
    </span>
  );
}

// ==========================================
// ISSUE CERTIFICATE MODAL
// ==========================================

function IssueModal({
  students,
  onClose,
  onIssue,
  saving,
}) {
  const [studentId, setStudentId] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");

  const selectedStudent = students.find(
    (student) => student._id === studentId
  );

  const submit = () => {
    setError("");

    if (!studentId) {
      return setError("Please select a student.");
    }

    if (!file) {
      return setError("Please select a certificate PDF.");
    }

    if (
      file.type !== "application/pdf" ||
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      return setError("Only PDF files are allowed.");
    }

    if (file.size > 10 * 1024 * 1024) {
      return setError("File must be smaller than 10 MB.");
    }

    onIssue(studentId, file);
  };

  const input =
    "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-base font-semibold text-gray-900">
          Issue certificate
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          Only students with fully paid fees are available here.
        </p>

        <div className="mt-5 space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">
              Select student
            </span>

            <select
              className={input}
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
            >
              <option value="">Select a student</option>

              {students.map((student) => (
                <option key={student._id} value={student._id}>
                  {student.name} ({student.registrationNo || "No Reg. No."})
                </option>
              ))}
            </select>
          </label>

          {selectedStudent && (
            <div className="rounded-lg bg-gray-50 p-3 text-sm space-y-1">
              <p>
                <span className="text-gray-500">Student:</span>{" "}
                <strong>{selectedStudent.name}</strong>
              </p>

              <p>
                <span className="text-gray-500">Registration:</span>{" "}
                {selectedStudent.registrationNo || "—"}
              </p>

              <p>
                <span className="text-gray-500">Course:</span>{" "}
                {getCourseName(selectedStudent)}
              </p>
            </div>
          )}

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">
              Certificate PDF
            </span>

            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-gray-700"
            />

            <span className="mt-1 block text-xs text-gray-400">
              PDF only, maximum 10 MB.
            </span>
          </label>

          {error && (
            <p role="alert" className="text-sm text-rose-600">
              {error}
            </p>
          )}

          {students.length === 0 && (
            <p className="text-sm text-amber-600">
              No eligible students found. Check whether any student's fees
              are fully paid.
            </p>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={saving}
            className="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100"
          >
            Cancel
          </button>

          <button
            onClick={submit}
            disabled={saving || students.length === 0}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Uploading..." : "Issue certificate"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// MAIN CERTIFICATE PAGE
// ==========================================

export default function CertificatePage() {
  const [rows, setRows] = useState([]);
  const [students, setStudents] = useState([]);

  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");

  const [confirmId, setConfirmId] = useState(null);
  const [showIssue, setShowIssue] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // ==========================================
  // FETCH CERTIFICATES
  // ==========================================

  const fetchCertificates = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage("");

      const data = await getCertificates();

      setRows(data.certificates || []);
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          "Failed to load certificates."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCertificates();
  }, [fetchCertificates]);

  // ==========================================
  // FETCH ELIGIBLE STUDENTS
  // ==========================================

  const openIssueModal = async () => {
    try {
      setErrorMessage("");

      const data = await getEligibleStudents();

      setStudents(data.students || []);
      setShowIssue(true);
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          "Failed to load eligible students."
      );
    }
  };

  // ==========================================
  // ISSUE CERTIFICATE
  // ==========================================

  const handleIssue = async (studentId, file) => {
    try {
      setSaving(true);
      setErrorMessage("");

      const formData = new FormData();

      formData.append("studentId", studentId);
      formData.append("upload", file);

      await issueCertificate(formData);

      setShowIssue(false);
      await fetchCertificates();

    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          "Certificate upload failed."
      );
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // REVOKE / RESTORE
  // ==========================================

  const handleStatusChange = async (certificate) => {
    try {
      setSaving(true);
      setErrorMessage("");

      const newStatus =
        certificate.status === "Issued" ? "Revoked" : "Issued";

      await updateCertificateStatus(
        certificate._id,
        newStatus
      );

      setConfirmId(null);
      await fetchCertificates();

    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          "Could not update certificate status."
      );
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // VIEW PDF
  // ==========================================

  const handleView = async (id) => {
    const newTab = window.open("", "_blank");

    if (!newTab) {
      setErrorMessage("Please allow pop-ups to view the certificate.");
      return;
    }

    try {
      const blob = await viewCertificate(id);
      const url = URL.createObjectURL(blob);

      newTab.location.href = url;

      newTab.addEventListener("beforeunload", () => {
        URL.revokeObjectURL(url);
      }, { once: true });

    } catch (error) {
      newTab.close();

      setErrorMessage(
        error.response?.data?.message ||
          "Could not open certificate."
      );
    }
  };

  // ==========================================
  // DOWNLOAD PDF
  // ==========================================

  const handleDownload = async (certificate) => {
    try {
      const blob = await downloadCertificate(certificate._id);

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download =
        certificate.originalName || "certificate.pdf";

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);

    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          "Could not download certificate."
      );
    }
  };

  // ==========================================
  // FILTER AND SEARCH
  // ==========================================

  const counts = useMemo(
    () => ({
      All: rows.length,
      Valid: rows.filter((r) => r.status === "Issued").length,
      Revoked: rows.filter((r) => r.status === "Revoked").length,
    }),
    [rows]
  );

  const visible = rows.filter((certificate) => {
    if (filter === "Valid" && certificate.status !== "Issued") {
      return false;
    }

    if (filter === "Revoked" && certificate.status !== "Revoked") {
      return false;
    }

    const student = getStudent(certificate);

    const searchText = [
      student.name,
      student.registrationNo,
      getCourseName(student),
    ]
      .join(" ")
      .toLowerCase();

    return searchText.includes(query.trim().toLowerCase());
  });

  const linkBtn =
    "rounded-md px-2 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40";

  // ==========================================
  // UI
  // ==========================================

  return (
    <div className="max-w-4xl space-y-4">

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">
            Certificates
          </h1>

          <p className="text-sm text-gray-500">
            Manage issued student certificates.
          </p>
        </div>

        <button
          onClick={openIssueModal}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Issue certificate
        </button>
      </div>

      {errorMessage && (
        <div className="flex items-center justify-between rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span>{errorMessage}</span>

          <button
            onClick={() => setErrorMessage("")}
            className="font-semibold"
          >
            ×
          </button>
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white">

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">

          <div role="tablist" className="flex rounded-lg border border-gray-200 p-0.5">
            {FILTERS.map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={`rounded-md px-3 py-1 text-xs font-medium ${
                  filter === f
                    ? "bg-gray-900 text-white"
                    : "text-gray-500 hover:bg-gray-50"
                }`}
              >
                {f}{" "}
                <span className={filter === f ? "text-gray-300" : "text-gray-400"}>
                  {counts[f]}
                </span>
              </button>
            ))}
          </div>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search student or course"
            className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-sm sm:w-60"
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

              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-gray-500">
                    Loading certificates...
                  </td>
                </tr>
              ) : (
                visible.map((certificate) => {
                  const student = getStudent(certificate);
                  const valid = certificate.status === "Issued";

                  return (
                    <tr key={certificate._id} className="hover:bg-gray-50/60">

                      <td className="px-4 py-3">
                        <div className="text-sm font-medium text-gray-800">
                          {student.name || "Student unavailable"}
                        </div>

                        <div className="text-xs text-gray-400">
                          {student.registrationNo || "—"}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-sm text-gray-600">
                        {getCourseName(student)}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                        {formatDate(certificate.issuedAt)}
                      </td>

                      <td className="px-4 py-3">
                        <StatusBadge valid={valid} />
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">

                          {confirmId === certificate._id ? (
                            <>
                              <span className="mr-1 text-xs text-gray-500">
                                {valid ? "Revoke?" : "Restore?"}
                              </span>

                              <button
                                disabled={saving}
                                onClick={() => handleStatusChange(certificate)}
                                className={`${linkBtn} bg-rose-600 text-white hover:bg-rose-700`}
                              >
                                Yes
                              </button>

                              <button
                                onClick={() => setConfirmId(null)}
                                className={`${linkBtn} text-gray-500 hover:bg-gray-100`}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                disabled={!valid}
                                onClick={() => handleView(certificate._id)}
                                className={`${linkBtn} text-indigo-600 hover:bg-indigo-50`}
                              >
                                View
                              </button>

                              <button
                                disabled={!valid}
                                onClick={() => handleDownload(certificate)}
                                className={`${linkBtn} text-indigo-600 hover:bg-indigo-50`}
                              >
                                Download
                              </button>

                              <button
                                onClick={() => setConfirmId(certificate._id)}
                                className={`${linkBtn} ${
                                  valid
                                    ? "text-rose-600 hover:bg-rose-50"
                                    : "text-gray-600 hover:bg-gray-100"
                                }`}
                              >
                                {valid ? "Revoke" : "Restore"}
                              </button>
                            </>
                          )}

                        </div>
                      </td>
                    </tr>
                  );
                })
              )}

              {!loading && visible.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-gray-500">
                    {rows.length === 0
                      ? "No certificates issued yet."
                      : "No certificates match your search or filter."}
                  </td>
                </tr>
              )}

            </tbody>
          </table>
        </div>
      </div>

      {showIssue && (
        <IssueModal
          students={students}
          onClose={() => setShowIssue(false)}
          onIssue={handleIssue}
          saving={saving}
        />
      )}

    </div>
  );
}

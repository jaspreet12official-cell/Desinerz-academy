
import api from "./api";

// Get students whose fees are fully paid
export const getEligibleStudents = async () => {
  const response = await api.get("/certificates/eligible-students");
  return response.data;
};

// Get all certificates
export const getCertificates = async () => {
  const response = await api.get("/certificates");
  return response.data;
};

// Issue certificate with PDF
export const issueCertificate = async (formData) => {
  const response = await api.post("/certificates", formData);
  return response.data;
};

// Update certificate status
export const updateCertificateStatus = async (id, status) => {
  const response = await api.patch(`/certificates/${id}/status`, {
    status,
  });
  return response.data;
};

// View certificate PDF
export const viewCertificate = async (id) => {
  const response = await api.get(`/certificates/${id}/view`, {
    responseType: "blob",
  });
  return response.data;
};

// Download certificate PDF
export const downloadCertificate = async (id) => {
  const response = await api.get(`/certificates/${id}/download`, {
    responseType: "blob",
  });
  return response.data;
};


import api from "./api";

// GET /api/fees  -> { fees, count }
// params (optional): { search: "priya", status: "pending" | "completed" | "overdue" }
export const getFees = async (params = {}) => {
  const { data } = await api.get("/fees", { params });
  return data;
};

// GET /api/fees/summary -> { summary: { students, totalFees, collected, dues, ... } }
export const getFeeSummary = async () => {
  const { data } = await api.get("/fees/summary");
  return data;
};

// GET /api/fees/:id -> { fee, summary }
export const getFeeById = async (id) => {
  const { data } = await api.get(`/fees/${id}`);
  return data;
};

// POST /api/fees -> { fee, summary }
export const createFee = async (payload) => {
  const { data } = await api.post("/fees", payload);
  return data;
};

// PUT /api/fees/:id -> { fee, summary }
export const updateFee = async (id, payload) => {
  const { data } = await api.put(`/fees/${id}`, payload);
  return data;
};

// PATCH /api/fees/:id/emis/:emiId -> { fee, summary }
// payload: { status: "paid", receiptNo, paidDate }  ya  { status: "pending" }
export const updateEmiPayment = async (id, emiId, payload) => {
  const { data } = await api.patch(`/fees/${id}/emis/${emiId}`, payload);
  return data;
};

// DELETE /api/fees/:id -> { message }
export const deleteFee = async (id) => {
  const { data } = await api.delete(`/fees/${id}`);
  return data;
};
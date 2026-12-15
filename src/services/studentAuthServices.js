
import api from "./api";

// Student Login
export const studentLogin = async (loginData) => {
  const response = await api.post(
    "/student/auth/login",
    loginData
  );

  return response.data;
};

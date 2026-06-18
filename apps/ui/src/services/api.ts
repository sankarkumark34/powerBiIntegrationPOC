import axios from 'axios';

const API_BASE_URL = 'http://localhost:3000/api';

export const login = async (username: string, password: string) => {
  const response = await axios.post(`${API_BASE_URL}/auth/login`, { username, password });
  return response.data;
};

export const getPowerBIEmbedConfig = async (token: string) => {
  const response = await axios.get(`${API_BASE_URL}/powerbi/embed-info`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  return response.data;
};

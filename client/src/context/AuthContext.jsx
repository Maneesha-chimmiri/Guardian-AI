import { createContext, useContext, useEffect, useState } from "react";
import * as authService from "../services/authService";
import { connectSocket, disconnectSocket } from "../services/socket";

const AuthContext = createContext();

function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem("user");
    return stored ? JSON.parse(stored) : null;
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token && user) {
      connectSocket(token);
    }
    return () => disconnectSocket();
  }, []);

  const persist = (token, userData) => {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(userData));
    setUser(userData);
    connectSocket(token);
  };

  const login = async ({ email, password, role }) => {
    setLoading(true);
    try {
      const { token, user: userData } = await authService.login({ email, password, role });
      persist(token, userData);
      return userData;
    } finally {
      setLoading(false);
    }
  };

  const signup = async ({ name, email, password, role }) => {
    setLoading(true);
    try {
      const { token, user: userData } = await authService.signup({ name, email, password, role });
      persist(token, userData);
      return userData;
    } finally {
      setLoading(false);
    }
  };

  const signupPolice = async ({ name, email, password, policeId }) => {
    setLoading(true);
    try {
      const { token, user: userData } = await authService.signupPolice({ name, email, password, policeId });
      persist(token, userData);
      return userData;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    disconnectSocket();
  };

  const updateProfile = async (data) => {
    const { user: userData } = await authService.updateProfile(data);
    localStorage.setItem("user", JSON.stringify(userData));
    setUser(userData);
    return userData;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        signup,
        signupPolice,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function useAuth() {
  return useContext(AuthContext);
}

export { AuthProvider, useAuth };

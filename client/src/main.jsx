import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import "./styles/tailwind.css";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { VoiceSOSProvider } from "./context/VoiceSOSContext";
import { ShakeSOSProvider } from "./context/ShakeSOSContext";
import { Toaster } from "react-hot-toast";

ReactDOM.createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <AuthProvider>
      <VoiceSOSProvider>
        <ShakeSOSProvider>
          <Toaster position="top-center" />
          <App />
        </ShakeSOSProvider>
      </VoiceSOSProvider>
    </AuthProvider>
  </BrowserRouter>
);

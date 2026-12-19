import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./workspace.css";
import "./responsive.css";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";

import "./polish.css";

createRoot(document.getElementById("root")).render(
    <StrictMode>
        <AuthProvider>
            <App />
        </AuthProvider>
    </StrictMode>
);
/**
 * Admin application entrypoint.
 *
 * This file launches the admin UI by rendering the root App component.
 * It is responsible for starting React and loading the shared admin styles.
 */
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

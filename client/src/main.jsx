/**
 * Client application entrypoint.
 *
 * This file bootstraps the React client UI by rendering the root
 * App component into the page and applying global styles.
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

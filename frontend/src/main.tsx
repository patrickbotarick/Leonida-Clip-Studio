import React from "react";
import { createRoot } from "react-dom/client";
import { NotificationsProvider } from "./Notifications";
import { Studio } from "./Studio";
import "./styles.css";
import "./studio.css";
createRoot(document.getElementById("root")!).render(
  <NotificationsProvider>
    <Studio />
  </NotificationsProvider>,
);

import "./ux.css";

import "./library.css";
import "./revision.css";

import "./next.css";
import "./evolution.css";

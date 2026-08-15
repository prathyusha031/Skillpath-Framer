import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SkillpathLandingPage } from "../SkillpathLandingPage";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SkillpathLandingPage accentColor="#6366F1" cardRadius={16} />
  </StrictMode>
);

/**
 * Local stand-in for Framer's "framer" module.
 *
 * Framer's code editor provides the real `framer` module at runtime. This stub
 * exists only so SkillpathLandingPage.tsx can be type-checked and previewed
 * outside of Framer. It is never imported by the component itself and is not
 * used inside Framer.
 */

export const ControlType = {
  Color: "Color",
  Number: "Number",
} as const;

// Permissive typing so Framer-style control definitions compile locally.
type ControlDef = {
  type: string;
  defaultValue?: unknown;
  title?: string;
  min?: number;
  max?: number;
  step?: number;
  [key: string]: unknown;
};

export function addPropertyControls(
  _component: unknown,
  _controls: Record<string, ControlDef>
): void {
  // No-op outside Framer; the component renders with its default props.
}

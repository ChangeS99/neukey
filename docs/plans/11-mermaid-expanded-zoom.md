# 11 — Mermaid Diagram Expanded View with Zoom

Status: draft / ready for implementation

## Goal
Allow learners in **Teach me** (and anywhere `MermaidBlock` is rendered) to open any Mermaid diagram in a large **expanded modal/dialog** with **pan and zoom** controls so complex diagrams are easy to inspect.

---

## Plan

1. **Expand Button on `MermaidBlock`** (`app/features/teaching/components/MermaidBlock.tsx`)
   - Add an **Expand** (`Maximize2`) icon button in the `MermaidBlock` toolbar alongside the existing `Diagram` / `Code` toggle (enabled once the SVG has rendered).
2. **Expanded Zoom Dialog** (`MermaidBlock.tsx` + `react-zoom-pan-pinch`)
   - Clicking **Expand** opens a large `Dialog` (e.g., `max-w-5xl h-[85vh]`) containing the rendered SVG inside a `TransformWrapper` / `TransformComponent` from `react-zoom-pan-pinch` (already used in `ZoomViewport.tsx`).
   - Provide **Zoom out (`-`)**, **Reset / Fit**, and **Zoom in (`+`)** controls in the dialog, plus drag-to-pan and wheel/pinch zoom.
   - Keep the existing `securityLevel: "strict"` Mermaid SVG output so no unsafe HTML/scripts are introduced.

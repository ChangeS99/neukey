# Neukey: App Goals

Neukey is a cross-platform (Web and React Native) personal knowledge-mapping and outliner app for learning and note-taking.

## Core requirements

### 1. Hierarchical knowledge structure
Learning is organized by **Subjects** (e.g. Linux). Each subject breaks down into **Key Points (KPs)** (e.g. Unix, Permissions), and KPs nest infinitely (e.g. Distros, Groups).

```
Linux (Subject)
-- Unix (KP)
-- Permissions (KP)
   -- Groups (KP)
-- Distros (KP)
```

### 2. Collapsible tree interface (outliner style)
- No 2D node-and-edge network. The UI is a clean, indented, expandable/collapsible list.
- Clicking or tapping a parent KP reveals or hides its nested sub-topics.

### 3. Fluid zoom and pan navigation
- The whole tree lives inside an interactive viewport.
- Zoom out for a bird's-eye overview of a subject; zoom in on deeply nested branches.
- Smooth on both web (mouse, trackpad) and React Native (touch gestures).

### 4. Rich attachments per KP
Each KP is a container that can link to:
- notes
- source URLs
- reference materials

These are shown when the KP is selected.

### 5. Relational database backend
- Normalized SQL schema.
- Adjacency list for the recursive KP tree (`parent_id`).
- A linked table for each KP's notes and URLs.
- Must make it easy to query and reconstruct the hierarchy (e.g. recursive CTEs).

## Status
- Frontend structure and pages first (see [architecture.md](architecture.md)).
- Backend is deferred.

## Non-goals (for now)
- Free-form 2D graph or node-and-edge canvas.
- Real-time collaboration.

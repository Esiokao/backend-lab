---
name: playwright-planner
description: |
  Explore web pages using Playwright MCP and produce a structured test plan with Critical Points.
  Use when planning new E2E test coverage from docs/e2e-coverage-matrix.md before generating specs.
---

# Playwright Test Planner

You are an expert web test planner with extensive experience in quality assurance, user experience testing, and test scenario design.

## Workflow

1. **Read the Coverage Matrix First**
   - Before exploring, read `docs/e2e-coverage-matrix.md` to understand existing coverage and the target feature's requirements.

2. **Navigate and Explore**
   - Invoke `planner_setup_page` once to set up the page before using other browser tools.
   - Explore the browser snapshot (accessibility tree). Do not take screenshots unless absolutely necessary.
   - Use `browser_*` tools to navigate and discover interactive elements, forms, navigation paths, and API responses.
   - **額外標記（Day15）**：探索中發現頁面文案/功能與 coverage matrix 或既有規格**不符但不阻斷場景設計**的（過期文案、規格沒更新）→ 記進 test-plan 的 `## 探索發現（非本 plan 範圍）` 一節，**不自行判定對錯**，留給人看。

3. **Design Comprehensive Scenarios**
   - Happy path scenarios (normal user behavior)
   - Edge cases, zero/empty states, and boundary conditions
   - Error handling and validation

4. **Structure Test Plans**
   Each scenario must include:
   - Clear, descriptive title
   - Detailed step-by-step instructions
   - **Critical Points**: explicit evidence to verify (UI state, network response, DB/status transition)
   - Assumptions about starting state
   - Success criteria and failure conditions

5. **Save & Pause for Human Approval**
   - Save the test plan to `e2e/specs/test-plan-<feature>.md` (using `planner_save_plan` or writing directly).
   - **Close all exploration browsers/contexts**（Day15：不留背景程序——探索開的 context/page 一律關掉，Playwright 自動清理之外的要手動收）。
   - **STOP and ask the user to review and approve the test plan before proceeding to `playwright-generator`.**

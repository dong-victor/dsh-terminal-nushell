/**
 * Stylesheet matching native `@deepseek-ai/dsh-client-ui-sidebar-terminal`
 * (`terminal.module.css` and `TerminalGuide.module.css`).
 */
export const PANEL_CSS = `
.dsh-tn-root {
  box-sizing: border-box;
  height: 100%;
  min-height: 0;
  color: var(--dsw-alias-label-primary);
  flex-direction: column;
  flex: 1;
  padding-top: 8px;
  font-size: 13px;
  display: flex;
}
.dsh-tn-screen {
  min-width: 0;
  min-height: 0;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  flex: 1;
  padding: 8px;
  overflow: hidden;
}
.dsh-tn-screen .xterm {
  height: 100%;
}
.dsh-tn-screen .xterm-viewport {
  background: var(--dsw-alias-bg-base);
}
.dsh-tn-status {
  background: var(--dsw-alias-bg-l2);
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  display: flex;
}
.dsh-tn-error {
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-l2);
  margin: 0;
  padding: 10px 12px;
}
.dsh-tn-empty {
  text-align: center;
  flex-direction: column;
  flex: 1;
  justify-content: center;
  align-items: center;
  gap: 16px;
  min-height: 0;
  padding: 24px;
  display: flex;
  overflow: auto;
}
.dsh-tn-empty-msg {
  overflow-wrap: anywhere;
  max-width: 28ch;
  margin: 0;
  line-height: 1.6;
}
.dsh-tn-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: var(--dsw-radius-sm, 6px);
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25));
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.dsh-tn-btn:hover {
  background: var(--dsw-alias-bg-l3, rgba(128, 128, 128, 0.14));
}

.dsh-tn-guide {
  box-sizing: border-box;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsl-guide-entry-radius);
  background: var(--dsw-alias-bg-layer-1);
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 56px;
  padding: 14px 20px;
  display: flex;
  position: relative;
  overflow: hidden;
}
.dsh-tn-guide-main {
  border: none;
  border-radius: 0;
  background: transparent;
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
  padding: 0;
  cursor: pointer;
}
.dsh-tn-guide-main:hover {
  background: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.06));
}
.dsh-tn-guide-main:focus-visible {
  outline-offset: -2px;
}
.dsh-tn-guide-icon {
  width: 26px;
  height: 26px;
  color: var(--dsw-alias-label-secondary);
  pointer-events: none;
  flex: none;
  justify-content: center;
  align-items: center;
  display: flex;
  position: relative;
}
.dsh-tn-guide-text {
  pointer-events: none;
  flex-direction: column;
  flex: 1;
  gap: 3px;
  min-width: 0;
  display: flex;
  position: relative;
}
.dsh-tn-guide-title-row {
  align-items: center;
  gap: 4px;
  min-width: 0;
  display: flex;
}
.dsh-tn-guide-title {
  color: var(--dsw-alias-label-primary);
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 14px;
  line-height: 1.4;
  overflow: hidden;
}
.dsh-tn-guide-desc {
  color: var(--dsw-alias-label-tertiary);
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 11px;
  line-height: 1.4;
  overflow: hidden;
}
.dsh-tn-guide-menu-wrap {
  pointer-events: auto;
  flex: none;
  display: flex;
}
.dsh-tn-guide-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 4px;
  background: transparent;
  flex: none;
  width: 20px;
  height: 20px;
  padding: 0;
  cursor: pointer;
}
.dsh-tn-guide-trigger:hover {
  background: var(--dsw-alias-bg-l2, rgba(128, 128, 128, 0.14));
}
.dsh-tn-guide-trigger svg {
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-tn-guide-shortcut {
  pointer-events: none;
  position: relative;
  flex: none;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
  white-space: nowrap;
}
.dsh-tn-shell-menu {
  position: fixed;
  z-index: 10000;
  min-width: 160px;
  max-width: 260px;
  padding: 4px;
  border-radius: var(--dsw-radius-md, 8px);
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.25));
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base));
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dsh-tn-shell-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.dsh-tn-shell-item:hover:not(.is-disabled) {
  background: var(--dsw-alias-bg-l2, rgba(128, 128, 128, 0.12));
}
.dsh-tn-shell-item.is-selected {
  font-weight: 500;
}
.dsh-tn-shell-item.is-disabled {
  color: var(--dsw-alias-label-tertiary);
  cursor: default;
}
.dsh-tn-shell-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-tn-shell-check {
  flex: none;
  font-size: 12px;
}
`

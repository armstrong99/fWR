<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
</script>

<template>
  <div class="app-layout">
    <nav class="sidebar">
      <div class="sidebar-logo">
        <span class="logo-icon">⚡</span>
        <span class="logo-text">Webhook Relay</span>
      </div>
      <ul class="nav-list">
        <li>
          <RouterLink to="/endpoints" class="nav-link" active-class="nav-link--active">
            <span class="nav-icon">🔗</span>
            Endpoints
          </RouterLink>
        </li>
        <li>
          <RouterLink to="/deliveries" class="nav-link" active-class="nav-link--active">
            <span class="nav-icon">📦</span>
            Deliveries
          </RouterLink>
        </li>
      </ul>
    </nav>
    <main class="main-content">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.app-layout {
  display: flex;
  min-height: 100vh;
}

.sidebar {
  width: 220px;
  background: var(--color-surface);
  border-right: 1px solid var(--color-border);
  padding: 20px 0;
  flex-shrink: 0;
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  overflow-y: auto;
}

.sidebar-logo {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 20px 20px;
  border-bottom: 1px solid var(--color-border);
  margin-bottom: 12px;
}

.logo-icon {
  font-size: 20px;
}

.logo-text {
  font-weight: 700;
  font-size: 15px;
  color: var(--color-text);
}

.nav-list {
  list-style: none;
  padding: 0 8px;
}

.nav-link {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: var(--radius);
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 500;
  transition: background 0.15s, color 0.15s;
}

.nav-link:hover {
  background: var(--color-surface-2);
  color: var(--color-text);
}

.nav-link--active {
  background: rgba(99, 102, 241, 0.15);
  color: var(--color-primary);
}

.nav-icon {
  font-size: 15px;
}

.main-content {
  flex: 1;
  margin-left: 220px;
  min-height: 100vh;
  background: var(--color-bg);
}
</style>

<template>
  <div class="landing">
    <header class="landing-bar">
      <span class="brand"><span class="brand-open">OPEN</span><span class="brand-mercy">MERCY</span></span>
    </header>

    <main class="landing-main">
      <h1 class="landing-title">PLAY WITH FRIENDS</h1>
      <p class="landing-copy">
        <template v-if="inviteCode">Sign in to join room <strong>{{ inviteCode }}</strong>.</template>
        <template v-else>Sign in with the username and passcode you were given.</template>
      </p>

      <form class="login" @submit.prevent="submit">
        <label class="field">
          <span class="field-label">Username</span>
          <input
            v-model="username"
            class="field-input"
            autocomplete="username"
            autocapitalize="off"
            spellcheck="false"
            required
            @input="problem = ''"
          />
        </label>
        <label class="field">
          <span class="field-label">Passcode</span>
          <input
            v-model="passcode"
            class="field-input"
            type="password"
            autocomplete="current-password"
            required
            @input="problem = ''"
          />
        </label>
        <p v-if="problem" class="login-problem" role="alert">{{ problem }}</p>
        <Button type="submit" variant="primary" size="lg" block :disabled="busy || !username.trim() || !passcode">
          {{ busy ? 'SIGNING IN…' : 'SIGN IN' }}
        </Button>
      </form>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import Button from './ui/Button.vue'
import { supabase } from '../lib/supabase'
import { currentRoute } from '../utils/routes'
import { loginEmail } from '../utils/playerLogin'

const inviteCode = currentRoute.value.name === 'room' ? currentRoute.value.code : ''
const username = ref('')
const passcode = ref('')
const busy = ref(false)
const problem = ref('')

async function submit() {
  busy.value = true
  // Not authStore.signIn: its loading flag swaps the whole app for the splash
  // and would unmount this form, error and all. The store's auth listener
  // picks up the session either way.
  const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(username.value), password: passcode.value })
  busy.value = false
  if (error) {
    problem.value = error.code === 'invalid_credentials' || /invalid login/i.test(error.message)
      ? 'That username and passcode do not match.'
      : 'Could not sign in. Check your connection and try again.'
  }
}
</script>

<style scoped>
.landing {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-concrete);
  color: var(--text-primary);
}

.landing-bar {
  display: flex;
  align-items: center;
  padding: var(--spacing-3) var(--spacing-4);
  min-height: 44px;
}

.brand {
  display: inline-flex;
  align-items: baseline;
  gap: var(--spacing-2);
  font-family: var(--font-display);
}
.brand-open {
  font-size: var(--text-xl);
  letter-spacing: 0.05em;
}
.brand-mercy {
  font-size: var(--text-sm);
  letter-spacing: 0.2em;
  color: var(--color-alert);
}

.landing-main {
  flex: 1;
  width: 100%;
  max-width: 400px;
  margin: 0 auto;
  padding: var(--spacing-8) var(--spacing-4);
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--spacing-4);
}

.landing-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  letter-spacing: 0.05em;
}
.landing-copy {
  margin: 0 0 var(--spacing-2);
  color: var(--text-secondary);
}
.landing-copy strong {
  color: var(--text-primary);
  letter-spacing: 0.1em;
}

.login {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-4);
}
.field {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}
.field-label {
  font-size: var(--text-sm);
  color: var(--text-secondary);
}
.field-input {
  min-height: 48px;
  padding: 0 var(--spacing-3);
  font-size: var(--text-base);
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
}
.field-input:focus-visible {
  outline: none;
  border-color: var(--color-neon-blue);
}
.login-problem {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-alert);
}
</style>
